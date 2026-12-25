// Reads a floor plan off a picture: a scan, a screenshot, or a photo taken at an angle. Everything happens on this device.
// 1. ink      what is drawn, whatever the light and the color of the paper
// 2. straight the picture turned and stretched until its walls are upright
// 3. walls    thick strokes, pairs of thin ones, or single lines: each guess is tried, and the most home-like result wins
// 4. rooms    what the walls enclose once the doors and windows in them are closed
// 5. boxes    the same rooms as rectangles with walls in common, which is how a home is kept here

const SIZE = 900;

/** The picture as darkness from 0 to 1, no larger than it needs to be. */
function shades({ data, width, height }) {
  const k = Math.max(1, Math.max(width, height) / SIZE),
    W = Math.floor(width / k),
    H = Math.floor(height / k),
    px = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    const y0 = Math.floor(y * k),
      y1 = Math.max(y0 + 1, Math.floor((y + 1) * k));
    for (let x = 0; x < W; x++) {
      const x0 = Math.floor(x * k),
        x1 = Math.max(x0 + 1, Math.floor((x + 1) * k));
      let sum = 0;
      for (let j = y0; j < y1; j++)
        for (let i = x0; i < x1; i++) {
          const n = (j * width + i) * 4;
          sum += data[n] * 0.3 + data[n + 1] * 0.59 + data[n + 2] * 0.11;
        }
      px[y * W + x] = sum / ((y1 - y0) * (x1 - x0) * 255);
    }
  }
  return { W, H, px, k };
}
const part = (list, q) => list[Math.min(list.length - 1, Math.floor(list.length * q))];

/** How much darker than the paper around it every point is; on a dark sheet, how much lighter. `white` says that the sheet is not a dark one, whatever lies in the middle of it. */
function ink({ W, H, px }, white) {
  const S = Math.max(24, Math.round(Math.max(W, H) / 20)),
    nx = Math.ceil(W / S),
    ny = Math.ceil(H / S),
    lo = new Float32Array(nx * ny),
    hi = new Float32Array(nx * ny);
  let dark = 0,
    light = 0;
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const v = [];
      for (let y = j * S; y < Math.min(H, (j + 1) * S); y += 2)
        for (let x = i * S; x < Math.min(W, (i + 1) * S); x += 2) v.push(px[y * W + x]);
      v.sort((a, b) => a - b);
      lo[j * nx + i] = part(v, 0.25);
      hi[j * nx + i] = part(v, 0.75);
      if (i > nx * 0.2 && i < nx * 0.8 && j > ny * 0.2 && j < ny * 0.8) {
        const m = part(v, 0.5);
        dark += m - part(v, 0.04);
        light += part(v, 0.96) - m;
      }
    }
  const blue = !white && light > dark * 1.25,
    // under a thick wall there is no paper to be seen: take it from the neighbors
    tiles = blue ? lo : hi,
    paper = tiles.map((_, n) => {
      const i = n % nx,
        j = (n - i) / nx,
        v = [];
      for (let b = Math.max(0, j - 1); b <= Math.min(ny - 1, j + 1); b++)
        for (let a = Math.max(0, i - 1); a <= Math.min(nx - 1, i + 1); a++) v.push(tiles[b * nx + a]);
      v.sort((a, b) => a - b);
      const m = part(v, 0.5);
      return blue ? Math.min(tiles[n], m * 1.15 + 0.02) : Math.max(tiles[n], m * 0.92);
    }),
    out = new Float32Array(W * H),
    depth = (g, p) => Math.max(0, blue ? (g - p) / (1 - p + 0.05) : (p - g) / (p + 0.02));
  const sheet = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    const v = Math.max(0, Math.min(ny - 1.001, (y + 0.5) / S - 0.5)),
      j = Math.min(ny - 1, Math.floor(v)),
      j1 = Math.min(ny - 1, j + 1),
      b = v - j;
    for (let x = 0; x < W; x++) {
      const u = Math.max(0, Math.min(nx - 1.001, (x + 0.5) / S - 0.5)),
        i = Math.min(nx - 1, Math.floor(u)),
        i1 = Math.min(nx - 1, i + 1),
        a = u - i,
        p =
          (paper[j * nx + i] * (1 - a) + paper[j * nx + i1] * a) * (1 - b) +
          (paper[j1 * nx + i] * (1 - a) + paper[j1 * nx + i1] * a) * b,
        n = y * W + x;
      sheet[n] = p;
      out[n] = depth(px[n], p);
    }
  }
  const some = [];
  for (let n = 0; n < out.length; n += 7) if (out[n] > 0.08) some.push(out[n]);
  some.sort((a, b) => a - b);
  // the darkest strokes set the measure for the rest
  const full = Math.max(0.12, part(some, 0.85) ?? 1);
  return {
    W,
    H,
    px: out.map((v) => Math.min(1, v / full)),
    /** The ink at a point as bright as `g`. */
    at: (x, y, g) =>
      depth(g, sheet[Math.max(0, Math.min(H - 1, y | 0)) * W + Math.max(0, Math.min(W - 1, x | 0))]) / full,
  };
}

// ——— straight
/** The slope of the lines that run along, and how it changes from one edge to the other: the pair that piles most ink on the fewest lines. */
function slope(points, mid, span) {
  const bins = new Float32Array(4096);
  const pile = (a, b, bin) => {
    bins.fill(0);
    for (let i = 0; i < points.length; i += 2) {
      const u = points[i] - mid[0],
        v = points[i + 1] - mid[1],
        w = v - (a + (b * v) / span) * u,
        q = w / bin + 2048,
        n = Math.floor(q),
        f = q - n;
      if (n < 0 || n > 4094) continue;
      bins[n] += 1 - f;
      bins[n + 1] += f;
    }
    let e = 0;
    for (const v of bins) e += v * v;
    return e * bin;
  };
  let best = [0, 0],
    top = -1;
  for (let a = -0.45; a <= 0.451; a += 0.01)
    for (let b = -0.3; b <= 0.301; b += 0.05) {
      const e = pile(a, b, 3) * (1 - 0.15 * Math.abs(a) - 0.25 * Math.abs(b));
      if (e > top) {
        top = e;
        best = [a, b];
      }
    }
  for (let da = 0.006, db = 0.03, bin = 2; da > 0.0003; da /= 2, db /= 2, bin = Math.max(1, bin * 0.7)) {
    top = pile(...best, bin);
    for (let moved = true, n = 0; moved && n < 12; n++) {
      moved = false;
      for (const [p, q] of [
        [da, 0],
        [-da, 0],
        [0, db],
        [0, -db],
        [da, db],
        [-da, -db],
      ]) {
        const e = pile(best[0] + p, best[1] + q, bin);
        if (e > top * 1.0001) {
          top = e;
          best = [best[0] + p, best[1] + q];
          moved = true;
        }
      }
    }
  }
  return best;
}
/** The mapping that takes the corners of the unit square to four points. */
export function square([a, b, c, d]) {
  const sx = a[0] - b[0] + c[0] - d[0],
    sy = a[1] - b[1] + c[1] - d[1],
    x1 = b[0] - c[0],
    x2 = d[0] - c[0],
    y1 = b[1] - c[1],
    y2 = d[1] - c[1],
    q = x1 * y2 - x2 * y1,
    g = (sx * y2 - x2 * sy) / q,
    h = (x1 * sy - sx * y1) / q;
  return [
    b[0] - a[0] + g * b[0],
    d[0] - a[0] + h * d[0],
    a[0],
    b[1] - a[1] + g * b[1],
    d[1] - a[1] + h * d[1],
    a[1],
    g,
    h,
    1,
  ];
}
export const through = (m, x, y) => {
  const w = m[6] * x + m[7] * y + m[8];
  return [(m[0] * x + m[1] * y + m[2]) / w, (m[3] * x + m[4] * y + m[5]) / w];
};
/** Turns the picture upright. `from` takes a point of the result back to the picture. */
function straight({ W, H, px }) {
  const along = [],
    down = [],
    on = (n) => px[n] > 0.4;
  for (let y = 2; y < H - 2; y++)
    for (let x = 2; x < W - 2; x++) {
      const n = y * W + x;
      if (!on(n)) continue;
      const l = on(n - 1) && on(n - 2),
        r = on(n + 1) && on(n + 2),
        u = on(n - W) && on(n - 2 * W),
        d = on(n + W) && on(n + 2 * W);
      if (l && r && !(u && d)) along.push(x, y);
      if (u && d && !(l && r)) down.push(y, x);
    }
  const few = (l) => {
      const step = Math.ceil(l.length / 2 / 7000),
        out = [];
      for (let i = 0; i < l.length / 2; i += step) out.push(l[2 * i], l[2 * i + 1]);
      return Float32Array.from(out);
    },
    cx = W / 2,
    cy = H / 2;
  if (along.length < 200 || down.length < 200) return null;
  const [a, b] = slope(few(along), [cx, cy], H),
    [c, d] = slope(few(down), [cy, cx], W);
  // where a line that crosses the middle at `v` meets one that crosses it at `u`
  const meet = (u, v) => {
      const p = a + (b * v) / H,
        q = c + (d * u) / W,
        y = (v + p * u) / (1 - p * q);
      return [cx + u + q * y, cy + y];
    },
    U = W * 0.4,
    V = H * 0.4,
    quad = [meet(-U, -V), meet(U, -V), meet(U, V), meet(-U, V)],
    far = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]),
    w = (far(quad[0], quad[1]) + far(quad[3], quad[2])) / 2,
    h = (far(quad[0], quad[3]) + far(quad[1], quad[2])) / 2,
    m = square(quad),
    // the whole picture has to fit, plus a little paper all around
    pad = 0.17,
    NW = Math.round(w * (1 + 2 * pad)),
    NH = Math.round(h * (1 + 2 * pad)),
    from = (x, y) => through(m, x / w - pad, y / h - pad),
    out = new Float32Array(NW * NH);
  for (let y = 0; y < NH; y++)
    for (let x = 0; x < NW; x++) {
      const [u, v] = from(x + 0.5, y + 0.5),
        i = Math.floor(u - 0.5),
        j = Math.floor(v - 0.5);
      if (i < 0 || j < 0 || i >= W - 1 || j >= H - 1) continue;
      const f = u - 0.5 - i,
        g = v - 0.5 - j,
        n = j * W + i;
      out[y * NW + x] =
        (px[n] * (1 - f) + px[n + 1] * f) * (1 - g) + (px[n + W] * (1 - f) + px[n + W + 1] * f) * g;
    }
  return { W: NW, H: NH, px: out, map: { m, w, h, pad } };
}

// ——— walls. A mask is one byte for every point.
/** What a brush of w × h points can paint without leaving the mask. A few points may be missing under it. */
function brush(mask, W, H, w, h, miss = 0.06) {
  const S = new Int32Array((W + 1) * (H + 1));
  for (let y = 0; y < H; y++) {
    let row = 0;
    for (let x = 0; x < W; x++) {
      row += mask[y * W + x];
      S[(y + 1) * (W + 1) + x + 1] = S[y * (W + 1) + x + 1] + row;
    }
  }
  const D = new Int32Array((W + 1) * (H + 1)),
    need = w * h * (1 - miss);
  for (let y = 0; y + h <= H; y++)
    for (let x = 0; x + w <= W; x++) {
      const a = y * (W + 1) + x,
        b = a + h * (W + 1);
      if (S[b + w] - S[b] - S[a + w] + S[a] < need) continue;
      D[a]++;
      D[a + w]--;
      D[b]--;
      D[b + w]++;
    }
  const out = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    let row = 0;
    for (let x = 0; x < W; x++) {
      row += D[y * (W + 1) + x];
      D[y * (W + 1) + x] = row + (y ? D[(y - 1) * (W + 1) + x] : 0);
      if (D[y * (W + 1) + x] > 0 && mask[y * W + x]) out[y * W + x] = 1;
    }
  }
  return out;
}
const either = (a, b) => a.map((v, i) => v | b[i]);
function grow(mask, W, H, by) {
  let m = mask;
  for (let k = 0; k < by; k++) {
    const o = m.slice();
    for (let y = 1; y < H - 1; y++)
      for (let x = 1; x < W - 1; x++) {
        const n = y * W + x;
        if (!m[n] && (m[n - 1] || m[n + 1] || m[n - W] || m[n + W])) o[n] = 1;
      }
    m = o;
  }
  return m;
}
/** Fills the space between strokes that run side by side, no farther apart than `gap`. */
function between(mask, W, H, gap, down) {
  const out = mask.slice(),
    [N, L, s, t] = down ? [W, H, W, 1] : [H, W, 1, W];
  for (let i = 0; i < N; i++) {
    let last = -1e9;
    for (let j = 0; j < L; j++) {
      if (!mask[i * t + j * s]) continue;
      if (j - last > 1 && j - last - 1 <= gap) for (let q = last + 1; q < j; q++) out[i * t + q * s] = 1;
      last = j;
    }
  }
  return out;
}
/** How much space the shape that `s` belongs to shuts in. */
function shut0(label, s, x0, y0, w, h, W) {
  const id = label[s],
    seen = new Uint8Array((w + 2) * (h + 2)),
    queue = [0];
  let out = 1;
  seen[0] = 1;
  while (queue.length) {
    const n = queue.pop(),
      x = n % (w + 2),
      y = (n - x) / (w + 2);
    for (const [u, v] of [
      [x + 1, y],
      [x - 1, y],
      [x, y + 1],
      [x, y - 1],
    ]) {
      if (u < 0 || v < 0 || u > w + 1 || v > h + 1 || seen[v * (w + 2) + u]) continue;
      if (u && v && u <= w && v <= h && label[(y0 + v - 1) * W + x0 + u - 1] === id) continue;
      seen[v * (w + 2) + u] = 1;
      out++;
      queue.push(v * (w + 2) + u);
    }
  }
  return (w + 2) * (h + 2) - out;
}
/** The drawing without its writing and its furniture: small shapes that touch nothing else and are more air than ink, and closed ones too wide to be a piece of wall. */
function wordless(dark, W, H, S) {
  const label = new Int32Array(W * H),
    out = dark.slice(),
    queue = new Int32Array(W * H);
  let id = 0;
  for (let s = 0; s < W * H; s++) {
    if (!dark[s] || label[s]) continue;
    let a = 0,
      b = 0,
      x0 = W,
      x1 = 0,
      y0 = H,
      y1 = 0;
    queue[b++] = s;
    label[s] = ++id;
    while (a < b) {
      const n = queue[a++],
        x = n % W,
        y = (n - x) / W;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
      for (let j = Math.max(0, y - 1); j <= Math.min(H - 1, y + 1); j++)
        for (let i = Math.max(0, x - 1); i <= Math.min(W - 1, x + 1); i++) {
          const m = j * W + i;
          if (dark[m] && !label[m]) {
            label[m] = id;
            queue[b++] = m;
          }
        }
    }
    const w = x1 - x0 + 1,
      h = y1 - y0 + 1,
      big = Math.max(w, h),
      small = Math.min(w, h),
      full = b / (w * h);
    if ((big < S * 0.11 && full < 0.62) || (small < S * 0.045 && big < S * 0.3 && full < 0.55 && small > 5))
      for (let k = 0; k < b; k++) out[queue[k]] = 0;
    else if (small > S * 0.045 && big < S * 0.36 && full < 0.5 && shut0(label, s, x0, y0, w, h, W) > w * h * 0.5)
      for (let k = 0; k < b; k++) out[queue[k]] = 0;
  }
  return out;
}
/** Clears whatever is too thick to be a wall: the table around the sheet, a shadow, a thumb. */
function offDesk({ W, H, px }) {
  const k = Math.round((Math.max(W, H) / 1.34) * 0.06),
    dark = Uint8Array.from(px.map((v) => (v > 0.36 ? 1 : 0))),
    fat = brush(dark, W, H, k, k, 0.03);
  // its frayed edge goes with it
  const near = between(between(fat, W, H, 3, true), W, H, 3, false),
    edge = Math.round(k * 0.5),
    S = new Int32Array((W + 1) * (H + 1));
  for (let y = 0; y < H; y++)
    for (let x = 0, row = 0; x < W; x++) {
      row += near[y * W + x];
      S[(y + 1) * (W + 1) + x + 1] = S[y * (W + 1) + x + 1] + row;
    }
  if (!S[S.length - 1]) return;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const l = Math.max(0, x - edge),
        r = Math.min(W, x + edge + 1),
        t = Math.max(0, y - edge),
        b = Math.min(H, y + edge + 1);
      if (S[b * (W + 1) + r] - S[t * (W + 1) + r] - S[b * (W + 1) + l] + S[t * (W + 1) + l]) px[y * W + x] = 0;
    }
}
/** Takes the ends of the walls through to the far line of the wall they run into. */
function onward(mask, dark, W, H, gap, down) {
  const out = mask.slice(),
    [N, L, s, t] = down ? [W, H, W, 1] : [H, W, 1, W];
  for (let i = 0; i < N; i++)
    for (let j = 1; j < L - 1; j++) {
      const n = i * t + j * s;
      if (!mask[n]) continue;
      for (const d of [-1, 1]) {
        if (mask[n + d * s]) continue;
        let far = 0;
        for (let q = 1; q <= gap + 2 && j + d * q >= 0 && j + d * q < L; q++) if (dark[n + d * q * s]) far = q;
        for (let q = 1; q <= far; q++) out[n + d * q * s] = 1;
      }
    }
  return out;
}
/** Every way to tell the walls from the rest of the drawing. */
function guesses(dark, W, H) {
  const S = Math.max(W, H) / 1.34,
    long = Math.round(S * 0.021),
    flat = brush(dark, W, H, long, 1),
    tall = brush(dark, W, H, 1, long),
    list = [];
  for (const t of [3, 4, 6, 9]) {
    const m = brush(dark, W, H, t, t, 0.02);
    list.push({ how: `solid ${t}`, walls: m, thick: t });
  }
  for (const c of [0.01, 0.018, 0.03, 0.05]) {
    const gap = Math.max(3, Math.round(S * c)),
      a = between(flat, W, H, gap, true),
      b = between(tall, W, H, gap, false),
      t = 4;
    list.push({
      how: `double ${gap}`,
      walls: grow(
        either(
          onward(brush(a, W, H, long, t, 0.04), dark, W, H, gap, false),
          onward(brush(b, W, H, t, long, 0.04), dark, W, H, gap, true),
        ),
        W,
        H,
        1,
      ),
      thick: t,
      pairs: true,
    });
  }
  list.push({ how: 'line', walls: drawn(dark, W, H), line: true });
  return list.flatMap((g) => [g, { ...g, how: `${g.how}+`, walls: longer(g.walls, W, H, S) }]);
}
/** Every wall a touch longer: next to a door the corner of two walls is often left open by a hair. */
function longer(mask, W, H, S) {
  const out = mask.slice(),
    by = Math.max(3, Math.round(S * 0.009)),
    long = S * 0.03;
  for (const down of [false, true]) {
    const [N, L, s, t] = down ? [W, H, W, 1] : [H, W, 1, W];
    for (let i = 0; i < N; i++)
      for (let j = 0; j < L; j++) {
        if (!mask[i * t + j * s]) continue;
        const a = j;
        while (j < L && mask[i * t + j * s]) j++;
        if (j - a < long) continue;
        for (let q = Math.max(0, a - by); q < a; q++) out[i * t + q * s] = 1;
        for (let q = j; q < Math.min(L, j + by); q++) out[i * t + q * s] = 1;
      }
  }
  return out;
}
/** Every straight stroke, also one drawn by an unsteady hand. */
function drawn(dark, W, H) {
  const S = Math.max(W, H) / 1.34,
    long = Math.round(S * 0.036),
    fat = grow(dark, W, H, 1);
  return grow(either(brush(fat, W, H, long, 2), brush(fat, W, H, 2, long)), W, H, 1);
}
/** Every shape on the drawing that touches nothing else: where it is and how much ink it has. */
function shapes(mask, W, H) {
  const label = new Int32Array(W * H),
    queue = new Int32Array(W * H),
    list = [null];
  for (let s = 0; s < W * H; s++) {
    if (!mask[s] || label[s]) continue;
    const id = list.length,
      r = { id, n: 0, x0: W, y0: H, x1: 0, y1: 0 };
    let a = 0,
      b = 0;
    queue[b++] = s;
    label[s] = id;
    while (a < b) {
      const n = queue[a++],
        x = n % W,
        y = (n - x) / W;
      r.x0 = Math.min(r.x0, x);
      r.x1 = Math.max(r.x1, x);
      r.y0 = Math.min(r.y0, y);
      r.y1 = Math.max(r.y1, y);
      for (let j = Math.max(0, y - 1); j <= Math.min(H - 1, y + 1); j++)
        for (let i = Math.max(0, x - 1); i <= Math.min(W - 1, x + 1); i++) {
          const m = j * W + i;
          if (mask[m] && !label[m]) label[(queue[b++] = m)] = id;
        }
    }
    r.n = b;
    list.push(r);
  }
  return { label, list };
}
/** The house without what is drawn around it: the lines that measure it, the edge of the sheet, the table. */
function alone(mask, W, H, rim) {
  const S = Math.max(W, H) / 1.34,
    { label, list } = shapes(mask, W, H);
  const out = mask.slice(),
    drop = new Set(),
    straight = (r) => r && Math.min(r.x1 - r.x0, r.y1 - r.y0) < S * 0.06 && Math.max(r.x1 - r.x0, r.y1 - r.y0) > S * 0.12;
  // a rectangle around everything, with bare paper inside most of its edge: the frame of the drawing
  const all = list.slice(1).filter((r) => r.n > S * 0.02),
    x0 = Math.min(...all.map((r) => r.x0)),
    x1 = Math.max(...all.map((r) => r.x1)),
    y0 = Math.min(...all.map((r) => r.y0)),
    y1 = Math.max(...all.map((r) => r.y1)),
    hem = Math.round(S * 0.045);
  for (const r of all) {
    if (r.x1 - r.x0 < (x1 - x0) * 0.9 || r.y1 - r.y0 < (y1 - y0) * 0.9) continue;
    const deep = (x, y) => Math.min(x - r.x0, r.x1 - x, y - r.y0, r.y1 - y);
    let far = 0,
      bare = 0,
      sum = 0;
    for (let n = 0; n < label.length; n++)
      if (label[n] === r.id && deep(n % W, Math.floor(n / W)) > hem) far++;
    if (far > r.n * 0.03) continue;
    // from every point of its edge, is there anything else close by?
    for (const down of [false, true])
      for (const dir of [1, -1])
        for (let j = (down ? r.x0 : r.y0) + hem; j < (down ? r.x1 : r.y1) - hem; j += 2) {
          const from = down ? (dir > 0 ? r.y0 : r.y1) : dir > 0 ? r.x0 : r.x1;
          let some = false;
          for (let d = 0; d <= hem && !some; d++) {
            const i = from + dir * d,
              id = label[down ? i * W + j : j * W + i];
            some = !!id && id !== r.id;
          }
          sum++;
          if (!some) bare++;
        }
    if (bare > sum * 0.6) drop.add(r.id);
  }
  // a lone line with the whole house on one side of it
  for (const r of list) {
    if (!straight(r)) continue;
    const flat = r.x1 - r.x0 > r.y1 - r.y0;
    let a = 0,
      b = 0;
    for (const q of list) {
      if (!q || q === r || straight(q) || q.n < S * 0.1) continue;
      if (flat ? q.x1 < r.x0 || q.x0 > r.x1 : q.y1 < r.y0 || q.y0 > r.y1) continue;
      if (flat ? q.y0 < r.y0 : q.x0 < r.x0) a += q.n;
      if (flat ? q.y1 > r.y1 : q.x1 > r.x1) b += q.n;
    }
    if (!Math.min(a, b)) drop.add(r.id);
  }
  // a frame around the house, the edge of the sheet, the table: long lines well away from everything else, or whatever reaches the rim of the picture
  const near = Math.round(S * 0.05),
    group = list.map((r, i) => i),
    top = (i) => {
      while (group[i] !== i) i = group[i];
      return i;
    };
  for (const down of [false, true]) {
    const [N, L] = down ? [W, H] : [H, W];
    for (let i = 0; i < N; i += 2) {
      let last = -1e9,
        who = 0;
      for (let j = 0; j < L; j++) {
        const id = label[down ? j * W + i : i * W + j];
        if (!id || drop.has(id)) continue;
        if (who && id !== who && j - last < near) group[top(id)] = top(who);
        last = j;
        who = id;
      }
    }
  }
  const sets = new Map(),
    rims = new Set();
  for (let n = 0; n < rim.length; n++) if (rim[n] && label[n]) rims.add(label[n]);
  for (const r of list) {
    if (!r || drop.has(r.id)) continue;
    const k = top(r.id),
      q = sets.get(k) ?? { n: 0, x0: W, y0: H, x1: 0, y1: 0, ids: [] };
    sets.set(k, {
      n: q.n + r.n,
      rim: q.rim || rims.has(r.id),
      x0: Math.min(q.x0, r.x0),
      y0: Math.min(q.y0, r.y0),
      x1: Math.max(q.x1, r.x1),
      y1: Math.max(q.y1, r.y1),
      ids: [...q.ids, r.id],
    });
  }
  // another floor in thin lines is no frame: it has walls inside
  const filled = (q) => {
    if (q.rim || Math.min(q.x1 - q.x0, q.y1 - q.y0) < S * 0.2) return false;
    const ids = new Set(q.ids);
    let deep = 0;
    for (let y = q.y0 + hem; y < q.y1 - hem; y++)
      for (let x = q.x0 + hem; x < q.x1 - hem; x++) if (ids.has(label[y * W + x])) deep++;
    return deep > q.n * 0.15;
  };
  const every = [...sets.values()].map((q) => ({ ...q, thin: q.rim || q.n < 7 * (q.x1 - q.x0 + q.y1 - q.y0) })),
    house = every.filter((q) => !q.thin).sort((a, b) => b.n - a.n)[0];
  if (house && Math.max(house.x1 - house.x0, house.y1 - house.y0) > S * 0.45)
    for (const q of every) {
      const large = Math.max(q.x1 - q.x0, q.y1 - q.y0) > S * 0.3,
        inside = q.x0 > house.x0 && q.x1 < house.x1 && q.y0 > house.y0 && q.y1 < house.y1,
        speck = q.n < S * 0.3;
      if (q !== house && !inside && ((q.thin && large && !filled(q)) || speck)) q.ids.forEach((id) => drop.add(id));
    }
  for (let n = 0; n < out.length; n++) if (drop.has(label[n])) out[n] = 0;
  return out;
}
/** Finds the open doors, a leaf and the arc it swings through, and takes them off the drawing: they are not walls. */
function doorsOff(dark, faint, W, H, rim) {
  const S = Math.max(W, H) / 1.34,
    walls = drawn(dark, W, H),
    t = thickness(walls, W, H),
    seen = openings(walls, dark, W, H, { ...t, near: S * 0.16, far: S * 0.17, line: true })
      .filter((g) => g.size > S * 0.03 && !g.glass)
      .map((g) => {
        const s = swing(g, faint, W, H);
        if (s.score > 0.85) return { ...g, swing: s, sure: true };
        const l = leaf(g, walls, W, H);
        return { ...g, swing: l && swing(g, faint, W, H, l).score > 0.45 ? l : null };
      })
      .filter((g) => g.swing),
    // the doors of one home are much the same width
    sizes = seen
      .filter((g) => g.sure)
      .map((g) => g.size)
      .sort((a, b) => a - b),
    usual = part(sizes, 0.5),
    found = sizes.length > 1 ? seen.filter((g) => Math.abs(g.size / usual - 1) < (g.sure ? 0.6 : 0.3)) : sizes.length ? seen.filter((g) => g.sure) : [],
    clean = dark.slice(),
    solid = brush(dark, W, H, 6, 6, 0.02),
    // a stroke that goes on past the leaf is a wall the door opens against
    past = (a, b, down, R) => {
      const step = down ? 1 : W,
        at = down ? a : b,
        end = down ? W : H;
      let n = b * W + a,
        p = at,
        q = at;
      while (p > 0 && dark[n - (at - p + 1) * step]) p--;
      while (q < end - 1 && dark[n + (q - at + 1) * step]) q++;
      return q - p > R * 1.3 + 4;
    },
    wipe = (x, y, by, down, R) => {
      for (let j = -by; j <= by; j++)
        for (let i = -by; i <= by; i++) {
          const a = Math.round(x) + i,
            b = Math.round(y) + j;
          if (a < 0 || b < 0 || a >= W || b >= H || !dark[b * W + a] || solid[b * W + a]) continue;
          if (!past(a, b, down, R)) clean[b * W + a] = 0;
        }
    };
  for (const g of found) {
    const { hinge, dir, R } = g.swing,
      j0 = hinge ? g.b + 2 : g.a - 3,
      i0 = dir > 0 ? g.i1 : g.i0,
      put = (i, j, by) => (g.down ? wipe(i, j, by, true, R) : wipe(j, i, by, false, R));
    for (let d = 3; d <= R + 5; d++) put(i0 + dir * d, j0, 3);
    for (let k = 0; k <= 60; k++) {
      const a = (k / 60) * (Math.PI / 2),
        i = i0 + dir * R * Math.sin(a);
      if (Math.abs(i - i0) > 3) put(i, j0 + (hinge ? -1 : 1) * R * Math.cos(a), 2);
    }
  }
  return { clean: alone(wordless(clean, W, H, S), W, H, rim), found };
}
/** How thick the walls are, as a rule. */
function thickness(walls, W, H) {
  const count = new Map();
  for (let y = 0; y < H; y += 3)
    for (let x = 0; x < W; x += 3) {
      const n = y * W + x;
      if (!walls[n]) continue;
      let a = 1,
        b = 1;
      for (let q = x - 1; q >= 0 && walls[y * W + q]; q--) a++;
      for (let q = x + 1; q < W && walls[y * W + q]; q++) a++;
      for (let q = y - 1; q >= 0 && walls[q * W + x]; q--) b++;
      for (let q = y + 1; q < H && walls[q * W + x]; q++) b++;
      const t = Math.min(a, b);
      count.set(t, (count.get(t) ?? 0) + 1);
    }
  const all = [...count].sort((a, b) => a[0] - b[0]),
    sum = all.reduce((s, [, n]) => s + n, 0);
  const at = (q) => {
    let run = 0;
    for (const [t, n] of all) if ((run += n) >= sum * q) return t;
    return 3;
  };
  return { least: at(0.08), mid: at(0.5), most: at(0.9) };
}
/** Openings in the walls: places where a wall stops and goes on in the same line. */
function openings(walls, dark, W, H, { least, most, near, far, line }) {
  const list = [],
    long = Math.round(most * 2.2) + 2;
  for (const down of [false, true]) {
    const [N, L] = down ? [W, H] : [H, W],
      at = down ? (i, j) => j * W + i : (i, j) => i * W + j;
    let live = [];
    for (let i = 0; i < N; i++) {
      const next = [];
      let last = -1;
      for (let j = 0; j < L; j++) {
        if (!walls[at(i, j)]) continue;
        const a = last + 1,
          size = j - a;
        if (last >= 0 && size > 3 && size <= far) {
          // a wall that ends here, and a door leaf or a wall across, are not the same edge
          let u = 0,
            v = 0;
          while (u < long && last - u >= 0 && walls[at(i, last - u)]) u++;
          while (v < long && j + v < L && walls[at(i, j + v)]) v++;
          const kind = (u >= long) * 2 + (v >= long),
            old = live.find((g) => g.kind === kind && Math.abs(g.a - a) < 5 && Math.abs(g.b - j) < 5);
          if (old) {
            old.i1 = i;
            old.a = a;
            old.b = j;
            old.lo = Math.max(old.lo, a);
            old.hi = Math.min(old.hi, j);
            next.push(old);
            live.splice(live.indexOf(old), 1);
          } else next.push({ kind, down, i0: i, i1: i, a, b: j, lo: a, hi: j });
        }
        last = j;
      }
      for (const g of live) list.push(g);
      live = next;
    }
    list.push(...live);
  }
  // on one side at least the wall comes to an end here, and is not only met from the side
  const at = (g, i, j) => {
      const x = g.down ? i : j,
        y = g.down ? j : i;
      return x >= 0 && y >= 0 && x < W && y < H && walls[y * W + x];
    },
    stops = (g, end) => {
      const dir = end ? 1 : -1,
        i = Math.round(g.i),
        j = end ? g.hi : g.lo - 1;
      let deep = 0,
        a = i,
        b = i;
      while (deep < most * 3 + 9 && at(g, i, j + dir * deep)) deep++;
      const q = j + dir * Math.min(2, Math.max(0, deep - 1));
      while (i - a < most * 3 + 9 && at(g, a - 1, q)) a--;
      while (b - i < most * 3 + 9 && at(g, b + 1, q)) b++;
      return deep > 0 && b - a + 1 <= Math.max(deep * 1.15, (g.i1 - g.i0 + 1) * 1.6);
    };
  return list.filter((g) => {
    const t = g.i1 - g.i0 + 1,
      size = g.hi - g.lo;
    g.i = (g.i0 + g.i1) / 2;
    g.at = (g.lo + g.hi) / 2;
    if (t > most * 1.7 + 3 || t < Math.max(2, least * 0.34)) return false;
    // thin lines all the way across: a window
    let best = 0;
    for (
      let i = line ? Math.max(0, g.i0 - 2) : Math.min(g.i, g.i0 + 1);
      i <= (line ? Math.min((g.down ? W : H) - 1, g.i1 + 2) : Math.max(g.i, g.i1 - 1));
      i++
    ) {
      let n = 0;
      for (let j = g.lo; j < g.hi; j++) {
        const q = (k) => dark[g.down ? j * W + k : k * W + j];
        if (q(i) || (i && q(i - 1)) || q(i + 1)) n++;
      }
      best = Math.max(best, n / size);
    }
    g.glass = best > 0.86;
    g.size = size;
    g.stops = g.glass || stops(g, 0) || stops(g, 1);
    return size <= near || g.glass;
  });
}
/** Does a door leaf swing here? Looks for the quarter of a circle that plans draw for it. */
function swing(g, dark, W, H, only) {
  let best = null;
  for (const hinge of only ? [only.hinge] : [0, 1])
    for (const dir of only ? [only.dir] : [-1, 1])
      for (const from of [g.i0, g.i1, g.i])
        for (const [R, o] of [
          [g.size, 0],
          [g.size + 3, 0],
          [g.size - 3, 0],
          [g.size + 3, 3],
          [g.size + 6, 3],
          [g.size, 3],
        ]) {
          let n = 0,
            all = 0;
          for (let k = 1; k < 24; k++) {
            const t = (k / 24) * (Math.PI / 2),
              j = hinge ? g.b + o - R * Math.cos(t) : g.a - o + R * Math.cos(t),
              i = from + dir * R * Math.sin(t),
              x = Math.round(g.down ? i : j),
              y = Math.round(g.down ? j : i);
            all++;
            if (x < 2 || y < 2 || x >= W - 2 || y >= H - 2) continue;
            const q = y * W + x;
            if (dark[q] || dark[q - 1] || dark[q + 1] || dark[q - W] || dark[q + W]) n++;
          }
          if (!best || n / all > best.score) best = { score: n / all, hinge, dir, R };
        }
  return best;
}

/** A stroke that starts at the edge of an opening, is as long as the opening is wide, and ends in the middle of nowhere: an open door, seen from above. */
function leaf(g, walls, W, H) {
  const at = (i, j) => {
    const x = g.down ? i : j,
      y = g.down ? j : i;
    return x >= 0 && y >= 0 && x < W && y < H && walls[y * W + x];
  };
  for (const hinge of [0, 1])
    for (const dir of [-1, 1]) {
      const j0 = hinge ? g.b + 2 : g.a - 3,
        i0 = dir > 0 ? g.i1 + 1 : g.i0 - 1;
      let R = 0;
      for (let miss = 0, d = 0; miss < 4 && d < g.size * 1.6; d++) {
        let on = false;
        for (let q = -4; q <= 4 && !on; q++) on = !!at(i0 + dir * d, j0 + q);
        if (on) {
          R = d + 1;
          miss = 0;
        } else miss++;
      }
      if (R > g.size * 0.74 && R < g.size * 1.3) return { score: 1, hinge, dir, R };
    }
  return null;
}

// ——— rooms
/** Numbers every stretch of free space. */
function regions(free, W, H) {
  // stretches of each row first, then those that touch from one row to the next become one
  const from = [],
    to = [],
    row = [],
    up = [];
  const top = (i) => {
    while (up[i] !== i) i = up[i] = up[up[i]];
    return i;
  };
  let last = 0;
  for (let y = 0; y < H; y++) {
    const first = from.length;
    for (let x = 0; x < W; x++) {
      if (!free[y * W + x]) continue;
      const x0 = x;
      while (x < W && free[y * W + x]) x++;
      const i = from.length;
      from.push(x0);
      to.push(x - 1);
      row.push(y);
      up.push(i);
      while (last < first && to[last] < x0) last++;
      for (let q = last; q < first && from[q] < x; q++) {
        const p = top(q),
          r = top(i);
        // the one that was met first keeps its place in the list
        if (p < r) up[r] = p;
        else up[p] = r;
      }
    }
    last = first;
  }
  const label = new Int32Array(W * H),
    list = [null],
    ids = new Map();
  for (let i = 0; i < from.length; i++) {
    const k = top(i);
    let id = ids.get(k);
    if (!id) {
      ids.set(k, (id = list.length));
      list.push({ id, area: 0, x0: W, y0: H, x1: 0, y1: 0, rim: false });
    }
    const r = list[id],
      y = row[i];
    label.fill(id, y * W + from[i], y * W + to[i] + 1);
    r.area += to[i] - from[i] + 1;
    r.x0 = Math.min(r.x0, from[i]);
    r.x1 = Math.max(r.x1, to[i]);
    r.y0 = Math.min(r.y0, y);
    r.y1 = Math.max(r.y1, y);
    if (!from[i] || !y || to[i] === W - 1 || y === H - 1) r.rim = true;
  }
  return { label, list };
}
/** Lets every region spread over the walls until they meet in the middle of them. */
function meet(label, W, H, keep) {
  const out = new Int32Array(W * H).fill(-1),
    queue = new Int32Array(W * H);
  for (let n = 0; n < W * H; n++) if (label[n]) out[n] = keep[label[n]];
  let b = 0;
  for (let n = 0; n < W * H; n++) {
    if (out[n] < 0) continue;
    const x = n % W;
    if (
      (x && out[n - 1] < 0) ||
      (x < W - 1 && out[n + 1] < 0) ||
      (n >= W && out[n - W] < 0) ||
      (n + W < W * H && out[n + W] < 0)
    )
      queue[b++] = n;
  }
  for (let a = 0; a < b; a++) {
    const n = queue[a],
      x = n % W,
      v = out[n];
    if (x && out[n - 1] < 0) out[(queue[b++] = n - 1)] = v;
    if (x < W - 1 && out[n + 1] < 0) out[(queue[b++] = n + 1)] = v;
    if (n >= W && out[n - W] < 0) out[(queue[b++] = n - W)] = v;
    if (n + W < W * H && out[n + W] < 0) out[(queue[b++] = n + W)] = v;
  }
  return out;
}
/** Which regions are outdoors: whatever reaches the edge of the picture, and a page or a frame around everything else. */
function outdoors(list, W, H) {
  const inn = list.filter((r) => r && !r.rim);
  for (const r of inn) {
    const held = inn.filter(
      (q) => q !== r && q.x0 >= r.x0 && q.x1 <= r.x1 && q.y0 >= r.y0 && q.y1 <= r.y1 && q.area > 200,
    );
    const box = (r.x1 - r.x0) * (r.y1 - r.y0);
    if (held.length >= 3 && box > W * H * 0.2 && r.area < box * 0.93) r.rim = true;
  }
}

/** One guess about the walls, carried through to a list of rooms. */
function rooms(guess, dark, swings, W, H, reach) {
  const { walls } = guess;
  const S = Math.max(W, H) / 1.34,
    { least, mid, most } = (guess.size ??= thickness(walls, W, H)),
    limits = { least, most: guess.line ? mid : Math.max(mid, most * 0.8), near: S * 0.21, far: S * 0.42, line: guess.line };
  guess.holes ??= openings(walls, dark, W, H, limits);
  let holes = guess.holes.filter((g) => g.size <= S * reach || g.glass).map((g) => ({ ...g }));
  // a wider reach that finds nothing new
  if (holes.length === guess.last) return null;
  guess.last = holes.length;
  for (const g of holes)
    g.swing = swings.find(
      (q) => q.down === g.down && Math.abs(q.i - g.i) < most / 2 + 8 && Math.abs(q.at - g.at) < g.size * 0.3,
    )?.swing;
  // the width of a door is the measure of everything else
  const doors = holes.filter((g) => g.swing),
    sizes = (doors.length > 1 ? doors : holes.filter((g) => !g.glass && g.size > S * 0.035))
      .map((g) => g.size)
      .sort((a, b) => a - b),
    D = Math.max(S * 0.04, Math.min(S * 0.13, part(sizes, 0.5) ?? S * 0.075));
  holes = holes.filter((g) => g.swing || g.stops);
  // too narrow to walk through and too wide for a slip of the pen: the space beside an open door
  if (doors.length > 1)
    holes = holes.filter((g) => g.swing || g.glass || g.size > D * 0.74 || g.size < D * 0.2);
  const free = (guess.free ??= walls.map((v) => (v ? 0 : 1))).slice();
  const shut = (g, v) => {
    for (let i = g.i0; i <= g.i1; i++)
      for (let j = Math.min(g.a, g.lo) - 1; j <= Math.max(g.b, g.hi); j++) {
        const n = g.down ? j * W + i : i * W + j;
        if (n >= 0 && n < W * H && !walls[n]) free[n] = v;
      }
  };
  for (const g of holes) shut(g, 0);
  // an opening is narrower than the room on at least one side of it; a cut straight across a hall is not
  const width = (g, dir) => {
      let most0 = 0;
      for (const d of [0.12, 0.25, 0.4, 0.55]) {
        const i = Math.round(dir > 0 ? g.i1 + 2 + g.size * d : g.i0 - 2 - g.size * d);
        if (i < 0 || i >= (g.down ? W : H)) return 1e9;
        const at = (j) => (g.down ? j * W + i : i * W + j),
          end = g.down ? H : W;
        let j = Math.round(g.at),
          a = j,
          b = j;
        if (!free[at(j)]) continue;
        while (a > 0 && free[at(a - 1)]) a--;
        while (b < end - 1 && free[at(b + 1)]) b++;
        most0 = Math.max(most0, b - a + 1);
      }
      return most0;
    },
    across = holes.filter(
      (g) => !g.glass && Math.max(width(g, -1), width(g, 1)) < g.size * 1.12 + 4,
    );
  let { label, list } = regions(free, W, H);
  outdoors(list, W, H);
  const beside = (g, dir) => {
      for (let d = 1; d < most * 2 + 6; d++) {
        const i = Math.round(dir > 0 ? g.i1 + d : g.i0 - d),
          n = g.down ? Math.round(g.at) * W + i : i * W + Math.round(g.at);
        if (i < 0 || i >= (g.down ? W : H)) return 0;
        if (label[n]) return list[label[n]].rim ? 0 : label[n];
      }
      return 0;
    },
    cuts = across.filter((g) => beside(g, -1) && beside(g, 1));
  if (cuts.length) {
    for (const g of cuts) shut(g, 1);
    holes = holes.filter((g) => !cuts.includes(g));
    ({ label, list } = regions(free, W, H));
    outdoors(list, W, H);
  }
  const inn = list.filter((r) => r && !r.rim),
    // a room is at least as wide as a door
    roomy = (r) => {
      if (r.area < D * D * 0.9) return false;
      const w = Math.max(2, Math.round(D * 0.72));
      let best = 0;
      for (let y = r.y0; y <= r.y1 && best < w; y += 3) {
        let run = 0;
        for (let x = r.x0; x <= r.x1 + 1; x++) {
          if (x <= r.x1 && label[y * W + x] === r.id) run++;
          else {
            best = Math.max(best, run);
            run = 0;
          }
        }
      }
      if (best < w) return false;
      best = 0;
      for (let x = r.x0; x <= r.x1 && best < w; x += 3) {
        let run = 0;
        for (let y = r.y0; y <= r.y1 + 1; y++) {
          if (y <= r.y1 && label[y * W + x] === r.id) run++;
          else {
            best = Math.max(best, run);
            run = 0;
          }
        }
      }
      return best >= w;
    };
  const real = new Set(inn.filter(roomy).map((r) => r.id));
  if (real.size < 2) return null;
  // what lies on the two sides of an opening
  const side = (g, dir) => {
    for (let d = 1; d < most * 2.5 + 8; d++) {
      const i = Math.round(dir > 0 ? g.i1 + d : g.i0 - d),
        j = Math.round(g.at),
        n = g.down ? j * W + i : i * W + j;
      if (i < 0 || i >= (g.down ? W : H)) return 0;
      if (label[n] && (real.has(label[n]) || list[label[n]].rim)) return list[label[n]].rim ? 0 : label[n];
    }
    return -1;
  };
  let ways = holes
    .map((g) => ({ ...g, a0: side(g, -1), b0: side(g, 1) }))
    .filter((g) => g.a0 !== g.b0 && g.a0 >= 0 && g.b0 >= 0);
  // a bed or a bath is a closed shape too: it has no door, and most of its edge is in one room
  const into = new Map([...real].map((id) => [id, id])),
    has = (id) => ways.some((g) => !g.glass && (g.a0 === id || g.b0 === id));
  const share = new Map(),
    field = meet(
      label,
      W,
      H,
      Int32Array.from(list, (r, id) => (!r ? -1 : r.rim ? 0 : real.has(id) ? id : -1)),
    ),
    border = (p, q, n) => {
      if (!share.has(p)) share.set(p, new Map());
      share.get(p).set(q, (share.get(p).get(q) ?? 0) + n);
    },
    /** Rooms that turned out to be one get one number. */
    unite = () => {
      const now = Int32Array.from(list, (r, id) => into.get(id) ?? id);
      for (let n = 0; n < field.length; n++) if (field[n] > 0) field[n] = now[field[n]];
    };
  for (const step of [1, W]) {
    let p = 0,
      q = 0,
      run = 0;
    for (let n = 0; n < W * (H - 1); n++) {
      const a = field[n],
        b = field[n + step];
      if (a === b || n % W === W - 1) continue;
      if (a !== p || b !== q) {
        if (run) (border(p, q, run), border(q, p, run));
        p = a;
        q = b;
        run = 0;
      }
      run++;
    }
    if (run) (border(p, q, run), border(q, p, run));
  }
  const open = [...real].filter(has).length;
  if (open >= real.size * 0.5)
    for (const id of [...real].sort((a, b) => list[a].area - list[b].area)) {
      if (has(id) || list[id].area > D * D * 7) continue;
      const all = [...(share.get(id) ?? [])],
        sum = all.reduce((s, [, n]) => s + n, 0),
        [to, n] = all.filter(([q]) => q > 0).sort((a, b) => b[1] - a[1])[0] ?? [0, 0];
      if (n > sum * 0.44) into.set(id, to);
    }
  const root = (id) => {
    let q = id;
    for (let k = 0; into.get(q) !== q && k < 20; k++) q = into.get(q);
    return q;
  };
  for (const id of real) into.set(id, root(id));
  unite();
  ways = ways
    .map((g) => ({ ...g, a0: g.a0 && into.get(g.a0), b0: g.b0 && into.get(g.b0) }))
    .filter((g) => g.a0 !== g.b0);
  // two rooms with next to no wall between them are one
  const joint = new Map(),
    tol = Math.round(most / 2 + 3);
  for (const down of [false, true])
    for (let y = 0; y < H - 1; y++)
      for (let x = 0; x < W - 1; x++) {
        const n = y * W + x,
          a = field[n];
        if (a <= 0) continue;
        const b = field[down ? n + 1 : n + W];
        if (b <= 0 || a === b) continue;
        const k = Math.min(a, b) * 1e5 + Math.max(a, b),
          q = joint.get(k) ?? { all: 0, wall: 0 };
        joint.set(k, q);
        q.all++;
        for (let d = -tol; d <= tol; d++) {
          const m = down ? n + d : n + d * W;
          if (walls[m]) {
            q.wall++;
            break;
          }
        }
      }
  for (const [k, q] of joint) {
    const a = Math.floor(k / 1e5),
      b = k % 1e5;
    if (q.wall > q.all * 0.36 || ways.some((g) => g.swing && ((g.a0 === a && g.b0 === b) || (g.a0 === b && g.b0 === a)))) continue;
    const to = into.get(a),
      was = into.get(b);
    if (to !== was) for (const [p, r] of into) if (r === was) into.set(p, to);
  }
  unite();
  ways = ways
    .map((g) => ({ ...g, a0: g.a0 && into.get(g.a0), b0: g.b0 && into.get(g.b0) }))
    .filter((g) => g.a0 !== g.b0);
  // a strip outside the walls, between the house and the line that measures it
  for (const id of new Set(into.values())) {
    const r = list[id];
    if (
      Math.min(r.x1 - r.x0, r.y1 - r.y0) < D * 1.5 &&
      !ways.some((g) => !g.glass && ((g.a0 === id && g.b0) || (g.b0 === id && g.a0) || (g.swing && (g.a0 === id || g.b0 === id)))) &&
      ways.some((g) => !g.glass && (g.a0 === id || g.b0 === id))
    ) {
      for (let n = 0; n < field.length; n++) if (field[n] === id) field[n] = 0;
      for (const [k, v] of into) if (v === id) into.delete(k);
    }
  }
  const ids = [...new Set(into.values())];
  if (ids.length < 2) return null;
  return { field, ids, ways, D, W, H, S, how: guess.how, most, walls, free };
}

// ——— boxes
/** Rooms as rectangles on common lines. */
function boxes({ field, ids, ways, D, W, H }) {
  // where walls stand, and how much of a wall there is
  const lines = (down) => {
    const by = new Map();
    for (let y = 0; y < H - 1; y++)
      for (let x = 0; x < W - 1; x++) {
        const n = y * W + x,
          a = field[n],
          b = field[down ? n + 1 : n + W];
        if (a === b) continue;
        const key = a < b ? a * 1e5 + b : b * 1e5 + a,
          at = (down ? x : y) + 1;
        if (!by.has(key)) by.set(key, new Map());
        by.get(key).set(at, (by.get(key).get(at) ?? 0) + 1);
      }
    const segs = [];
    for (const m of by.values()) {
      const l = [...m].sort((a, b) => a[0] - b[0]);
      let run = null;
      const done = () => {
        if (run && run.n > D * 0.42) segs.push({ at: run.sum / run.n, n: run.n });
      };
      for (const [at, n] of l) {
        if (run && at - run.last < 5) {
          run.sum += at * n;
          run.n += n;
          run.last = at;
        } else {
          done();
          run = { sum: at * n, n, last: at };
        }
      }
      done();
    }
    segs.sort((a, b) => a.at - b.at);
    for (;;) {
      let k = -1,
        gap = D * 0.56;
      for (let i = 1; i < segs.length; i++)
        if (segs[i].at - segs[i - 1].at < gap) {
          gap = segs[i].at - segs[i - 1].at;
          k = i;
        }
      if (k < 0) break;
      const [a, b] = [segs[k - 1], segs[k]];
      segs.splice(k - 1, 2, { at: (a.at * a.n + b.at * b.n) / (a.n + b.n), n: a.n + b.n });
    }
    return segs.map((s) => s.at);
  };
  const X = lines(true),
    Y = lines(false);
  if (X.length < 2 || Y.length < 2 || X.length > 40 || Y.length > 40) return null;
  // whose is each cell between those lines
  const nx = X.length - 1,
    ny = Y.length - 1,
    cell = new Int32Array(nx * ny);
  let clean = 0,
    all = 0;
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const votes = new Map();
      let sum = 0;
      for (let v = 0; v < 12; v++)
        for (let u = 0; u < 12; u++) {
          const x = Math.floor(X[i] + ((X[i + 1] - X[i]) * (u + 0.5)) / 12),
            y = Math.floor(Y[j] + ((Y[j + 1] - Y[j]) * (v + 0.5)) / 12),
            id = field[y * W + x];
          votes.set(id, (votes.get(id) ?? 0) + 1);
          sum++;
        }
      const [id, n] = [...votes].sort((a, b) => b[1] - a[1])[0],
        area = (X[i + 1] - X[i]) * (Y[j + 1] - Y[j]);
      cell[j * nx + i] = id;
      if (id > 0) {
        clean += (n / sum) * area;
        all += area;
      }
    }
  const list = [];
  for (const id of ids) {
    const left = new Set();
    for (let n = 0; n < cell.length; n++) if (cell[n] === id) left.add(n);
    let first = 0;
    while (left.size) {
      let best = null;
      for (const n of left) {
        const i = n % nx,
          j = (n - i) / nx;
        let wide = nx - i;
        for (let b = j; b < ny && left.has(b * nx + i); b++) {
          let w = 0;
          while (w < wide && left.has(b * nx + i + w)) w++;
          wide = w;
          const box = { i, j, i1: i + wide, j1: b + 1 },
            w0 = X[box.i1] - X[i],
            h0 = Y[box.j1] - Y[j],
            size = w0 * h0 * (Math.min(w0, h0) < D * 0.75 ? 0.05 : 1);
          if (!best || size > best.size) best = { ...box, size, w: w0, h: h0 };
        }
      }
      for (let b = best.j; b < best.j1; b++) for (let a = best.i; a < best.i1; a++) left.delete(b * nx + a);
      // what is left over of a room is a part of it only when somebody could stand there
      if (first && (Math.min(best.w, best.h) < D * 0.95 || best.w * best.h < Math.max(D * D * 1.6, first * 0.12)))
        continue;
      first ||= best.w * best.h;
      list.push({ of: id, i: best.i, j: best.j, i1: best.i1, j1: best.j1 });
    }
  }
  return { X, Y, list, clean: clean / (all || 1), ways, D };
}

/** How well the rooms agree with the drawing: `held` is how much of their edges has a wall under it, `told` how much of the long strokes in the drawing they account for. */
function agree(found, plan, strokes, walls) {
  const { W, H, ways, most } = found,
    { X, Y, list } = plan,
    tol = Math.round(most / 2 + 4),
    near = new Uint8Array(W * H);
  let on = 0,
    all = 0;
  const run = (down, at, lo, hi) => {
    for (let j = Math.round(lo); j < Math.round(hi); j++) {
      let ok = false;
      for (let i = Math.max(0, Math.round(at) - tol); i <= Math.min((down ? W : H) - 1, Math.round(at) + tol); i++) {
        const n = down ? j * W + i : i * W + j;
        near[n] = 1;
        if (walls[n]) ok = true;
      }
      ok ||= ways.some((g) => g.down === down && Math.abs(g.i - at) < tol + 4 && j >= g.lo - 2 && j <= g.hi + 2);
      all++;
      if (ok) on++;
    }
  };
  for (const b of list) {
    run(true, X[b.i], Y[b.j], Y[b.j1]);
    run(true, X[b.i1], Y[b.j], Y[b.j1]);
    run(false, Y[b.j], X[b.i], X[b.i1]);
    run(false, Y[b.j1], X[b.i], X[b.i1]);
  }
  const x0 = Math.min(...list.map((b) => X[b.i])),
    x1 = Math.max(...list.map((b) => X[b.i1])),
    y0 = Math.min(...list.map((b) => Y[b.j])),
    y1 = Math.max(...list.map((b) => Y[b.j1]));
  let in0 = 0,
    sum = 0;
  for (let y = Math.max(0, Math.round(y0)); y < Math.min(H, y1); y++)
    for (let x = Math.max(0, Math.round(x0)); x < Math.min(W, x1); x++) {
      const n = y * W + x;
      if (!strokes[n]) continue;
      sum++;
      if (near[n]) in0++;
    }
  return { held: on / (all || 1), told: in0 / (sum || 1) };
}
/** How much a result looks like a home. */
function likely(found, plan, strokes) {
  if (!plan || !found) return 0;
  const { ids, ways, W, H } = found,
    n = new Set(plan.list.map((b) => b.of)).size,
    { X, Y, list } = plan;
  if (n < 2) return 0;
  const box =
      (Math.max(...list.map((b) => X[b.i1])) - Math.min(...list.map((b) => X[b.i]))) *
      (Math.max(...list.map((b) => Y[b.j1])) - Math.min(...list.map((b) => Y[b.j]))),
    full = list.reduce((s, b) => s + (X[b.i1] - X[b.i]) * (Y[b.j1] - Y[b.j]), 0),
    door = ids.filter((id) => ways.some((g) => !g.glass && (g.a0 === id || g.b0 === id))).length / ids.length,
    extra = list.length - n;
  const { held, told } = agree(found, plan, strokes, found.walls);
  return (
    held ** 2 *
    told ** 2 *
    (0.35 + 0.65 * (full / box)) *
    (0.25 + 0.75 * plan.clean ** 3) *
    (0.35 + 0.65 * door) *
    Math.min(1, 0.55 + 0.075 * n) *
    Math.min(1, 24 / (n + 6)) *
    0.95 ** extra *
    Math.min(1, 0.5 + (2 * box) / (W * H))
  );
}

/** The room around a point: a rectangle that grows until there is a wall on every side of it. */
function around(free, W, H, D, x, y) {
  const S = Math.max(W, H) / 1.34,
    clear = (i, j) => i >= 0 && j >= 0 && i < W && j < H && free[j * W + i],
    // how much of a side is wall
    wall = (down, at, lo, hi) => {
      let n = 0;
      for (let j = lo; j <= hi; j++) if (!clear(down ? at : j, down ? j : at)) n++;
      return n / (hi - lo + 1);
    };
  if (!clear(x, y)) return null;
  const box = [x, y, x, y];
  for (let moved = true; moved; ) {
    moved = false;
    for (const side of [0, 1, 2, 3]) {
      const down = side % 2 === 0,
        dir = side < 2 ? -1 : 1,
        at = box[side] + dir,
        lo = box[down ? 1 : 0],
        hi = box[down ? 3 : 2];
      if (at < 1 || at >= (down ? W : H) - 1 || box[2] - box[0] > S || box[3] - box[1] > S) return null;
      if (wall(down, at, lo, hi) >= 0.5) continue;
      box[side] = at;
      moved = true;
    }
  }
  // from the faces of the walls to the middle of them
  const held = [0, 1, 2, 3].map((side) => {
    const down = side % 2 === 0,
      dir = side < 2 ? -1 : 1,
      lo = box[down ? 1 : 0],
      hi = box[down ? 3 : 2];
    let t = 0;
    while (t < D * 0.5 && wall(down, box[side] + dir * (t + 1), lo, hi) >= 0.5) t++;
    return { at: box[side] + (dir * (t + 1)) / 2, wall: wall(down, box[side] + dir, lo, hi) };
  });
  return { box: held.map((h) => h.at), held: held.reduce((s, h) => s + h.wall, 0) / 4 };
}
/** Where something is written: the middle of every word. */
function words(pale, W, H) {
  const S = Math.max(W, H) / 1.34,
    { list } = shapes(pale, W, H),
    small = list.filter((r) => r && r.n > 8 && Math.max(r.x1 - r.x0, r.y1 - r.y0) < S * 0.05),
    out = [];
  for (const r of small.sort((a, b) => a.x0 - b.x0)) {
    const q = out.find(
      (o) => r.x0 - o.x1 < S * 0.03 && r.x0 > o.x0 - 2 && Math.abs((r.y0 + r.y1 - o.y0 - o.y1) / 2) < S * 0.02,
    );
    if (q) {
      q.x1 = Math.max(q.x1, r.x1);
      q.y0 = Math.min(q.y0, r.y0);
      q.y1 = Math.max(q.y1, r.y1);
      q.n++;
    } else out.push({ ...r, n: 1 });
  }
  return out.filter((o) => o.n > 1).map((o) => [Math.round((o.x0 + o.x1) / 2), Math.round((o.y0 + o.y1) / 2)]);
}
const lap = (a, b) =>
  Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
const area = (b) => (b[2] - b[0]) * (b[3] - b[1]);

/** Where on a page the plan is, as shares of its width and height: [left, top, right, bottom]. The writing around it, tables, photos of the house and the frame of the sheet stay outside. `images` are the pictures on the page, in shares too. Returns null when nothing on the page looks like a drawing. */
export function drawing(picture, images = []) {
  const shade = shades(picture),
    { W, H } = shade,
    L = Math.max(W, H),
    // a dark drawing on a white page is dark, and not the page light
    white = part(shade.px.filter((_, n) => n % 7 === 0).sort(), 0.5) > 0.6,
    { label, list } = shapes(ink(shade, white).px.map((v) => (v > 0.34 ? 1 : 0)), W, H),
    boxes = images.map(([l, t, r, b]) => ({
      x0: Math.max(0, Math.round(l * W)),
      y0: Math.max(0, Math.round(t * H)),
      x1: Math.min(W, Math.round(r * W)) - 1,
      y1: Math.min(H, Math.round(b * H)) - 1,
    })),
    inside = (q, o, by = L * 0.01) => q.x0 > o.x0 - by && q.y0 > o.y0 - by && q.x1 < o.x1 + by && q.y1 < o.y1 + by,
    /** How much of a place has the tone of the paper it is on. A plan is mostly blank; a photo of the house is not. */
    blank = (o) => {
      const S = 20;
      let sum = 0,
        n = 0;
      for (let y0 = o.y0; y0 + S <= o.y1 + 1; y0 += S)
        for (let x0 = o.x0; x0 + S <= o.x1 + 1; x0 += S) {
          const tones = new Uint16Array(54);
          for (let y = y0; y < y0 + S; y++)
            for (let x = x0; x < x0 + S; x++) tones[1 + Math.min(51, Math.floor(shade.px[y * W + x] * 51))]++;
          let most = 0;
          for (let i = 1; i < 53; i++) most = Math.max(most, tones[i - 1] + tones[i] + tones[i + 1]);
          sum += most / (S * S);
          n++;
        }
      return n ? sum / n : 1;
    },
    /** Those that look like photos, as long as there is something calmer on the page. */
    photos = (list, others = []) => {
      const tones = list.map(blank),
        best = Math.max(0, ...tones, ...others.map(blank));
      return list.filter((_, i) => tones[i] < 0.81 && tones[i] < best - 0.07);
    },
    wide = (q) => q.x1 - q.x0 + 1,
    high = (q) => q.y1 - q.y0 + 1,
    size = (q) => wide(q) * high(q),
    /** How much of each side of a shape has a line along it. */
    sides = (q) => {
      const deep = L * 0.02,
        run = (down, lo, hi, from, by) => {
          let n = 0;
          for (let j = lo; j <= hi; j++)
            for (let d = 0; d < deep; d++)
              if (label[down ? j * W + from + d * by : (from + d * by) * W + j] === q.id) {
                n++;
                break;
              }
          return n / (hi - lo + 1);
        };
      return Math.min(
        run(true, q.y0, q.y1, q.x0, 1),
        run(true, q.y0, q.y1, q.x1, -1),
        run(false, q.x0, q.x1, q.y0, 1),
        run(false, q.x0, q.x1, q.y1, -1),
      );
    },
    /** Rows and columns with something written in them: narrow closed cells, one after another. */
    table = (q) => {
      const w = wide(q),
        h = high(q),
        hole = new Uint8Array(w * h);
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) hole[y * w + x] = label[(y + q.y0) * W + x + q.x0] === q.id ? 0 : 1;
      let narrow = 0,
        closed = 0;
      for (const c of shapes(hole, w, h).list) {
        if (!c || c.x0 === 0 || c.y0 === 0 || c.x1 === w - 1 || c.y1 === h - 1) continue;
        closed += size(c);
        if (Math.min(wide(c), high(c)) < L * 0.036 && c.n > size(c) * 0.6) narrow += size(c);
      }
      return narrow > size(q) * 0.45 && narrow > closed * 0.6;
    };
  let left = list.filter((q) => q && Math.max(wide(q), high(q)) > L * 0.035);
  // the frame of the sheet, with whatever hangs on it
  for (;;) {
    const f = left.find((q) => wide(q) > W * 0.8 && high(q) > H * 0.8 && sides(q) > 0.97),
      rest = left.filter((q) => q !== f);
    if (!f || !rest.some((q) => size(q) > W * H * 0.04)) break;
    left = rest;
  }
  left = left.filter((q) => Math.min(wide(q), high(q)) > 3 && !(size(q) > W * H * 0.01 && table(q)));
  // writing that ran together into a line
  left = left.filter((q) => Math.min(wide(q), high(q)) > L * 0.024 || q.n > size(q) * 0.85);
  const free = left.filter((q) => size(q) > W * H * 0.02 && !boxes.some((o) => inside(q, o))),
    pale = photos(boxes.filter((o) => size(o) > W * H * 0.01 && size(o) < W * H * 0.8), free);
  left = left.filter((q) => !pale.some((o) => inside(q, o)));
  // what lies close together is one drawing
  const near = L * 0.03,
    all = [];
  for (const q of left.sort((a, b) => size(b) - size(a))) {
    let at = { x0: q.x0, y0: q.y0, x1: q.x1, y1: q.y1 };
    for (let i = all.length - 1; i >= 0; i--) {
      const o = all[i];
      if (o.x0 - at.x1 > near || at.x0 - o.x1 > near || o.y0 - at.y1 > near || at.y0 - o.y1 > near) continue;
      at = { x0: Math.min(at.x0, o.x0), y0: Math.min(at.y0, o.y0), x1: Math.max(at.x1, o.x1), y1: Math.max(at.y1, o.y1) };
      all.splice(i, 1);
    }
    all.push(at);
  }
  const some = all.filter((q) => size(q) > W * H * 0.01),
    odd = photos(some),
    large = Math.max(0, ...some.filter((q) => !odd.includes(q)).map(size)),
    keep = some.filter((q) => !odd.includes(q) && size(q) > large * 0.3);
  if (!keep.length) return null;
  const more = L * 0.03,
    at = {
      x0: Math.min(...keep.map((q) => q.x0)),
      y0: Math.min(...keep.map((q) => q.y0)),
      x1: Math.max(...keep.map((q) => q.x1)),
      y1: Math.max(...keep.map((q) => q.y1)),
    },
    // a picture on the page has its own light and its own edge
    on = boxes.find((o) => inside(at, o)) ?? { x0: 0, y0: 0, x1: W, y1: H };
  return [
    Math.max(on.x0, at.x0 - more) / W,
    Math.max(on.y0, at.y0 - more) / H,
    Math.min(on.x1, at.x1 + more) / W,
    Math.min(on.y1, at.y1 + more) / H,
  ];
}
/** The plan on a picture. `rooms` are boxes [left, top, right, bottom] in points of the straightened picture, where pieces of one room have the same `of`; `ways` are the openings between them, with 0 for outdoors; `door` is how wide a door is. `chalk` is the drawing itself, cut out as large as `frame`.
 * Where nothing can be made out, there are no rooms, and the drawing comes as it is. All of it is plain data, so that it can come from a worker: `helpers` gives it hands. `tell` hears how far the work is, from 0 to 1. A picture may bring a `small` one of the same thing: a page made of lines is drawn twice, because hairlines fade when they are made smaller afterwards. Several floors on one sheet are read one by one; `whole` says that this is one of them. */
export function read(picture, tell, whole) {
  const shade = shades(picture.small ?? picture),
    black = ink(shade),
    up = straight(black) ?? {
      W: shade.W,
      H: shade.H,
      px: black.px.slice(),
      map: { m: [shade.W, 0, 0, 0, shade.H, 0, 0, 0, 1], w: shade.W, h: shade.H, pad: 0 },
    };
  const { W, H } = up,
    all0 = up.px.slice();
  offDesk(up);
  const off = up.px.map((v, n) => (all0[n] > 0.05 && !v ? 1 : 0)),
    map = { ...up.map, k: (shade.k * picture.width) / (picture.small ?? picture).width };
  tell?.(0.15);
  const over = (v0) => Uint8Array.from(up.px, (v) => (v > v0 ? 1 : 0)),
    dark = over(0.36),
    pale = over(0.2),
    all = wordless(dark, W, H, Math.max(W, H) / 1.34),
    { clean: solid, found: swings } = doorsOff(all, grow(over(0.15), W, H, 1), W, H, grow(off, W, H, 4)),
    reachy = Math.round((Math.max(W, H) / 1.34) * 0.085),
    strokes = either(brush(solid, W, H, reachy, 1), brush(solid, W, H, 1, reachy)),
    frame = extent(solid, W, H);
  const pieces = whole ? [] : apart(solid, W, H);
  if (pieces.length > 1)
    return gather(
      pieces.map((box, i) => {
        const p = piece(picture, map, box);
        return { ...p, data: read(p.picture, tell && ((v) => tell(0.15 + (0.8 * (i + v)) / pieces.length)), true) };
      }),
      { width: W, height: H, map, frame, chalk: chalk(picture, black, off, W, H, map, frame) },
    );
  let best = null;
  guesses(solid, W, H).forEach((g, i, list) => {
    for (const reach of [0.105, 0.16, 0.21]) {
      const found = rooms(g, pale, swings, W, H, reach),
        plan = found && boxes(found),
        score = likely(found, plan, strokes);
      if (score > (best?.score ?? 0)) best = { found, plan, score };
    }
    tell?.(0.2 + (0.75 * (i + 1)) / list.length);
  });
  const { found, plan } = best ?? {},
    lines = drawn(solid, W, H),
    free = found?.free ?? lines.map((v) => (v ? 0 : 1)),
    data = {
      score: best?.score ?? 0,
      how: found?.how,
      width: W,
      height: H,
      door: found?.D ?? (Math.max(W, H) / 1.34) * 0.07,
      map,
      free,
      // thin lines count as walls only where the thick ones let everything through
      tight: free.map((v, n) => (v && !lines[n] ? 1 : 0)),
      rooms: plan
        ? plan.list.map((b) => ({ of: b.of, box: [plan.X[b.i], plan.Y[b.j], plan.X[b.i1], plan.Y[b.j1]] }))
        : [],
      ways: (found?.ways ?? []).map((g) => ({
        a: g.a0,
        b: g.b0,
        x: g.down ? g.i : g.at,
        y: g.down ? g.at : g.i,
        vert: g.down,
        size: g.size,
        leaf: !!g.swing,
        glass: g.glass,
      })),
      frame,
      chalk: chalk(picture, black, off, W, H, map, frame),
    },
    { near } = helpers(data);
  // where a room has a name but no walls were made out around it
  let next = 1e6;
  for (const [x, y] of words(pale, W, H)) {
    if (data.rooms.some(({ box: b }) => x > b[0] && x < b[2] && y > b[1] && y < b[3])) continue;
    const r = near(x, y);
    if (!r || r.held < 0.62 || Math.min(r.box[2] - r.box[0], r.box[3] - r.box[1]) < data.door * 1.1) continue;
    if (data.rooms.some(({ box }) => lap(box, r.box) > Math.min(area(box), area(r.box)) * 0.12)) continue;
    data.rooms.push({ of: next++, box: r.box });
  }
  // in a faint picture some lines have gaps, unless the palest ink counts too
  const glass = panes(dark, W, H, data.rooms);
  for (const p of panes(pale, W, H, data.rooms))
    if (!glass.some((g) => g.vert === p.vert && Math.hypot(g.x - p.x, g.y - p.y) < (g.size + p.size) / 2)) glass.push(p);
  data.ways = [...data.ways.filter((w) => !w.glass || (w.a && w.b)), ...glass];
  return data;
}
/** Boxes around the drawings on a sheet that has several of them, with bare paper in between. */
export function apart(drawing, W, H) {
  const S = Math.max(W, H) / 1.34,
    { label, list: every } = shapes(drawing, W, H),
    // the name of a floor often stands right between two of them
    mask = drawing.map((v, n) => (v && isWriting(every[label[n]]) ? 0 : v)),
    out = [];
  function isWriting(q) {
    return Math.max(q.x1 - q.x0, q.y1 - q.y0) < S * 0.05;
  }
  const split = ([l, t, r, b]) => {
    // the box shrinks to what is drawn in it
    const count = (down, [x0, y0, x1, y1]) => {
        const list = new Uint32Array(down ? x1 - x0 : y1 - y0);
        for (let y = y0; y < y1; y++)
          for (let x = x0; x < x1; x++) if (mask[y * W + x]) list[down ? x - x0 : y - y0]++;
        return list;
      },
      trim = (list, from) => {
        const a = list.findIndex((v) => v > 2),
          c = list.findLastIndex((v) => v > 2);
        return [from + a, from + c + 1];
      };
    const cols = count(true, [l, t, r, b]);
    if (!cols.some((v) => v > 2)) return;
    [l, r] = trim(cols, l);
    const rows = count(false, [l, t, r, b]);
    if (!rows.some((v) => v > 2)) return;
    [t, b] = trim(rows, t);
    let best = null;
    for (const down of [true, false]) {
      const list = count(down, [l, t, r, b]),
        deep = down ? b - t : r - l,
        /** Whether a wall runs along the bare strip, most of the way. */
        walled = (from, by) => {
          for (let d = 0; d < S * 0.02; d++) if (list[from + d * by] > deep * 0.4) return true;
          return false;
        },
        /** How many holes there are in that wall, as wide as a door. Along a hallway there are many, on the outside of a house one or two. */
        holes = (from, by) => {
          const all = (down ? b : r) - (down ? t : l);
          let run = 0,
            some = false,
            n = 0;
          for (let j = 0; j < all; j++) {
            let ink = false;
            for (let d = 0; d < S * 0.03 && !ink; d++) {
              const i = (down ? l : t) + from + d * by;
              ink = !!mask[down ? (t + j) * W + i : i * W + l + j];
            }
            if (!ink) run++;
            else {
              if (some && run > S * 0.022 && run < S * 0.16) n++;
              some = true;
              run = 0;
            }
          }
          return n;
        };
      let from = 0;
      for (let i = 0; i <= list.length; i++) {
        if (i < list.length && list[i] <= 2) continue;
        const size = i - from,
          side = Math.min(from, list.length - i);
        if (
          i < list.length &&
          size > S * 0.045 &&
          side > S * 0.16 &&
          size > (best?.size ?? 0) &&
          (size > S * 0.13 || (walled(from - 1, -1) && walled(i, 1))) &&
          (size > side * 0.6 || holes(from - 1, -1) + holes(i, 1) < 3)
        )
          best = { down, size, at: (down ? l : t) + Math.round((from + i) / 2) };
        from = i + 1;
      }
    }
    if (best) {
      split(best.down ? [l, t, best.at, b] : [l, t, r, best.at]);
      split(best.down ? [best.at, t, r, b] : [l, best.at, r, b]);
    } else out.push([l, t, r, b]);
  };
  split([0, 0, W, H]);
  const large = Math.max(...out.map(area));
  return out.filter((q) => area(q) > large * 0.2 && Math.min(q[2] - q[0], q[3] - q[1]) > S * 0.14);
}
/** One drawing of the sheet as a picture of its own, straightened, with paper around it. */
function piece({ data, width, height }, { m, w, h, pad, k }, [l, t, r, b]) {
  const more = Math.min(r - l, b - t) * 0.08,
    x0 = l - more,
    y0 = t - more,
    q = Math.max(k, Math.min(3, 700 / Math.max(r - l, b - t))),
    W = Math.round((r - l + 2 * more) * q),
    H = Math.round((b - t + 2 * more) * q),
    px = new Uint8ClampedArray(W * H * 4).fill(255);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const [u, v] = through(m, (x0 + (x + 0.5) / q) / w - pad, (y0 + (y + 0.5) / q) / h - pad),
        a = Math.min(width - 1.01, Math.max(0, u * k - 0.5)),
        c = Math.min(height - 1.01, Math.max(0, v * k - 0.5)),
        i = Math.floor(a),
        j = Math.floor(c),
        f = a - i,
        g = c - j,
        n = (j * width + i) * 4,
        d = n + width * 4,
        o = (y * W + x) * 4;
      for (let e = 0; e < 3; e++)
        px[o + e] = (data[n + e] * (1 - f) + data[n + 4 + e] * f) * (1 - g) + (data[d + e] * (1 - f) + data[d + 4 + e] * f) * g;
    }
  return { picture: { data: px, width: W, height: H }, to: ([x, y]) => [x0 + x / q, y0 + y / q], q };
}
/** What was read off every drawing, back on the sheet they came from. */
function gather(list, sheet) {
  const { width: W, height: H } = sheet,
    free = new Uint8Array(W * H).fill(1),
    tight = free.slice(),
    rooms = [],
    ways = [],
    doors = [];
  let next = 1;
  for (const { data, to } of list) {
    const { from } = helpers(data),
      put = (x, y) => to(from(x, y)),
      ids = new Map([[0, 0]]),
      id = (of) => {
        if (!ids.has(of)) ids.set(of, next++);
        return ids.get(of);
      },
      [a, b] = [put(0, 0), put(data.width, data.height)],
      size = Math.hypot(b[0] - a[0], b[1] - a[1]) / Math.hypot(data.width, data.height);
    for (const [here, there] of [
      [data.free, free],
      [data.tight, tight],
    ])
      for (let n = 0; n < here.length; n++) {
        if (here[n]) continue;
        const [x, y] = put((n % data.width) + 0.5, Math.floor(n / data.width) + 0.5).map(Math.floor);
        if (x >= 0 && y >= 0 && x < W && y < H) there[y * W + x] = 0;
      }
    for (const { of, box } of data.rooms) {
      const c = [put(box[0], box[1]), put(box[2], box[1]), put(box[2], box[3]), put(box[0], box[3])],
        mid = (i, j, e) => (c[i][e] + c[j][e]) / 2;
      rooms.push({ of: id(of), box: [mid(0, 3, 0), mid(0, 1, 1), mid(1, 2, 0), mid(2, 3, 1)] });
    }
    for (const g of data.ways) {
      const [x, y] = put(g.x, g.y);
      ways.push({ ...g, a: id(g.a), b: id(g.b), x, y, size: g.size * size });
    }
    if (data.rooms.length) doors.push(data.door * size);
  }
  return {
    ...sheet,
    score: Math.min(...list.map((p) => p.data.score)),
    how: list.map((p) => p.data.how).join(', '),
    door: part(doors.sort((a, b) => a - b), 0.5) ?? (Math.max(W, H) / 1.34) * 0.05,
    free,
    tight,
    rooms,
    ways,
  };
}
/** The windows in the outer walls. Whatever the style, a window is a narrow box in the line of the wall with nothing in it, or with thin lines along it.
 * Where the walls themselves are drawn as two lines, they make such boxes too: wall and window take turns there, and it begins with a wall. */
function panes(ink, W, H, rooms) {
  const S = Math.max(W, H) / 1.34,
    deep = S * 0.055,
    { label, list } = regions(ink.map((v) => (v ? 0 : 1)), W, H),
    sides = [],
    out = [];
  // outer walls: the sides of rooms with no other room behind them, those in one line joined
  for (const { of, box } of rooms)
    for (let side = 0; side < 4; side++) {
      const down = side % 2 === 0,
        c = box[side],
        far = c + (side < 2 ? -1 : 1) * S * 0.035,
        near = c + (side < 2 ? 1 : -1) * S * 0.01;
      let from = null;
      const lo = Math.round(box[down ? 1 : 0]),
        hi = Math.round(box[down ? 3 : 2]);
      for (let j = lo; j <= hi; j++) {
        const taken =
          j === hi ||
          rooms.some(({ box: b }) => {
            const [x, y] = down ? [far, j] : [j, far];
            return b !== box && x > b[0] && x < b[2] && y > b[1] && y < b[3];
          });
        if (!taken) from ??= j;
        else if (from !== null) {
          if (j - from > S * 0.03) sides.push({ down, side, c, near, lo: from, hi: j, of: [{ of, lo: from, hi: j }] });
          from = null;
        }
      }
    }
  sides.sort((a, b) => a.side - b.side || a.lo - b.lo);
  const walls = [];
  for (const s of sides) {
    const w = walls.find((q) => q.side === s.side && Math.abs(q.c - s.c) < S * 0.014 && s.lo - q.hi < S * 0.03 && s.hi > q.hi);
    if (w) {
      w.hi = s.hi;
      w.of.push(...s.of);
    } else walls.push({ ...s });
  }
  for (const { down, c, lo, hi, of } of walls) {
    const at = (i, j) => (down ? j * W + i : i * W + j),
      N = down ? W : H,
      L = down ? H : W,
      from = Math.max(0, Math.round(lo - deep)),
      to = Math.min(L - 1, Math.round(hi + deep)),
      /** The narrow blank cell at a place along the wall, if there is one. */
      cell = (j) => {
        for (const d of [0, 2, -2, 4, -4, 6, -6, 8, -8]) {
          const i = Math.round(c) + d;
          if (i < 1 || i >= N - 1 || ink[at(i, j)]) continue;
          let a = i,
            b = i;
          while (a > 0 && i - a <= deep && !ink[at(a - 1, j)]) a--;
          while (b < N - 1 && b - i <= deep && !ink[at(b + 1, j)]) b++;
          if (b - a + 1 <= deep && a > 0 && b < N - 1) return label[at(i, j)];
        }
        return 0;
      };
    // what lies along the wall, one after the other
    const row = [];
    for (let j = from; j <= to; j++) {
      const id = cell(j),
        last = row.at(-1);
      if (last && last.id === id) last.hi = j;
      else row.push({ id, lo: j, hi: j });
    }
    const cells = row.filter((q) => q.id && q.hi - q.lo > S * 0.006);
    for (const q of cells) {
      const r = list[q.id],
        long = down ? r.y1 - r.y0 + 1 : r.x1 - r.x0 + 1,
        wide = down ? r.x1 - r.x0 + 1 : r.y1 - r.y0 + 1;
      q.neat = wide <= deep && r.area > long * wide * 0.8 && Math.abs(long - (q.hi - q.lo + 1)) < 7;
      // a second cell beside it: a pane has a line along its middle, a wall has not
      const mid = Math.round((q.lo + q.hi) / 2),
        first = down ? r.x0 : r.y0,
        after = down ? r.x1 : r.y1;
      q.twin = [
        [first - 1, -1],
        [after + 1, 1],
      ].some(([i, by]) => {
        let t = 0;
        while (t < 6 && ink[at(i + by * t, mid)]) t++;
        const e = t < 6 && t > 0 && list[label[at(i + by * t, mid)]];
        if (!e) return false;
        const l = down ? e.y1 - e.y0 + 1 : e.x1 - e.x0 + 1,
          w = down ? e.x1 - e.x0 + 1 : e.y1 - e.y0 + 1;
        return w <= deep && Math.abs(l - long) < 8;
      });
    }
    // which of them are walls drawn as two lines: known where a wall runs on around a corner, and from there on by turns
    const next = (a, b) => b && b.lo - a.hi < S * 0.012;
    cells.forEach((q) => {
      if (!q.neat) q.kind = 'wall';
      else if (q.twin) q.kind = 'pane';
    });
    for (let k = 0; k < cells.length; k++)
      cells.forEach((q, i) => {
        if (q.kind) return;
        const a = i && next(cells[i - 1], q) ? cells[i - 1] : null,
          b = next(q, cells[i + 1]) ? cells[i + 1] : null,
          by = [a, b].find((e) => e?.kind);
        if (by) q.kind = by.kind === 'wall' ? 'pane' : 'wall';
        else if (!a && !b) q.kind = 'pane';
      });
    for (const q of cells) {
      const size = q.hi - q.lo + 1,
        mid = (q.lo + q.hi) / 2,
        room = of.find((r) => mid > r.lo && mid < r.hi);
      if (q.kind !== 'pane' || !q.neat || !room || size < S * 0.02 || size > S * 0.36) continue;
      out.push({ a: room.of, b: 0, x: down ? c : mid, y: down ? mid : c, vert: down, size, leaf: false, glass: true });
    }
  }
  return out;
}
/** The part of the picture with something on it, and some space around it. A few stray specks do not count. */
function extent(mask, W, H) {
  const cols = new Uint32Array(W),
    rows = new Uint32Array(H);
  let all = 0;
  for (let n = 0; n < mask.length; n++)
    if (mask[n]) {
      cols[n % W]++;
      rows[Math.floor(n / W)]++;
      all++;
    }
  if (!all) return [0, 0, W, H];
  const edge = (list, from, by) => {
      let sum = 0,
        i = from;
      while ((sum += list[i]) < all * 0.004) i += by;
      return i;
    },
    b = [edge(cols, 0, 1), edge(rows, 0, 1), edge(cols, W - 1, -1), edge(rows, H - 1, -1)],
    more = Math.max(b[2] - b[0], b[3] - b[1]) * 0.05;
  return [
    Math.max(0, Math.floor(b[0] - more)),
    Math.max(0, Math.floor(b[1] - more)),
    Math.min(W, Math.ceil(b[2] + more)),
    Math.min(H, Math.ceil(b[3] + more)),
  ];
}
/** The drawing without its paper, upright, and as sharp as the picture allows: how much ink there is at every point, from 0 to 255. */
function chalk({ data, width, height }, black, off, W, H, { m, w, h, pad, k }, [l, t, r, b]) {
  const q = Math.max(0.5, Math.min(k * 1.15, 1700 / Math.max(r - l, b - t))),
    CW = Math.round((r - l) * q),
    CH = Math.round((b - t) * q),
    px = new Uint8ClampedArray(CW * CH),
    light = (n) => (data[n] * 0.3 + data[n + 1] * 0.59 + data[n + 2] * 0.11) / 255;
  for (let y = 0; y < CH; y++)
    for (let x = 0; x < CW; x++) {
      const X = l + (x + 0.5) / q,
        Y = t + (y + 0.5) / q;
      if (off[Math.min(H - 1, Y | 0) * W + Math.min(W - 1, X | 0)]) continue;
      const [u, v] = through(m, X / w - pad, Y / h - pad),
        a = u * k - 0.5,
        c = v * k - 0.5,
        i = Math.floor(a),
        j = Math.floor(c);
      if (i < 0 || j < 0 || i >= width - 1 || j >= height - 1) continue;
      const f = a - i,
        g = c - j,
        n = (j * width + i) * 4,
        d = n + width * 4,
        lum = (light(n) * (1 - f) + light(n + 4) * f) * (1 - g) + (light(d) * (1 - f) + light(d + 4) * f) * g;
      // the grain of the paper stays behind
      px[y * CW + x] = Math.max(0, black.at(u, v, lum) - 0.14) * 1.25 * 255;
    }
  return { width: CW, height: CH, px };
}
/** What can be asked of a plan that was read. */
export function helpers({ width: W, height: H, door: D, free, tight, map: { m, w, h, pad, k } }) {
  const near = (x, y) => {
    const a = around(free, W, H, D, x, y),
      b = around(tight, W, H, D, x, y);
    return a &&
      b &&
      area(a.box) > area(b.box) * 2.5 &&
      Math.min(b.box[2] - b.box[0], b.box[3] - b.box[1]) > D * 1.6
      ? b
      : (a ?? b);
  };
  return {
    near,
    /** From a point of the straightened picture to a point of the one that came in. */
    from: (x, y) => through(m, x / w - pad, y / h - pad).map((v) => v * k),
    /** A frame drawn by hand, with every side that runs near a wall moved onto it. */
    cling: (box, near = 0.6) =>
      box.map((v, side) => {
        const down = side % 2 === 0,
          lo = Math.round(box[down ? 1 : 0] + D * 0.3),
          hi = Math.round(box[down ? 3 : 2] - D * 0.3),
          wall = (at) => {
            let n = 0;
            for (let j = lo; j <= hi; j++) {
              const x = down ? at : j,
                y = down ? j : at;
              if (x < 0 || y < 0 || x >= W || y >= H || !free[y * W + x]) n++;
            }
            return n / Math.max(1, hi - lo + 1);
          };
        let best = 0.45,
          sum = 0,
          all = 0;
        for (let d = -Math.round(D * near); d <= D * near; d++) {
          const s = wall(Math.round(v) + d) * (1 - (0.3 * Math.abs(d)) / D);
          if (s > best + 0.08) sum = all = 0;
          if (s > best - 0.08) {
            best = Math.max(best, s);
            sum += Math.round(v) + d;
            all++;
          }
        }
        return all ? sum / all : v;
      }),
    /** The room around a point that was touched. The finger may have come down on a line. */
    around(x, y) {
      for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
        const { box, held } = near(Math.round(x + dx * D * 0.3), Math.round(y + dy * D * 0.3)) ?? {};
        if (box && held > 0.55 && Math.min(box[2] - box[0], box[3] - box[1]) > D * 0.8) return box;
      }
      return null;
    },
  };
}
