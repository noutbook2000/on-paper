// Paper flaps around the plan, like the tabs of a cut-out model: one on every stretch of wall where another room could unfold.
// `places` finds them, `flaps` draws them over the sheet and tells which one was taken.
import { SIDES, open, pull, spot } from './build.js';
import { M, wave } from './scene.js';

const DEEP = 0.7,
  HALF = 0.95,
  SHORT = 1.4,
  LONG = 3.6;

const cross = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

/** The strip of table that a flap covers, as [left, top, right, bottom]. */
function footprint(r, side, at, half) {
  const [x0, y0] = spot(r, side, at - half, M),
    [x1, y1] = spot(r, side, at + half, M + DEEP);
  return [Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1)];
}

/** Every place where one touch adds a room: the wall, the spot on it, and the room that would unfold there. */
export function places(plan) {
  const found = [];
  const fits = (r, side, at, half) => {
    const box = footprint(r, side, at, half);
    if (found.some((f) => cross(f.box, box))) return null;
    if (
      plan.rooms.some((q) => q !== r && cross([q.x - 0.2, q.y - 0.2, q.x + q.w + 0.2, q.y + q.h + 0.2], box))
    )
      return null;
    const made = pull(plan, r.id, spot(r, side, at, -0.3), spot(r, side, at, 3));
    return made?.type === 'room' && made.side === side ? { room: r.id, side, at, half, box, made } : null;
  };
  for (const r of plan.rooms) {
    for (const side of SIDES) {
      if (r.id === plan.front.room && side === plan.front.side) continue;
      for (const [lo, hi] of open(plan.rooms, r, side)) {
        const length = hi - lo;
        if (length < SHORT) continue;
        const two = length >= LONG,
          half = Math.min(HALF, length / (two ? 4 : 2) - 0.12);
        // a long wall has room for two; on a short one a corner may be in the way, so look to either side of the middle
        const spots = two ? [[0.25], [0.75]] : [[0.5, 0.36, 0.64]];
        for (const tries of spots) {
          for (const k of tries) {
            const flap = fits(r, side, lo + length * k, half);
            if (flap) {
              found.push(flap);
              break;
            }
          }
        }
      }
    }
  }
  return found;
}

const svg = (tag, parent, cls) => {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  if (cls) el.setAttribute('class', cls);
  parent.append(el);
  return el;
};
const path = (points) => 'M' + points.map((p) => p.map((v) => v.toFixed(1)).join(' ')).join('L') + 'Z';

/** Draws the flaps and the dashed doors over the sheet. `take(flap, event)` runs when one is touched. */
export function flaps(view, { take, toggle }) {
  const root = svg('svg', document.body);
  root.id = 'flaps';
  root.setAttribute('aria-hidden', 'true');
  document.getElementById('sheet').after(root);
  let drawn = [],
    source = null,
    jolt = -1e9;

  const rebuild = (items, kind) => {
    root.replaceChildren();
    drawn = items.map((item) => {
      const g = svg('g', root, kind),
        hit = svg('path', g, 'hit'),
        body = svg('path', g, 'body'),
        fold = svg('path', g, 'fold');
      const flap = { item, g, hit, body, fold, over: 0, hot: false };
      g.addEventListener('pointerenter', (e) => (flap.hot = e.pointerType === 'mouse'));
      g.addEventListener('pointerleave', () => (flap.hot = false));
      g.addEventListener('pointerdown', (e) => {
        if (e.button) return;
        e.preventDefault();
        kind === 'flap' ? take(item, e) : toggle(item);
      });
      return flap;
    });
  };

  /** A point next to a wall: `off` outward from it, `up` above the sheet. */
  const point = (r, side, along, off, up = 0) => {
    const [x, y] = spot(r, side, along, off);
    return view.screen(x, y, wave(x, y) + up);
  };

  function drawFlap(f, i, rooms, now, still, current) {
    const { room, side, at, half } = f.item,
      r = rooms.find((q) => q.id === room);
    if (!r) return;
    const a = point(r, side, at - half, M),
      b = point(r, side, at + half, M);
    const unit = Math.hypot(b[0] - a[0], b[1] - a[1]) / (2 * half),
      deep = Math.max(DEEP, 21 / unit),
      nip = Math.min(half * 0.36, deep * 0.55);
    f.over += ((f.hot ? 1 : 0) - f.over) * 0.2;
    const beat = still ? 0 : Math.max(0, Math.sin(now / 620 - i * 0.9)) ** 3,
      since = (now - jolt) / 1e3;
    const jump = !still && since < 1 ? Math.sin(since * Math.PI) * (0.7 + 0.3 * Math.sin(since * 22)) : 0;
    const lift = 0.2 + (current ? 0.5 * beat : 0) + 0.55 * f.over + 0.85 * jump,
      out = M + deep * Math.cos(lift),
      up = deep * Math.sin(lift);
    f.body.setAttribute(
      'd',
      path([a, b, point(r, side, at + half - nip, out, up), point(r, side, at - half + nip, out, up)]),
    );
    f.fold.setAttribute('d', path([a, b]));
    const wide = Math.max(half, 24 / unit),
      far = M + deep + 14 / unit;
    f.hit.setAttribute(
      'd',
      path([
        point(r, side, at - wide, 0.12),
        point(r, side, at + wide, 0.12),
        point(r, side, at + wide, far),
        point(r, side, at - wide, far),
      ]),
    );
    f.g.dataset.side = side;
  }

  function drawDoor(f, now, still) {
    const { door, on } = f.item,
      u = view.screen(door.x + 1, door.y),
      v = view.screen(door.x, door.y),
      unit = Math.hypot(u[0] - v[0], u[1] - v[1]);
    const k = still || on ? 1 : 1 + 0.07 * Math.sin(now / 260),
      L = Math.max(0.62, 17 / unit) * k,
      T = Math.max(0.3, 9 / unit) * k;
    const box = (l, t) =>
      [
        [-l, -t],
        [l, -t],
        [l, t],
        [-l, t],
      ].map(([p, q]) => {
        const [x, y] = door.vert ? [door.x + q, door.y + p] : [door.x + p, door.y + q];
        return view.screen(x, y, wave(x, y));
      });
    f.body.setAttribute('d', path(box(L, T)));
    f.hit.setAttribute('d', path(box(Math.max(L, 24 / unit), Math.max(T, 22 / unit))));
    f.g.dataset.on = on ? 'yes' : 'no';
  }

  return {
    /** Every flap jumps: the answer to a touch that could not do anything. */
    nudge() {
      jolt = performance.now();
    },
    get list() {
      return drawn.map((f) => f.item);
    },
    draw({ plan, doors, mode, held, current, now, still }) {
      const wanted = mode === 'build' ? plan : mode === 'doors' ? doors : null;
      if (wanted !== source) {
        source = wanted;
        rebuild(
          mode === 'build' ? places(plan) : mode === 'doors' ? doors : [],
          mode === 'build' ? 'flap' : 'door',
        );
      }
      root.style.opacity = held ? 0.25 : 1;
      if (mode === 'build')
        drawn.forEach((f, i) => drawFlap(f, i, plan.rooms, now, still, !current || f.item.room === current));
      if (mode === 'doors') drawn.forEach((f) => drawDoor(f, now, still));
    },
  };
}
