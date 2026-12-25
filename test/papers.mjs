// Floor plans as people have them: printed with thick walls, drawn with double lines, sketched by hand, white on blue.
// `paper` makes up a home and draws it; `photo` takes a bad picture of it: askew, in a shadow, out of focus.
import assert from 'node:assert/strict';
import { across, facing, finish, hit, sheetOf } from '../public/build.js';
import { night } from '../public/core.js';

export function dice(seed) {
  let s = seed >>> 0;
  const r = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.in = (a, b) => a + (b - a) * r();
  r.int = (a, b) => Math.floor(r.in(a, b + 1));
  r.of = (l) => l[Math.floor(r() * l.length)];
  return r;
}

// ——— a home, in meters
/** Rooms, doors, windows and a front door. Rooms are lists of rectangles, because some have a corner missing. */
export function dwelling(r) {
  const w = r.in(7.5, 14),
    h = r.in(6, 10.5),
    hall = r.in(1.15, 1.7),
    up = r.in(0.38, 0.6) * (h - hall),
    rooms = [];
  const row = (y, d) => {
    let x = 0;
    const list = [];
    while (w - x > 0.01) {
      let step = r.in(1.7, 4.8);
      if (w - x - step < 1.7) step = w - x;
      list.push({ rects: [[x, y, step, d]] });
      x += step;
    }
    return list;
  };
  const top = row(0, up),
    low = row(up + hall, h - hall - up),
    way = { rects: [[0, up, w, hall]], hall: true };
  // sometimes the hall ends early, and the room at its end is deeper
  if (r() < 0.4 && top.at(-1).rects[0][2] < w - 4) {
    const q = top.at(-1).rects[0];
    way.rects[0][2] = w - q[2];
    q[3] += hall;
  }
  // a small room cut out of a corner of a large one, which leaves it with six walls
  const big = low[0].rects[0];
  let nook = null;
  if (r() < 0.4 && big[2] > 3.6 && big[3] > 3.4) {
    const [x, y, a, b] = big,
      nw = r.in(1.6, 1.9),
      nh = r.in(1.6, 1.8);
    low[0].rects = [
      [x + nw, y, a - nw, b],
      [x, y + nh, nw, b - nh],
    ];
    nook = { rects: [[x, y, nw, nh]] };
  }
  rooms.push(way, ...top, ...low, ...(nook ? [nook] : []));
  rooms.forEach((q, i) => (q.id = i));
  const doors = [],
    wide = r.in(0.75, 0.95);
  for (const q of rooms.slice(1)) {
    const [x, y, a, b] = q.rects[0],
      hw = way.rects[0][2],
      above = y < up,
      at = above ? up : up + hall;
    if (Math.min(x + a, hw) - x > wide + 0.44) {
      const open = r() < 0.12 && a > 3;
      const size = open ? Math.min(1.7, a - 0.8) : wide,
        lo = x + 0.2 + size / 2,
        hi = Math.min(x + a, hw) - 0.2 - size / 2,
        spot = r() < 0.4 ? r.of([lo, hi]) : r.in(lo, hi);
      doors.push({ a: 0, b: q.id, x: spot, y: at, w: size, open });
    } else doors.push({ a: 0, b: q.id, x: hw, y: up + hall / 2, w: wide * 0.9, vert: true });
  }
  const win = [];
  for (const q of [...top, ...low]) {
    const [x, , a] = q.rects[0];
    if (r() < 0.82) {
      const size = Math.min(a - 0.7, r.in(1, 2.2));
      win.push({ x: x + a / 2 + r.in(-0.2, 0.2) * (a - size - 0.6), y: top.includes(q) ? 0 : h, w: size });
    }
  }
  const front = { a: 0, x: 0, y: up + hall / 2, w: Math.min(0.9, hall - 0.25), vert: true };
  return { w, h, rooms, doors, win, front };
}

// ——— ink
/** `marks` keeps what was drawn, in order, for a page that is made of lines and not of points. */
export function sheet(W, H, shade = 1) {
  return { W, H, px: new Float32Array(W * H).fill(shade), marks: [{ box: [0, 0, W, H], v: shade }] };
}
const mix = (s, x, y, a, v) => {
  if (x < 0 || y < 0 || x >= s.W || y >= s.H || a <= 0) return;
  const i = y * s.W + x;
  s.px[i] += (v - s.px[i]) * Math.min(1, a);
};
export function line(s, x0, y0, x1, y1, w, v = 0) {
  s.marks.push({ line: [x0, y0, x1, y1], w, v });
  const r = w / 2 + 1,
    dx = x1 - x0,
    dy = y1 - y0,
    l2 = dx * dx + dy * dy || 1;
  for (let y = Math.floor(Math.min(y0, y1) - r); y <= Math.max(y0, y1) + r; y++)
    for (let x = Math.floor(Math.min(x0, x1) - r); x <= Math.max(x0, x1) + r; x++) {
      const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / l2)),
        d = Math.hypot(x - x0 - t * dx, y - y0 - t * dy);
      mix(s, x, y, w / 2 + 0.5 - d, v);
    }
}
export function box(s, x0, y0, x1, y1, v) {
  s.marks.push({ box: [x0, y0, x1, y1], v });
  for (let y = Math.round(y0); y < Math.round(y1); y++)
    for (let x = Math.round(x0); x < Math.round(x1); x++) mix(s, x, y, 1, v);
}
const frame = (s, x, y, w, h, t, v) => {
  line(s, x, y, x + w, y, t, v);
  line(s, x + w, y, x + w, y + h, t, v);
  line(s, x + w, y + h, x, y + h, t, v);
  line(s, x, y + h, x, y, t, v);
};
const arc = (s, cx, cy, R, a, b, t, v) => {
  for (let i = 0; i < 14; i++) {
    const p = a + ((b - a) * i) / 14,
      q = a + ((b - a) * (i + 1)) / 14;
    line(
      s,
      cx + R * Math.cos(p),
      cy + R * Math.sin(p),
      cx + R * Math.cos(q),
      cy + R * Math.sin(q),
      t,
      v,
    );
  }
};
/** Something that looks like letters or figures from a distance. */
const text = (s, r, x, y, n, size, t, v) => {
  for (let i = 0; i < n; i++) {
    const l = x + i * size * 0.72,
      P = [
        [0, 0],
        [0.5, 0],
        [0.5, 0.5],
        [0, 0.5],
        [0, 1],
        [0.5, 1],
      ].map(([a, b]) => [l + a * size, y + b * size]);
    for (let k = 0; k < 4; k++) line(s, ...r.of(P), ...r.of(P), t, v);
  }
};

export const STYLES = ['solid', 'double', 'line', 'grey', 'blue', 'hand'];
/** Draws a home. Returns the picture and where everything is on it. */
export function paper(r, style = r.of(STYLES), size = 1000) {
  const home = dwelling(r),
    k = (size * r.in(0.62, 0.8)) / Math.max(home.w, home.h),
    W = Math.round(home.w * k + size * 0.24),
    H = Math.round(home.h * k + size * 0.24),
    ox = (W - home.w * k) / 2,
    oy = (H - home.h * k) / 2,
    blue = style === 'blue',
    s = sheet(W, H, blue ? 0.3 : 1),
    X = (v) => ox + v * k,
    Y = (v) => oy + v * k,
    ink = blue ? 0.95 : style === 'grey' ? 0.45 : r.in(0.02, 0.2),
    thin = Math.max(1.3, size * r.in(0.0014, 0.0024)),
    bg = blue ? 0.3 : 1;
  const out = k * r.in(0.24, 0.4),
    inn = k * r.in(0.1, 0.16);
  // floors with a color of their own
  if (style === 'grey' || (style === 'solid' && r() < 0.4))
    for (const q of home.rooms) {
      const v = r.in(0.84, 1);
      for (const [x, y, w, h] of q.rects) box(s, X(x), Y(y), X(x + w), Y(y + h), v);
    }
  // walls, as edges between rooms with their gaps
  const segs = new Map(),
    add = (vert, at, lo, hi) => {
      const key = vert + at.toFixed(3);
      if (!segs.has(key)) segs.set(key, { vert, at, parts: [] });
      segs.get(key).parts.push([lo, hi]);
    };
  for (const q of home.rooms) {
    const inside = (x, y) =>
      q.rects.some(([a, b, w, h]) => x > a && x < a + w && y > b && y < b + h);
    for (const [x, y, w, h] of q.rects)
      for (const [vert, at, lo, hi, dx, dy] of [
        [false, y, x, x + w, 0, -1],
        [false, y + h, x, x + w, 0, 1],
        [true, x, y, y + h, -1, 0],
        [true, x + w, y, y + h, 1, 0],
      ]) {
        const n = 40;
        for (let i = 0; i < n; i++) {
          const a = lo + ((hi - lo) * i) / n,
            b = lo + ((hi - lo) * (i + 1)) / n,
            m = (a + b) / 2;
          if (!inside((vert ? at : m) + dx * 0.05, (vert ? m : at) + dy * 0.05)) add(vert, at, a, b);
        }
      }
  }
  const single = style === 'line' || style === 'hand',
    wob = () => (style === 'hand' ? r.in(-1, 1) * size * 0.0022 : 0);
  const pieces = [];
  for (const { vert, at, parts } of segs.values()) {
    parts.sort((a, b) => a[0] - b[0]);
    const join = [];
    for (const [a, b] of parts)
      if (join.length && a <= join.at(-1)[1] + 1e-3) join.at(-1)[1] = Math.max(b, join.at(-1)[1]);
      else join.push([a, b]);
    const edge = vert ? at < 0.01 || at > home.w - 0.01 : at < 0.01 || at > home.h - 0.01,
      holes = [...home.doors, home.front, ...home.win.map((q) => ({ ...q, win: true }))]
        .filter((d) => !!d.vert === vert && Math.abs((vert ? d.x : d.y) - at) < 0.01)
        .map((d) => [(vert ? d.y : d.x) - d.w / 2, (vert ? d.y : d.x) + d.w / 2, d]);
    let free = join;
    for (const [a, b] of holes)
      free = free.flatMap(([m, n]) =>
        b <= m || a >= n
          ? [[m, n]]
          : [
              [m, a],
              [b, n],
            ].filter(([u, v]) => v - u > 0.01),
      );
    pieces.push({ vert, at, free, holes, T: edge ? out : inn });
  }
  const bar = (vert, at, lo, hi, T, v) => {
    const c = vert ? X(at) : Y(at),
      a = (vert ? Y : X)(lo),
      b = (vert ? Y : X)(hi);
    if (vert) box(s, c - T / 2, a, c + T / 2, b, v);
    else box(s, a, c - T / 2, b, c + T / 2, v);
  };
  // walls run into corners
  const ends = (p, [lo, hi]) =>
    [lo, hi].map((v, i) => {
      const meets = pieces.filter(
        (q) =>
          q.vert !== p.vert &&
          Math.abs(q.at - v) < 0.01 &&
          q.free.some(([a, b]) => p.at > a - 0.02 && p.at < b + 0.02),
      );
      return meets.length ? v + ((i ? 1 : -1) * Math.max(...meets.map((q) => q.T))) / 2 / k : v;
    });
  if (single)
    for (const p of pieces)
      for (const f of p.free) {
        const [a, b] = f,
          c = p.vert ? X(p.at) : Y(p.at),
          u = (p.vert ? Y : X)(a),
          v = (p.vert ? Y : X)(b),
          t = thin * (style === 'hand' ? 1.5 : 1.8);
        if (p.vert) line(s, c + wob(), u + wob(), c + wob(), v + wob(), t, ink);
        else line(s, u + wob(), c + wob(), v + wob(), c + wob(), t, ink);
      }
  else {
    for (const p of pieces) for (const f of p.free) bar(p.vert, p.at, ...ends(p, f), p.T, ink);
    if (style === 'double')
      for (const p of pieces)
        for (const f of p.free) {
          const [a, b] = ends(p, f),
            m = (thin * 1.2) / k;
          bar(p.vert, p.at, a + m, b - m, p.T - thin * 2.4, bg);
        }
  }
  // doors: a leaf and the arc it swings through, or only a gap
  const leaf = r() < 0.75;
  for (const { vert, at, holes, T } of pieces)
    for (const [lo, hi, d] of holes) {
      const c = vert ? X(at) : Y(at),
        a = (vert ? Y : X)(lo),
        b = (vert ? Y : X)(hi);
      if (d.win) {
        const n = single ? 2 : r.of([2, 3]),
          w = single ? thin * 6 : T;
        for (let i = 0; i < n; i++) {
          const o = c - w / 2 + (w * i) / (n - 1);
          if (vert) line(s, o, a, o, b, thin, ink);
          else line(s, a, o, b, o, thin, ink);
        }
        for (const e of [a, b])
          if (vert) line(s, c - w / 2, e, c + w / 2, e, thin, ink);
          else line(s, e, c - w / 2, e, c + w / 2, thin, ink);
      } else if (leaf && !d.open) {
        const R = b - a,
          dir = r.of([-1, 1]);
        if (vert) {
          line(s, c, a, c + dir * R, a, thin, ink);
          arc(s, c, a, R, dir > 0 ? 0 : Math.PI, Math.PI / 2, thin * 0.8, ink);
        } else {
          line(s, a, c, a, c + dir * R, thin, ink);
          arc(s, a, c, R, 0, (dir * Math.PI) / 2, thin * 0.8, ink);
        }
      }
    }
  // what stands in the rooms, and what is written there
  const busy = r() < 0.7;
  for (const q of home.rooms) {
    const [x, y, w, h] = q.rects[0],
      t = size * 0.017;
    text(s, r, X(x + w / 2) - t, Y(y + h / 2) - t / 2, r.int(2, 6), t, thin * 0.8, ink);
    if (!busy || q.hall || Math.min(w, h) < 2) continue;
    const pad = (T) => T / k / 2 + 0.12,
      fw = r.in(0.9, 1.6),
      fh = r.in(0.6, 1.9);
    if (w > fw + 0.9 && h > fh + 1.3) {
      const fx = r() < 0.5 ? x + pad(out) : x + w - pad(out) - fw,
        fy = y < 0.1 ? y + pad(out) : y + h - pad(out) - fh;
      frame(s, X(fx), Y(fy), fw * k, fh * k, thin, ink);
      frame(s, X(fx) + thin * 4, Y(fy) + thin * 4, fw * k - thin * 8, fh * k * 0.3, thin * 0.8, ink);
    }
  }
  // measures outside the walls, and a title
  if (r() < 0.6) {
    const y = Y(home.h) + size * 0.045 + out / 2;
    line(s, X(0), y, X(home.w), y, thin * 0.8, ink);
    for (const q of [0, home.w / 2, home.w]) line(s, X(q) - 5, y + 5, X(q) + 5, y - 5, thin, ink);
    text(s, r, X(home.w / 4), y - size * 0.022, 4, size * 0.015, thin * 0.8, ink);
    text(s, r, X(0), Y(0) - size * 0.08, 14, size * 0.022, thin, ink);
  }
  if (r() < 0.2) frame(s, 6, 6, W - 12, H - 12, thin, ink);
  const place = ([x, y, w, h]) => [X(x), Y(y), X(x + w), Y(y + h)];
  return {
    ...s,
    style,
    home,
    k,
    rooms: home.rooms.map((q) => ({ id: q.id, hall: q.hall, rects: q.rects.map(place) })),
    doors: home.doors.map((d) => ({ ...d, x: X(d.x), y: Y(d.y), w: d.w * k })),
    front: { ...home.front, x: X(home.front.x), y: Y(home.front.y) },
  };
}

// ——— the picture somebody takes of it
/** The mapping that takes the corners of the unit square to four points. */
export function square([a, b, c, d]) {
  const sx = a[0] - b[0] + c[0] - d[0],
    sy = a[1] - b[1] + c[1] - d[1],
    dx1 = b[0] - c[0],
    dx2 = d[0] - c[0],
    dy1 = b[1] - c[1],
    dy2 = d[1] - c[1],
    q = dx1 * dy2 - dx2 * dy1,
    g = (sx * dy2 - dx2 * sy) / q,
    h = (dx1 * sy - sx * dy1) / q;
  return [b[0] - a[0] + g * b[0], d[0] - a[0] + h * d[0], a[0], b[1] - a[1] + g * b[1], d[1] - a[1] + h * d[1], a[1], g, h, 1];
}
const map = (m, x, y) => {
  const w = m[6] * x + m[7] * y + m[8];
  return [(m[0] * x + m[1] * y + m[2]) / w, (m[3] * x + m[4] * y + m[5]) / w];
};
const back = ([a, b, c, d, e, f, g, h, i]) => [
  e * i - f * h,
  c * h - b * i,
  b * f - c * e,
  f * g - d * i,
  a * i - c * g,
  c * d - a * f,
  d * h - e * g,
  b * g - a * h,
  a * e - b * d,
];
/** `bad` from 0 (a clean scan) to 1 (a hurried photo). Returns pixels, and `to`, which takes a point of the paper to the photo. */
export function photo(r, p, bad = r()) {
  const { W, H } = p,
    turn = r.in(-0.12, 0.12) * bad,
    skew = () => r.in(-0.05, 0.05) * bad,
    grow = 1 + 0.16 * bad,
    cos = Math.cos(turn),
    sin = Math.sin(turn),
    PW = Math.round(W * grow),
    PH = Math.round(H * grow);
  const quad = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ].map(([u, v]) => {
      const x = (u - 0.5 + skew()) * W,
        y = (v - 0.5 + skew()) * H;
      return [PW / 2 + x * cos - y * sin, PH / 2 + x * sin + y * cos];
    }),
    m = square(quad),
    inv = back(m),
    data = new Uint8ClampedArray(PW * PH * 4),
    desk = r.in(0.25, 0.6),
    lx = r.in(-0.3, 0.3) * bad,
    ly = r.in(-0.3, 0.3) * bad,
    dark = bad > 0.3 && r() < 0.6 ? r.in(0.15, 0.4) : 0,
    edge = r.in(0.2, 0.8),
    tilt = r.in(-0.6, 0.6),
    blur = bad * r.in(0, 0.9),
    light = 1 - 0.25 * bad * r(),
    grain = 0.05 * bad,
    warm = r.in(0, 0.12) * bad;
  const get = (x, y) => {
    const i = Math.floor(x),
      j = Math.floor(y);
    if (i < 0 || j < 0 || i >= W - 1 || j >= H - 1) return i < -1 || j < -1 || i > W || j > H ? desk : 1;
    const a = x - i,
      b = y - j,
      n = j * W + i;
    return (
      (p.px[n] * (1 - a) + p.px[n + 1] * a) * (1 - b) + (p.px[n + W] * (1 - a) + p.px[n + W + 1] * a) * b
    );
  };
  for (let y = 0; y < PH; y++)
    for (let x = 0; x < PW; x++) {
      const [u, v] = map(inv, x, y),
        sx = u * W,
        sy = v * H;
      let g = get(sx, sy);
      if (blur > 0.15)
        g =
          (g * 2 + get(sx + blur, sy) + get(sx - blur, sy) + get(sx, sy + blur) + get(sx, sy - blur)) / 6;
      const a = x / PW - 0.5,
        b = y / PH - 0.5;
      g *= light * (1 + lx * a + ly * b);
      if (dark) {
        const d = a - (edge - 0.5) + tilt * b;
        g *= 1 - dark / (1 + Math.exp(-d * 45));
      }
      g += (r() - 0.5) * 2 * grain;
      const i = (y * PW + x) * 4;
      data[i] = g * 255;
      data[i + 1] = g * 255 * (1 - warm * 0.4);
      data[i + 2] = g * 255 * (1 - warm);
      data[i + 3] = 255;
    }
  return { width: PW, height: PH, data, bad, to: ([x, y]) => map(m, x / W, y / H) };
}

/** A plan drawn in the style number `i`, and its picture. */
export const drawn = (seed, bad = 0) => {
  const r = dice(seed * 7919 + 13),
    p = paper(r, STYLES[seed % STYLES.length]);
  return { ...p, windows: dwelling(dice(seed * 7919 + 13)).win.length, picture: photo(r, p, bad) };
};
/** Everything a home needs to be burned. */
export function sound(plan) {
  for (const a of plan.rooms) {
    assert(Math.min(a.w, a.h) >= 1.4 - 1e-6, `a room is ${a.w} by ${a.h}`);
    for (const b of plan.rooms) assert(a === b || sheetOf(a) !== sheetOf(b) || !hit(a, b), 'two rooms overlap');
  }
  const got = new Set([plan.front.room]);
  for (const id of got) for (const d of plan.doors) if (d.a === id || d.b === id) got.add(d.a === id ? d.b : d.a);
  assert.equal(got.size, plan.rooms.length, 'every room can be reached');
  assert.deepEqual(across(plan), [], 'nothing stands across the way in');
  const { room, side, at } = plan.front,
    near = plan.rooms.filter((r) => sheetOf(r) === 0);
  assert(
    facing(near, plan.rooms.find((r) => r.id === room), side).some(([a, b]) => at > a && at < b),
    'the front door leads outside',
  );
  const home = finish(plan);
  for (const r of home.rooms) night(home, r.id);
}
