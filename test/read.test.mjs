// Pictures of plans, made up and drawn in six styles, some of them photographed badly: what is read off them has to be the home that was drawn.
import assert from 'node:assert/strict';
import test from 'node:test';
import { STYLES, box, dice, drawn, line, paper, sheet, sound } from './papers.mjs';
import { drawing, read } from '../public/read.js';
import { floor, settle } from '../public/trace.js';

for (const [seed, bad] of [
  [6, 0],
  [1, 0],
  [2, 0],
  [15, 0],
  [4, 0],
  [17, 0],
  [7, 1],
  [16, 1],
])
  test(`a plan in the style "${STYLES[seed % 6]}"${bad ? ', photographed badly' : ''} becomes the same home`, () => {
    const { rooms, windows, picture } = drawn(seed, bad),
      seen = read(picture);
    assert.equal(new Set(seen.rooms.map((r) => r.of)).size, rooms.length, 'as many rooms as were drawn');
    const glass = seen.ways.filter((w) => w.glass && !w.b).length;
    assert(glass <= windows && glass >= windows - bad, `${glass} windows of ${windows}`);
    const plan = settle(null, floor(seen));
    sound(plan);
    assert(plan.front.guess && plan.rooms.every((r) => r.guess), 'what was guessed is marked');
    assert.equal(plan.rooms.filter((r) => r.kind === 'hall').length, 1);
  });

/** A page as offices make them: a heading, a plan, writing, and what else there is on it. Returns its picture, and where the plan is. */
function page(seed, { table, photo, border } = {}) {
  const r = dice(seed * 31 + 7),
    p = paper(r, STYLES[seed % STYLES.length], 460),
    s = sheet(900, 1270, 0.99),
    at = [r.int(60, 880 - p.W), 420],
    write = (y, n, size) => {
      for (let i = 0; i < n; i++)
        for (let x = 70; x < 830; x += size * r.in(0.7, 1.1))
          line(s, x, y + i * size * 1.7, x + size * r.in(-0.3, 0.3), y + i * size * 1.7 + size * 0.7, 1.4, 0.1);
    };
  write(80, 1, 26);
  if (photo) for (let y = 130; y < 380; y++) for (let x = 70; x < 600; x++) box(s, x, y, x + 1, y + 1, 0.5 + 0.3 * Math.sin(x / 9 + y / 31) + r.in(-0.2, 0.2));
  else write(140, 12, 11);
  for (let y = 0; y < p.H; y++) for (let x = 0; x < p.W; x++) s.px[(at[1] + y) * s.W + at[0] + x] = p.px[y * p.W + x];
  const under = at[1] + p.H + 40;
  if (table) {
    for (let i = 0; i <= 9; i++) line(s, 70, under + i * 28, 830, under + i * 28, 1.6);
    for (const x of [70, 130, 480, 600, 720, 830]) line(s, x, under, x, under + 9 * 28, 1.6);
  } else write(under, 9, 11);
  if (border) for (const [a, b, c, d] of [[16, 16, 884, 16], [884, 16, 884, 1254], [884, 1254, 16, 1254], [16, 1254, 16, 16]]) line(s, a, b, c, d, 2);
  const data = new Uint8ClampedArray(s.W * s.H * 4);
  s.px.forEach((v, n) => data.fill(v * 255, n * 4, n * 4 + 3).fill(255, n * 4 + 3, n * 4 + 4));
  const xs = p.rooms.flatMap((q) => q.rects.flatMap((b) => [b[0], b[2]])),
    ys = p.rooms.flatMap((q) => q.rects.flatMap((b) => [b[1], b[3]]));
  return {
    picture: { data, width: s.W, height: s.H },
    images: photo ? [[70 / s.W, 130 / s.H, 600 / s.W, 380 / s.H]] : [],
    plan: [at[0] + Math.min(...xs), at[1] + Math.min(...ys), at[0] + Math.max(...xs), at[1] + Math.max(...ys)].map((v, i) => v / (i % 2 ? s.H : s.W)),
  };
}
for (const [what, on] of [
  ['writing', {}],
  ['a table', { table: true }],
  ['a photo of the house', { photo: true }],
  ['a frame around the sheet', { border: true }],
])
  test(`the plan is found on a page with ${what}`, () => {
    for (let seed = 0; seed < 12; seed++) {
      const { picture, images, plan } = page(seed, on),
        at = drawing(picture, images);
      assert(at, 'there is a drawing');
      assert(at[0] <= plan[0] && at[1] <= plan[1] && at[2] >= plan[2] && at[3] >= plan[3], `${seed}: all of the plan`);
      assert(at[3] - at[1] < plan[3] - plan[1] + 0.26, `${seed}: and little else`);
    }
  });
test('a photo of nothing but a plan is not cut into', () => {
  for (let seed = 0; seed < 12; seed++) {
    const { rooms, picture } = drawn(seed, 1),
      at = drawing(picture);
    for (const [x, y] of rooms.flatMap((r) => r.rects.flatMap(([l, t, a, b]) => [[l, t], [a, b], [l, b], [a, t]])).map(picture.to))
      assert(x / picture.width > at[0] && x / picture.width < at[2] && y / picture.height > at[1] && y / picture.height < at[3], `${seed}`);
  }
});
