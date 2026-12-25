// The plan itself: blue ink on paper, one picture that the sheet is cut from. `layout` decides where things stand, `drawPlan` inks them.
import { SIDES, wall, spot, open, upright, out } from './build.js';
import { M } from './scene.js';
import { exits, panes } from './core.js';
/** A home is drawn in ink on white paper. A place of work is a blueprint: the same sheet the other way around. */
const LOOKS = {
  home: { ink: '#1a2ad0', paper: '#eef3ff', high: '#c9d6ff' },
  work: { ink: '#eef3ff', paper: '#1a2ad0', high: '#3547e0' },
};
let INK = LOOKS.home.ink;
const FIRE = '#ff7a1a',
  FONT = (s) => `800 ${s}px "Nunito Sans", "Avenir Next", sans-serif`;
// what stands in a room: name, width along the wall, depth from the wall, and how far it may shrink
const THINGS = {
  kitchen: [
    ['counter', 2.6, 1, 0.6],
    ['table', 2.5, 2.5, 0.6],
  ],
  living: [
    ['sofa', 2.1, 1, 0.7],
    ['rug', 1.75, 1.5, 0.8],
    ['low', 1.2, 0.55, 0.9],
  ],
  bath: [
    ['tub', 2.5, 1.15, 0.55],
    ['basin', 0.8, 1.35, 0.7],
  ],
  ours: [
    ['bed', 2.25, 2.35, 0.5],
    ['stand', 0.66, 0.6, 1],
  ],
  mine: [
    ['bed', 1.6, 2.4, 0.5],
    ['stand', 0.66, 0.6, 1],
  ],
  kid: [
    ['bed', 1.35, 2.1, 0.5],
    ['toys', 1, 1.1, 0.8],
    ['ball', 0.54, 0.54, 1],
  ],
  elder: [
    ['bed', 1.6, 2.4, 0.5],
    ['chair', 0.88, 0.88, 0.8],
    ['stand', 0.66, 0.6, 1],
  ],
  adult: [
    ['bed', 1.6, 2.4, 0.5],
    ['stand', 0.66, 0.6, 1],
  ],
  shop: [
    ['till', 1.7, 0.85, 0.7],
    ['shelf', 2.6, 0.75, 0.6],
    ['shelf', 2.6, 0.75, 0.6],
    ['shelf', 2.2, 0.75, 0.6],
  ],
  dining: [
    ['table', 2, 2, 0.7],
    ['table', 2, 2, 0.7],
    ['table', 2, 2, 0.7],
  ],
  desk: [
    ['till', 1.9, 0.85, 0.7],
    ['sofa', 2.1, 1, 0.7],
  ],
  galley: [
    ['counter', 2.6, 1, 0.6],
    ['shelf', 2, 0.75, 0.6],
  ],
  store: [
    ['shelf', 2.6, 0.75, 0.5],
    ['toys', 1.2, 1.2, 0.7],
    ['shelf', 2.6, 0.75, 0.5],
  ],
  rest: [
    ['seat', 0.75, 1.2, 0.7],
    ['basin', 0.8, 1.35, 0.6],
  ],
  office: [
    ['writing', 1.8, 1.5, 0.6],
    ['shelf', 1.8, 0.6, 0.6],
  ],
  meet: [['meeting', 2.8, 2, 0.55]],
  staff: [
    ['sofa', 2.1, 1, 0.7],
    ['low', 1.2, 0.55, 0.9],
  ],
};
const cross = (a, b) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3],
  inside = (r, b) => b[0] >= 0.1 && b[1] >= 0.1 && b[0] + b[2] <= r.w - 0.1 && b[1] + b[3] <= r.h - 0.1;

/** Everything in the outer wall of a room that is not a window. */
const outer = (r) => [...exits(r), ...(r.shut ?? []), ...(r.balcony ? [r.balcony] : [])];
/** Where the bed, the name, the furniture and the alarm of a room go, in the room's own coordinates. Keeps doorways clear. */
export function layout(home, r) {
  if (r.look)
    return { size: r.h < 2 ? 0.52 : 0.56, lines: r.look.split ? r.name.split(' ') : [r.name], ...r.look };
  const ways = home.doors
    .filter((d) => !d.stairs && (d.a === r.id || d.b === r.id))
    .map((d) => [d.x - r.x, d.y - r.y, d.b === r.id && !d.open ? 1.02 : 0.45]);
  for (const e of outer(r)) {
    const p = spot(r, e.side, e.at);
    ways.push([p[0] - r.x, p[1] - r.y, 0.5]);
  }
  const clear = ways.map(([x, y, deep]) =>
      x < 0.01 || x > r.w - 0.01 ? [x - deep, y - 0.55, 2 * deep, 1.1] : [x - 0.55, y - deep, 1.1, 2 * deep],
    ),
    taken = [],
    things = [],
    free = (b, pad = 0) =>
      inside(r, b) &&
      ![...clear, ...taken].some((q) => cross([b[0] - pad, b[1] - pad, b[2] + 2 * pad, b[3] + 2 * pad], q));
  /** Tries every wall, a size at a time, and keeps the spot farthest from the doors. */
  const stand = ([what, w, d, least], most = 1) => {
    let best = null;
    for (let k = most; k >= Math.min(least, most) - 0.01 && !best; k -= 0.1)
      for (const s of SIDES) {
        const V = upright(s),
          bw = V ? d * k : w * k,
          bh = V ? w * k : d * k,
          L = V ? r.h - bh : r.w - bw;
        if (L < 0.3) continue;
        for (let i = 0; i <= 8; i++) {
          const a = 0.16 + ((L - 0.32) * i) / 8,
            b = [
              V ? (s === 'left' ? 0.2 : r.w - bw - 0.2) : a,
              V ? a : s === 'top' ? 0.2 : r.h - bh - 0.2,
              bw,
              bh,
            ];
          if (!free(b, 0.06)) continue;
          const far =
            Math.min(9, ...ways.map((q) => Math.hypot(q[0] - b[0] - bw / 2, q[1] - b[1] - bh / 2))) +
            (i % 8 ? 0 : 0.4) +
            (s === 'top' ? 0.3 : 0);
          if (!best || far > best.far) best = { far, b, turn: SIDES.indexOf(s) };
        }
      }
    if (!best && what === 'bed') {
      const k = Math.min(0.45, (r.w - 0.4) / w, (r.h - 0.4) / d);
      best = { b: [(r.w - w * k) / 2, 0.2, w * k, d * k], turn: 0 };
    }
    if (best) {
      things.push([what, ...best.b, best.turn]);
      taken.push(best.b);
    }
  };
  const sleeps = !home.work && home.people.some((p) => p.room === r.id),
    here = home.work && home.people.some((p) => p.room === r.id),
    steps = home.doors.some((d) => d.stairs && (d.a === r.id || d.b === r.id)),
    whole = r.kind === 'stairs' || r.kind === 'flight',
    usual = THINGS[r.kind] ?? [],
    all = sleeps && !usual.some((t) => t[0] === 'bed') ? [['bed', 1.6, 2.4, 0.5], ...usual] : usual,
    bed = all.find((t) => t[0] === 'bed'),
    title = r.tag ?? r.name;
  /** No usual place is free: the free one nearest to the middle. */
  const scan = (w, h) => {
    let best = null,
      near = 9;
    for (let x = 0.28; x <= r.w - w - 0.2; x += 0.12)
      for (let y = 0.24; y <= r.h - h - 0.2; y += 0.12) {
        const d = Math.hypot(x + w / 2 - r.w / 2, y + h / 2 - r.h / 2);
        if (d < near && free([x, y, w, h], 0.04)) {
          near = d;
          best = [x, y, w, h];
        }
      }
    return best;
  };
  const words = title.split(' '),
    half = Math.ceil(words.length / 2),
    sets =
      words.length > 1 && !(words.length === 2 && /^\d+$/.test(words[1]))
        ? [[title], [words.slice(0, half).join(' '), words.slice(half).join(' ')]]
        : /^Grandparent/.test(title)
          ? [[title], ['Grand-', title.slice(5)]]
          : [[title]];
  let name = null;
  for (const most of bed ? [1, 0.85, 0.7, 0.55, 0.42] : [1]) {
    things.length = taken.length = 0;
    if (steps && !whole) stand(['flight', 1.9, 0.95, 0.55]);
    if (bed) stand(bed, most);
    if (here) stand(['who', 0.62, 0.62, 0.8]);
    for (let size = 0.56; size > (bed && most > 0.6 ? 0.39 : 0.27) && !name; size -= 0.04)
      for (const lines of sets) {
        const w = Math.max(...lines.map((t) => t.length)) * size * 0.64,
          h = lines.length * size * 1.08,
          X = [0.36, r.w - w - 0.36, (r.w - w) / 2],
          Y = [r.h - h - 0.3, 0.32, (r.h - h) / 2],
          at =
            Y.flatMap((y) => X.map((x) => [x, y, w, h])).find((b) => free(b, 0.04)) ??
            (size < 0.5 && (size > 0.33 || !bed || most < 0.6) ? scan(w, h) : null);
        if (at) {
          name = { size, lines, at };
          break;
        }
      }
    if (name) break;
  }
  if (!name) {
    const size = Math.min(0.4, (r.w - 0.4) / (title.length * 0.64));
    name = {
      size,
      lines: [title],
      at: [0.2, (r.h - size) / 2, title.length * size * 0.64, size],
      tight: true,
    };
  }
  const { size, lines, at } = name,
    label = [at[0], at[1] + size * 0.82];
  if (whole)
    return {
      size,
      lines,
      label,
      at,
      clear,
      things: [['steps', 0, 0, r.w, r.h, 0, [at[0] - 0.08, at[1] - 0.04, at[2] + 0.16, at[3] + 0.08]]],
      alarm: [r.w / 2, r.h / 2, 0.3],
      tight: name.tight,
    };
  taken.push(at);
  let alarm = null;
  for (let k = 0.4; k > 0.2 && !alarm; k -= 0.06) {
    let near = 9;
    for (let x = k + 0.1; x <= r.w - k - 0.1; x += 0.15)
      for (let y = k + 0.1; y <= r.h - k - 0.1; y += 0.15) {
        const d = Math.hypot(x - r.w / 2, y - r.h / 2);
        if (d < near && free([x - k, y - k, 2 * k, 2 * k])) {
          near = d;
          alarm = [x, y, k];
        }
      }
  }
  if (alarm && r.alarm) taken.push([alarm[0] - alarm[2], alarm[1] - alarm[2], 2 * alarm[2], 2 * alarm[2]]);
  all.filter((t) => t !== bed).forEach((t) => stand(t));
  return {
    size,
    lines,
    label,
    at,
    clear,
    things,
    alarm: alarm ?? [r.w / 2, r.h / 2, 0.2],
    tight: name.tight ? 'name' : alarm ? false : 'alarm',
  };
}
/** The foot of the stairs in a room. */
export function landing(home, r) {
  const f = layout(home, r).things.find((t) => t[0] === 'flight');
  return f ? [r.x + f[1] + f[3] / 2, r.y + f[2] + f[4] / 2] : [r.x + r.w / 2, r.y + r.h / 2];
}
/** Where a sleeper's head lies. */
export function head(home, id) {
  const p = home.people.find((q) => q.id === id),
    r = home.rooms.find((q) => q.id === p.room),
    who = home.people.filter((q) => q.room === r.id),
    b = layout(home, r).things.find((t) => t[0] === 'bed');
  if (!b) return [r.x + r.w / 2, r.y + r.h / 2];
  const [, x, y, w, h, turn] = b,
    [a, d] = turn % 2 ? [h, w] : [w, h],
    s = a / who.length,
    u = (who.indexOf(p) + 0.5) * s - a / 2,
    v = (0.5 * d) / 2.35 - d / 2,
    t = (turn * Math.PI) / 2;
  return [
    r.x + x + w / 2 + u * Math.cos(t) - v * Math.sin(t),
    r.y + y + h / 2 + u * Math.sin(t) + v * Math.cos(t),
  ];
}
/** The middle of the free long side of the bed: where feet touch the floor. */
export function bedside(home, r) {
  const b = layout(home, r).things.find((t) => t[0] === 'bed' || t[0] === 'who');
  return b ? [r.x + b[1] + b[3] / 2, r.y + b[2] + b[4] / 2] : [r.x + r.w / 2, r.y + r.h / 2];
}

const line = (c, a, b, x, y) => {
    c.beginPath();
    c.moveTo(a, b);
    c.lineTo(x, y);
    c.stroke();
  },
  box = (c, x, y, w, h, r = 0.16) => {
    c.beginPath();
    c.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
    c.stroke();
  },
  ring = (c, x, y, r) => {
    c.beginPath();
    c.arc(x, y, r, 0, 7);
    c.stroke();
  };
// each thing is drawn with its back against the top edge of a w × h box
const PEN = {
  bed(c, w, h, { who, left, away }) {
    const n = who.length || 1,
      s = w / n,
      k = h / 2.35;
    c.lineWidth = 0.065;
    box(c, 0, 0, w, h, 0.14);
    for (let i = 0; i < n; i++) {
      box(c, i * s + 0.12, 0.12, s - 0.24, 0.62 * k, 0.16);
      if (!who.length || who[i].id === away) continue;
      c.save();
      if (left.has(who[i].id)) c.fillStyle = FIRE;
      c.beginPath();
      c.arc((i + 0.5) * s, 0.5 * k, Math.min(0.27, s * 0.19) * Math.max(0.8, k), 0, 7);
      c.fill();
      c.restore();
    }
    c.beginPath();
    c.moveTo(0, 1.02 * k);
    c.bezierCurveTo(w * 0.3, 0.86 * k, w * 0.6, 1.2 * k, w, k);
    c.stroke();
    c.save();
    c.globalAlpha = 0.5;
    c.lineWidth = 0.05;
    for (let i = 0; i < who.length; i++) {
      const a = (i + 0.5) * s;
      c.beginPath();
      c.moveTo(a - 0.16, 1.25 * k);
      c.bezierCurveTo(a - 0.3, 1.8 * k, a + 0.12, 2.1 * k, a - 0.05, h - 0.3 * k);
      c.moveTo(a + 0.2, 1.25 * k);
      c.bezierCurveTo(a + 0.1, 1.8 * k, a + 0.42, 2 * k, a + 0.25, h - 0.35 * k);
      c.stroke();
    }
    c.restore();
  },
  counter(c, w, h) {
    box(c, 0, 0, w, h, 0.06);
    for (const [a, b] of [
      [0.68, 0.3],
      [0.85, 0.3],
      [0.68, 0.7],
      [0.85, 0.7],
    ])
      ring(c, w * a, h * b, h * 0.15);
    box(c, w * 0.13, h * 0.17, w * 0.31, h * 0.66, 0.12);
  },
  table(c, w) {
    const m = w / 2;
    ring(c, m, m, w * 0.248);
    for (const a of [0.6, 2.2, 3.9, 5.4])
      ring(c, m + Math.cos(a) * w * 0.41, m + Math.sin(a) * w * 0.41, w * 0.088);
  },
  sofa(c, w, h) {
    box(c, 0, 0, w, h, 0.2);
    box(c, 0.12, h * 0.13, w / 2 - 0.13, h * 0.64, 0.12);
    box(c, w / 2 + 0.01, h * 0.13, w / 2 - 0.13, h * 0.64, 0.12);
  },
  low(c, w, h) {
    box(c, 0, 0, w, h, 0.08);
  },
  rug(c, w, h) {
    c.globalAlpha = 0.4;
    c.lineWidth = 0.035;
    box(c, 0, 0, w, h, 0.1);
    box(c, 0.18, 0.18, w - 0.36, h - 0.36, 0.06);
  },
  stand(c, w, h) {
    box(c, 0, 0, w, h, 0.06);
  },
  chair(c, w) {
    ring(c, w / 2, w / 2, w / 2);
  },
  toys(c, w, h) {
    c.lineWidth = 0.05;
    for (const [a, b, s] of [
      [0.25, 0.27, 0.42],
      [0.7, 0.5, 0.34],
      [0.42, 0.8, 0.3],
    ]) {
      c.save();
      c.translate(w * a, h * b);
      c.rotate(s * 2);
      c.strokeRect(-s / 2, -s / 2, s, s);
      c.restore();
    }
  },
  ball(c, w) {
    c.lineWidth = 0.05;
    ring(c, w / 2, w / 2, w / 2);
    c.beginPath();
    c.moveTo(0.02, w * 0.42);
    c.quadraticCurveTo(w / 2, w * 0.78, w - 0.02, w * 0.42);
    c.stroke();
  },
  tub(c, w, h) {
    box(c, 0, 0, w, h, 0.3);
    box(c, 0.16, 0.14, w - 0.32, h - 0.28, 0.32);
  },
  basin(c, w, h) {
    box(c, 0, 0, w, h * 0.37, 0.08);
    c.beginPath();
    c.ellipse(w / 2, h * 0.7, w * 0.37, h * 0.28, 0, 0, 7);
    c.stroke();
  },
  shelf(c, w, h) {
    box(c, 0, 0, w, h, 0.04);
    c.lineWidth = 0.04;
    const n = Math.max(2, Math.round(w / 0.55));
    for (let i = 1; i < n; i++) line(c, (w * i) / n, 0.08, (w * i) / n, h - 0.08);
  },
  till(c, w, h) {
    box(c, 0, 0, w, h, 0.06);
    box(c, w * 0.58, h * 0.2, w * 0.28, h * 0.6, 0.06);
  },
  seat(c, w, h) {
    box(c, 0, 0, w, h * 0.3, 0.06);
    c.beginPath();
    c.ellipse(w / 2, h * 0.65, w * 0.38, h * 0.33, 0, 0, 7);
    c.stroke();
  },
  writing(c, w, h) {
    box(c, 0, 0, w, h * 0.52, 0.06);
    box(c, w * 0.32, h * 0.1, w * 0.36, h * 0.24, 0.05);
    ring(c, w / 2, h * 0.79, Math.min(h * 0.19, w * 0.2));
  },
  meeting(c, w, h) {
    box(c, w * 0.12, h * 0.24, w * 0.76, h * 0.52, 0.3);
    for (const x of [0.27, 0.5, 0.73]) for (const y of [0.09, 0.91]) ring(c, w * x, h * y, h * 0.085);
  },
  /** Somebody at work. */
  who(c, w, h, { who, left }) {
    c.save();
    c.translate(w / 2, w / 2);
    // always upright, whichever wall the person stands at
    const t = c.getTransform();
    c.rotate(-Math.atan2(t.b, t.a));
    c.scale(w, w);
    if (who.some((p) => left.has(p.id))) c.fillStyle = FIRE;
    c.beginPath();
    c.arc(0, -0.2, 0.2, 0, 7);
    c.fill();
    c.beginPath();
    c.moveTo(-0.36, 0.42);
    c.bezierCurveTo(-0.36, -0.06, 0.36, -0.06, 0.36, 0.42);
    c.closePath();
    c.fill();
    c.restore();
  },
  /** Stairs to another floor, standing in a room. */
  flight(c, w, h) {
    box(c, 0, 0, w, h, 0.04);
    c.lineWidth = 0.045;
    for (let i = 1; i < 6; i++) line(c, (w * i) / 6, 0.06, (w * i) / 6, h - 0.06);
  },
  steps(c, w, h) {
    const long = w >= h,
      L = long ? w : h;
    c.lineWidth = 0.05;
    for (let i = 0.55; i < L - 0.3; i += 0.42)
      long ? line(c, i, 0.1, i, h - 0.1) : line(c, 0.1, i, w - 0.1, i);
  },
};

export function drawPlan(cv, home, U, { steps = [], left = new Set(), away = null, paper } = {}) {
  // on real paper even a blueprint is blue on white
  const look = LOOKS[home.work && !paper ? 'work' : 'home'],
    UPSTAIRS = look.high;
  INK = look.ink;
  paper ??= look.paper;
  const org = [home.x - M, home.y - M],
    span = [home.w + 2 * M, home.h + 2 * M];
  U = Math.min(U, 4000 / Math.max(...span));
  cv.width = Math.round(span[0] * U);
  cv.height = Math.round(span[1] * U);
  const c = cv.getContext('2d'),
    low = Math.min(...home.rooms.map((r) => r.floor));
  c.setTransform(U, 0, 0, U, -org[0] * U, -org[1] * U);
  c.fillStyle = paper;
  c.fillRect(...org, ...span);
  for (const r of home.rooms)
    if (r.floor > low) {
      c.fillStyle = UPSTAIRS;
      c.fillRect(r.x, r.y, r.w, r.h);
    }
  c.strokeStyle = c.fillStyle = INK;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.save();
  c.globalAlpha = 0.1;
  c.lineWidth = 0.018;
  for (let x = Math.ceil(home.x / 0.7) * 0.7; x <= home.x + home.w; x += 0.7)
    line(c, x, home.y, x, home.y + home.h);
  for (let y = Math.ceil(home.y / 0.7) * 0.7; y <= home.y + home.h; y += 0.7)
    line(c, home.x, y, home.x + home.w, y);
  c.restore();
  c.lineCap = 'square';
  c.lineWidth = 0.2;
  for (const r of home.rooms) c.strokeRect(r.x, r.y, r.w, r.h);
  c.lineWidth = 0.32;
  for (const r of home.rooms)
    for (const s of SIDES)
      for (const [a, b] of open(home.rooms, r, s)) line(c, ...spot(r, s, a), ...spot(r, s, b));
  const floor = (r) => (r.floor > low ? UPSTAIRS : paper);
  for (const d of home.doors) if (!d.stairs) door(c, home, d, floor);
  for (const r of home.rooms) {
    for (const e of outer(r)) gate(c, r, e, floor(r));
    for (const w of panes(r)) pane(c, r, w, floor(r));
  }
  for (const r of home.rooms) {
    const at = layout(home, r);
    c.save();
    c.translate(r.x, r.y);
    c.strokeStyle = c.fillStyle = INK;
    c.lineCap = 'round';
    for (const [what, x, y, w, h, turn, hole] of at.things) {
      c.save();
      c.lineWidth = 0.06;
      c.translate(x + w / 2, y + h / 2);
      c.rotate((turn * Math.PI) / 2);
      const [a, b] = turn % 2 ? [h, w] : [w, h];
      c.translate(-a / 2, -b / 2);
      PEN[what](c, a, b, { who: home.people.filter((p) => p.room === r.id), left, away });
      c.restore();
      if (hole) {
        c.save();
        c.fillStyle = floor(r);
        c.fillRect(...hole);
        c.restore();
      }
    }
    if (r.check && !r.alarm) {
      // a flashlight: somebody looks in here
      const [x, y, k = 0.4] = at.alarm;
      c.save();
      c.translate(x, y);
      c.scale(k / 0.42, k / 0.42);
      c.rotate(-0.5);
      c.beginPath();
      c.moveTo(-0.46, -0.07);
      c.lineTo(-0.14, -0.07);
      c.lineTo(0, -0.15);
      c.lineTo(0, 0.15);
      c.lineTo(-0.14, 0.07);
      c.lineTo(-0.46, 0.07);
      c.closePath();
      c.fill();
      c.globalAlpha = 0.4;
      c.beginPath();
      c.moveTo(0.05, -0.15);
      c.lineTo(0.5, -0.36);
      c.lineTo(0.5, 0.36);
      c.lineTo(0.05, 0.15);
      c.closePath();
      c.fill();
      c.restore();
    }
    if (r.alarm) {
      const [x, y, k = 0.4] = at.alarm;
      c.save();
      c.fillStyle = floor(r);
      c.beginPath();
      c.arc(x, y, k, 0, 7);
      c.fill();
      c.fillStyle = INK;
      c.beginPath();
      c.arc(x, y, k * 0.33, 0, 7);
      c.fill();
      c.lineWidth = 0.19 * k;
      ring(c, x, y, k * 0.62);
      c.globalAlpha = 0.45;
      c.lineWidth = 0.12 * k;
      ring(c, x, y, k * 0.92);
      c.restore();
    }
    c.font = FONT(at.size);
    c.textAlign = 'left';
    c.textBaseline = 'alphabetic';
    at.lines.forEach((t, i) => c.fillText(t, at.label[0], at.label[1] + i * at.size * 1.08));
    c.restore();
  }
  // footprints pass under the names, not over them
  const names = home.rooms.map((r) => {
    const { size, lines, label } = layout(home, r),
      w = Math.max(...lines.map((t) => t.length)) * size * 0.6;
    return [r.x + label[0] - 0.1, r.y + label[1] - size * 0.9, w + 0.2, size * (1.08 * lines.length + 0.1)];
  });
  for (const s of steps)
    if (!names.some((b) => s.x > b[0] && s.x < b[0] + b[2] && s.y > b[1] && s.y < b[1] + b[3])) foot(c, s);
  return [org, span];
}
function door(c, home, d, floor) {
  const w = 0.95,
    a = home.rooms.find((r) => r.id === d.a),
    b = home.rooms.find((r) => r.id === d.b),
    into = d.vert ? (b.x + b.w / 2 > d.x ? 1 : -1) : b.y + b.h / 2 > d.y ? 1 : -1;
  c.save();
  c.translate(d.x, d.y);
  if (d.vert) c.rotate(Math.PI / 2);
  const s = d.vert ? -into : into,
    W = d.open ? 1.3 : w;
  c.fillStyle = floor(a);
  c.fillRect(-W / 2, -0.17, W, 0.34);
  if (!d.open) {
    c.translate(-w / 2, 0);
    c.lineCap = 'round';
    c.lineWidth = 0.075;
    line(c, 0, 0, 0, s * w);
    c.globalAlpha = 0.55;
    c.lineWidth = 0.035;
    c.beginPath();
    c.arc(0, 0, w, 0, (s * Math.PI) / 2, s < 0);
    c.stroke();
  }
  c.restore();
}
/** Runs `ink` with the x axis along the wall and y pointing out of the home. */
function onWall(c, r, { side, at }, ink) {
  const [x, y] = spot(r, side, at);
  c.save();
  c.translate(x, y);
  if (upright(side)) c.rotate(Math.PI / 2);
  c.scale(1, upright(side) ? -out(side) : out(side));
  ink();
  c.restore();
}
/** A way out in the wall: the front door, a back door, a fire escape or a balcony. A locked one has a bar across it. */
const gate = (c, r, e, fill) =>
  onWall(c, r, e, () => {
    const w = e.back ? 0.55 : 0.7;
    c.fillStyle = fill;
    c.lineCap = 'round';
    if (e.shut) {
      c.fillRect(-w, -0.12, 2 * w, 0.24);
      c.lineWidth = 0.05;
      c.strokeRect(-w, -0.12, 2 * w, 0.24);
      c.lineWidth = 0.13;
      line(c, -w - 0.12, 0.3, w + 0.12, 0.3);
      return;
    }
    c.fillRect(-w, -0.3, 2 * w, 0.6);
    c.lineWidth = 0.1;
    line(c, -w, 0, -w, e.back === 'balcony' || e.back === 'escape' ? 0.14 : 0.4);
    line(c, w, 0, w, e.back === 'balcony' || e.back === 'escape' ? 0.14 : 0.4);
    if (e.back === 'balcony' || e.back === 'escape') {
      c.lineCap = 'butt';
      c.lineWidth = 0.06;
      c.strokeRect(-1.05, 0.17, 2.1, 0.28);
      c.lineWidth = e.back === 'escape' ? 0.045 : 0.035;
      if (e.back === 'escape') for (let x = -0.85; x < 0.9; x += 0.17) line(c, x, 0.17, x, 0.45);
      else for (let x = -0.79; x < 0.9; x += 0.263) line(c, x, 0.35, x, 0.45);
    }
  });
const pane = (c, r, w, fill) =>
  onWall(c, r, w, () => {
    const L = Math.min(w.half ? w.half * 2 : 1.9, 2);
    c.fillStyle = fill;
    c.fillRect(-L / 2, -0.2, L, 0.4);
    c.lineCap = 'butt';
    c.lineWidth = 0.05;
    c.strokeRect(-L / 2, -0.16, L, 0.32);
    line(c, -L / 2, 0, L / 2, 0);
    if (r.ladder && w === panes(r)[0]) {
      c.lineCap = 'round';
      c.lineWidth = 0.07;
      line(c, -0.24, 0.1, -0.24, 0.46);
      line(c, 0.24, 0.1, 0.24, 0.46);
      for (const y of [0.22, 0.36]) line(c, -0.24, y, 0.24, y);
    }
  });
function foot(c, s) {
  c.save();
  c.translate(s.x, s.y);
  c.rotate(s.a);
  c.fillStyle = INK;
  c.globalAlpha = 0.92;
  c.beginPath();
  c.ellipse(0.07, s.side * 0.13, 0.125, 0.066, 0, 0, 7);
  c.fill();
  c.beginPath();
  c.ellipse(-0.12, s.side * 0.125, 0.062, 0.05, 0, 0, 7);
  c.fill();
  c.restore();
}
