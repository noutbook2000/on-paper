// Paper flaps around the plan, like the tabs of a cut-out model: one on every stretch of wall where another room could unfold.
// `places` finds them, `flaps` draws them over the sheet and tells which one was taken.
import { SIDES, only, open, pull, sheetOf, spot, upright, wall } from './build.js';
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
    const { rooms } = only(plan, sheetOf(r));
    for (const side of SIDES) {
      if (r.id === plan.front.room && side === plan.front.side) continue;
      for (const [lo, hi] of open(rooms, r, side)) {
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

/** A grip on each wall of a room, in the part of the wall that is farthest from a door. */
export function grips(plan, r) {
  const taken = [
    ...plan.doors.filter((d) => !d.stairs).map((d) => [d.x, d.y]),
    ...[plan.front, ...(plan.backs ?? [])].map((e) =>
      spot(
        plan.rooms.find((q) => q.id === e.room),
        e.side,
        e.at,
      ),
    ),
  ];
  return SIDES.map((side) => {
    const { lo, hi } = wall(r, side),
      best = [0.5, 0.26, 0.74]
        .map((k) => lo + (hi - lo) * k)
        .map((at) => [
          at,
          Math.min(1.2, ...taken.map((t) => Math.hypot(...spot(r, side, at).map((v, i) => v - t[i])))),
        ])
        .sort((a, b) => b[1] - a[1])[0];
    return { what: 'wall', room: r.id, side, at: best[0], half: Math.min(0.6, (hi - lo) * 0.24) };
  });
}

const svg = (tag, parent, cls) => {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  if (cls) el.setAttribute('class', cls);
  parent.append(el);
  return el;
};
const path = (points) => 'M' + points.map((p) => p.map((v) => v.toFixed(1)).join(' ')).join('L') + 'Z';

/** Draws everything on the plan that a finger can take hold of: the flaps, the doors, the ways out, the windows and the walls. `take(flap, event)` runs when a flap is touched, `grab(item, event)` for all the rest. */
export function flaps(view, { take, grab }) {
  const root = svg('svg', document.body);
  root.id = 'flaps';
  root.setAttribute('aria-hidden', 'true');
  document.getElementById('sheet').after(root);
  let drawn = [],
    source = [],
    jolt = -1e9;

  const KIND = { wall: 'grip', way: 'mat', window: 'frame', door: 'door', rail: 'rail' };
  const rebuild = (items) => {
    root.replaceChildren();
    drawn = items.map((item) => {
      const kind = KIND[item.what] ?? 'flap',
        g = svg('g', root, kind),
        hit = svg('path', g, 'hit'),
        body = svg('path', g, 'body'),
        fold = svg('path', g, 'fold');
      const flap = { item, kind, g, hit, body, fold, over: 0, hot: false };
      if (kind === 'rail') return flap;
      g.addEventListener('pointerenter', (e) => (flap.hot = e.pointerType === 'mouse'));
      g.addEventListener('pointerleave', () => (flap.hot = false));
      g.addEventListener('pointerdown', (e) => {
        if (e.button) return;
        e.preventDefault();
        (kind === 'flap' ? take : grab)(item, e);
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
    f.g.dataset.now = f.item.now ? 'yes' : 'no';
  }

  /** A block lying along a wall, from `lo` to `hi` and from `near` to `far` outward. */
  const block = (r, side, lo, hi, near, far) =>
    path([
      point(r, side, lo, near),
      point(r, side, hi, near),
      point(r, side, hi, far),
      point(r, side, lo, far),
    ]);
  /** How many pixels one unit of a wall takes on the screen. */
  const scale = (r, side, at) => {
    const a = point(r, side, at, 0),
      b = point(r, side, at + 1, 0);
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
  };
  function drawGrip(f, now, still) {
    const { r, side, at, half } = f.item,
      unit = scale(r, side, at),
      L = Math.max(half, 15 / unit),
      T = Math.max(0.17, 5.5 / unit),
      off = still ? 0 : 0.13 * Math.sin(now / 330);
    f.over += ((f.hot ? 1 : 0) - f.over) * 0.2;
    f.body.setAttribute('d', block(r, side, at - L, at + L, off - T, off + T));
    f.fold.setAttribute(
      'd',
      [-0.3, 0, 0.3]
        .map((k) =>
          path([point(r, side, at + L * k, off - T * 0.5), point(r, side, at + L * k, off + T * 0.5)]),
        )
        .join(''),
    );
    const wide = Math.max(L + 0.2, 26 / unit),
      deep = Math.max(0.55, 24 / unit);
    f.hit.setAttribute('d', block(r, side, at - wide, at + wide, -deep, deep));
    f.g.dataset.side = upright(side) ? 'x' : 'y';
  }
  /** The mat in front of a way out: this is what you pull. */
  function drawMat(f, now, still) {
    const { r, side, at, on } = f.item,
      unit = scale(r, side, at),
      half = Math.max(0.8, 19 / unit),
      deep = Math.max(0.62, 15 / unit),
      lift = still || !on ? 0 : 0.1 * Math.max(0, Math.sin(now / 420));
    f.body.setAttribute('d', block(r, side, at - half, at + half, M + 0.06 + lift, M + 0.06 + lift + deep));
    f.hit.setAttribute(
      'd',
      block(r, side, at - Math.max(half, 26 / unit), at + Math.max(half, 26 / unit), -0.5, M + deep + 0.35),
    );
    f.g.dataset.on = on ? 'yes' : 'no';
  }
  function drawFrame(f) {
    const { r, side, at, half } = f.item,
      unit = scale(r, side, at),
      T = Math.max(0.34, 9 / unit);
    f.body.setAttribute('d', block(r, side, at - half - 0.12, at + half + 0.12, -T, T));
    const wide = Math.max(half + 0.15, 24 / unit),
      deep = Math.max(0.6, 24 / unit);
    f.hit.setAttribute('d', block(r, side, at - wide, at + wide, -deep, deep));
    f.g.dataset.now = f.item.now ? 'yes' : 'no';
  }
  function drawRail(f) {
    const { r, side, lo, hi } = f.item;
    // there and not back again, or the dashes would fill each other's gaps
    f.fold.setAttribute('d', path([point(r, side, lo, 0), point(r, side, hi, 0)]).slice(0, -1));
  }

  return {
    /** Every flap jumps: the answer to a touch that could not do anything. */
    nudge() {
      jolt = performance.now();
    },
    get list() {
      return drawn.map((f) => f.item);
    },
    /** `items` are the things to take hold of on this screen; without them the flaps are shown. */
    draw({ plan, mode, items, level, held, current, now, still }) {
      const wanted = [mode === 'build' || items ? plan : null, mode, items, level];
      if (wanted.some((v, i) => v !== source[i])) {
        source = wanted;
        const here = (f) => level == null || sheetOf(plan.rooms.find((r) => r.id === f.room)) === level;
        rebuild(items ?? (mode === 'build' ? places(plan).filter(here) : []));
      }
      root.style.opacity = held ? 0.25 : 1;
      drawn.forEach((f, i) => {
        if (f.kind === 'flap') drawFlap(f, i, plan.rooms, now, still, !current || f.item.room === current);
        else if (f.kind === 'door') drawDoor(f, now, still);
        else if (f.kind === 'grip') drawGrip(f, now, still);
        else if (f.kind === 'mat') drawMat(f, now, still);
        else if (f.kind === 'frame') drawFrame(f);
        else drawRail(f);
      });
    },
  };
}
