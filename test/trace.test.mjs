// From the picture of a plan to a home: floors, touches, frames drawn by hand, and pictures with no plan on them.
import assert from 'node:assert/strict';
import test from 'node:test';
import { dice, drawn, sound } from './papers.mjs';
import { finish, sheetOf } from '../public/build.js';
import { apart, helpers, read } from '../public/read.js';
import { floor, settle, sheets } from '../public/trace.js';
import { cut } from '../public/tracing.js';

/** The one plan most of these tests share. */
const one = read(drawn(6).picture);
/** Two pictures side by side on one sheet. */
function pair(a, b, gap = 90) {
  const width = a.width + b.width + gap,
    height = Math.max(a.height, b.height),
    data = new Uint8ClampedArray(width * height * 4).fill(255);
  for (const [p, dx] of [
    [a, 0],
    [b, a.width + gap],
  ])
    for (let y = 0; y < p.height; y++)
      data.set(p.data.subarray(y * p.width * 4, (y + 1) * p.width * 4), (y * width + dx) * 4);
  return { data, width, height };
}

test('two floors on one sheet are two floors of one home', () => {
  const a = drawn(6),
    b = drawn(12),
    seen = read(pair(a.picture, b.picture)),
    all = sheets(seen);
  assert.deepEqual(all.map((l) => new Set(l.map((r) => r.of)).size).sort(), [a.rooms.length, b.rooms.length].sort());
  const [down, up] = all.sort((p, q) => p[0].box[0] - q[0].box[0]);
  let plan = settle(null, floor(seen, down));
  plan = settle(plan, floor(seen, up), { sheet: 1, below: plan.front.room });
  sound(plan);
  assert(plan.rooms.some((r) => sheetOf(r) === 1));
  assert.equal(plan.doors.filter((d) => d.stairs).length, 1);
});

test('a hallway between two rows of rooms is no gap between two floors', () => {
  // two rows with a bare strip between them, first with a door into every room, then with a single one
  const W = 400,
    H = 300,
    sheet = (doors, name = false) => {
      const m = new Uint8Array(W * H),
        bar = (l, t, r, b, v = 1) => {
          for (let y = t; y < b; y++) m.fill(v, y * W + l, y * W + r);
        };
      for (const [t, b] of [
        [40, 130],
        [160, 250],
      ]) {
        bar(50, t, 350, b);
        for (const x of [54, 154, 254]) bar(x, t + 4, x + 92, b - 4, 0);
      }
      for (let i = 0; i < doors; i++) {
        const x = 80 + 100 * (i % 3);
        if (i < 3) bar(x, 126, x + 22, 130, 0);
        else bar(x, 160, x + 22, 164, 0);
      }
      // the name of the lower floor, in bold letters
      if (name) for (let i = 0; i < 11; i++) bar(56 + i * 11, 138, 64 + i * 11, 149);
      return apart(m, W, H).length;
    };
  assert.equal(sheet(6), 1);
  assert.equal(sheet(1), 2);
  assert.equal(sheet(1, true), 2);
});

test('every window that was seen is in the home, and no other', () => {
  for (const seed of [6, 9, 3]) {
    const seen = seed === 6 ? one : read(drawn(seed).picture),
      plan = settle(null, floor(seen)),
      there = plan.rooms.flatMap((r) => r.glass ?? []);
    assert.equal(there.length, seen.ways.filter((w) => w.glass && !(w.a && w.b)).length);
    // a room without a window on the plan does not get one for a way out
    for (const r of finish(plan).rooms)
      assert.equal(!!r.window, !!plan.rooms.find((q) => q.id === r.id).glass, `the window of ${r.id}`);
  }
});

test('an upper floor takes the place of the empty sheet it was drawn for', () => {
  const seen = one,
    base = settle(null, floor(seen)),
    once = settle(base, floor(seen), { sheet: 1, below: base.front.room }),
    twice = settle(once, floor(seen), { sheet: 1 });
  sound(twice);
  assert.equal(twice.rooms.length, once.rooms.length);
  assert.equal(twice.doors.filter((d) => d.stairs).length, 1);
});

test('a home for work keeps to rooms of that kind', () => {
  const plan = settle(null, floor(one), { work: 'office' });
  sound(plan);
  assert.equal(plan.work, 'office');
  assert.equal(plan.rooms.find((r) => r.id === plan.front.room).kind, 'desk');
});

test('a touch finds the room around it, on a line too', () => {
  const seen = one,
    { around } = helpers(seen);
  for (const { box: b } of seen.rooms) {
    const got = around((b[0] + b[2]) / 2, (b[1] + b[3]) / 2);
    assert(got, 'a room is found');
    const both =
      Math.max(0, Math.min(b[2], got[2]) - Math.max(b[0], got[0])) *
      Math.max(0, Math.min(b[3], got[3]) - Math.max(b[1], got[1]));
    assert(both > (b[2] - b[0]) * (b[3] - b[1]) * 0.6, 'and it is that room');
  }
});

test('a picture without a plan is no reason to fall over', () => {
  const r = dice(5);
  for (const [w, h, fill] of [
    [600, 400, () => 255],
    [600, 400, () => 0],
    [500, 700, () => 60 + r() * 150],
    [40, 30, () => r() * 255],
    [1, 1, () => 128],
  ]) {
    const seen = read({ width: w, height: h, data: Uint8ClampedArray.from({ length: w * h * 4 }, fill) });
    assert(Array.isArray(seen.rooms));
    helpers(seen).around(w / 2, h / 2);
    helpers(seen).cling([0, 0, w, h]);
  }
});

test('rooms framed by hand make a home without any help', () => {
  const box = (l, t, r, b, of) => ({ of, box: [l, t, r, b] }),
    // none of the frames meets its neighbor exactly
    seen = {
      door: 40,
      ways: [],
      rooms: [box(100, 100, 260, 240, 1), box(272, 95, 430, 244, 2), box(98, 252, 425, 330, 3), box(110, 338, 300, 480, 4)],
    };
  const plan = settle(null, floor(seen));
  sound(plan);
  assert.equal(plan.rooms.length, 4);
});

test('paper laid over paper leaves the rest of it', () => {
  assert.deepEqual(cut([0, 0, 100, 100], [200, 0, 300, 100], 10), [[0, 0, 100, 100]]);
  const rest = cut([0, 0, 100, 100], [60, 50, 100, 100], 10),
    size = ([l, t, r, b]) => (r - l) * (b - t);
  assert.equal(rest.reduce((s, b) => s + size(b), 0), 100 * 100 - 40 * 50);
  assert.deepEqual(cut([0, 0, 100, 100], [0, 0, 100, 95], 10), []);
});
