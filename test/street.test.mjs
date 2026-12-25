// The front door leads to the street, and so does every window that counts as a way out.
import test from 'node:test';
import assert from 'node:assert/strict';
import { start, pull, commit, remove, finish, across, facing, spot, KINDS } from '../public/build.js';
import { places } from '../public/flaps.js';

let seed = 29;
const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296,
  pick = (a) => a[Math.floor(rnd() * a.length)],
  kinds = Object.keys(KINDS);
const inside = (rooms, x, y) => rooms.some((r) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h);

/** The same question as `sky`, asked another way: walk over a fine grid from the point until the edge of the sheet. */
function reaches(rooms, [px, py]) {
  const S = 0.2,
    L = Math.min(...rooms.map((r) => r.x)) - 1,
    U = Math.min(...rooms.map((r) => r.y)) - 1,
    W = Math.ceil((Math.max(...rooms.map((r) => r.x + r.w)) + 1 - L) / S),
    H = Math.ceil((Math.max(...rooms.map((r) => r.y + r.h)) + 1 - U) / S);
  const at = [Math.floor((px - L) / S), Math.floor((py - U) / S)],
    seen = new Set([at.join()]),
    queue = [at];
  while (queue.length) {
    const [i, j] = queue.pop();
    if (i <= 0 || j <= 0 || i >= W || j >= H) return true;
    for (const [u, v] of [
      [i + 1, j],
      [i - 1, j],
      [i, j + 1],
      [i, j - 1],
    ])
      if (!seen.has(u + ',' + v) && !inside(rooms, L + (u + 0.5) * S, U + (v + 0.5) * S)) {
        seen.add(u + ',' + v);
        queue.push([u, v]);
      }
  }
  return false;
}
function wild() {
  let plan = start();
  for (let i = 0; i < 13; i++) {
    if (rnd() < 0.5) {
      const list = places(plan);
      if (list.length) plan = commit(plan, pick(list).made, pick(kinds));
      continue;
    }
    const a = pick(plan.rooms),
      p = [a.x + a.w * rnd(), a.y + a.h * rnd()],
      turn = rnd() * 6.283,
      far = 2 + rnd() * 9,
      m = pull(plan, a.id, p, [p[0] + Math.cos(turn) * far, p[1] + Math.sin(turn) * far]);
    if (m) plan = commit(plan, m, pick(kinds));
  }
  return plan;
}
/** A home drawn before the rule: rooms go all the way around the front door. */
const shut = () => ({
  base: 1,
  next: 6,
  asked: true,
  front: { room: 'r1', side: 'bottom', at: 2 },
  rooms: [
    { id: 'r1', kind: 'living', x: 0, y: 0, w: 4, h: 3 },
    { id: 'r2', kind: 'kitchen', x: 4, y: 0, w: 3, h: 3, from: 'r1', side: 'right' },
    { id: 'r3', kind: 'ours', x: 4, y: 3, w: 3, h: 2, from: 'r2', side: 'bottom' },
    { id: 'r4', kind: 'other', x: -4, y: 0, w: 4, h: 8, from: 'r1', side: 'left' },
    { id: 'r5', kind: 'other', x: 0, y: 5, w: 7, h: 3, from: 'r4', side: 'right' },
  ],
  doors: [
    { a: 'r1', b: 'r2', x: 4, y: 1.5, vert: true },
    { a: 'r2', b: 'r3', x: 5.5, y: 3, vert: false },
    { a: 'r1', b: 'r4', x: 0, y: 1.5, vert: true },
    { a: 'r4', b: 'r5', x: 0, y: 6.5, vert: true },
  ],
});

test('however a home is drawn, the way to the front door is free and every window faces the street', () => {
  let windows = 0,
    big = 0;
  for (let k = 0; k < 500; k++) {
    const plan = wild(),
      home = finish(plan);
    big = Math.max(big, plan.rooms.length);
    assert.equal(across(plan).length, 0);
    for (let y = 3.05; y < 60; y += 0.1)
      assert.ok(
        !inside(plan.rooms, 2, y) && !inside(plan.rooms, 1.3, y) && !inside(plan.rooms, 2.7, y),
        'a room in front of the front door',
      );
    for (const r of home.rooms)
      if (r.window) {
        windows++;
        assert.ok(
          reaches(plan.rooms, spot(r, r.window.side, r.window.at, 0.1)),
          'a window into a closed yard',
        );
      }
  }
  console.log('windows looked out of ' + windows + ', largest home ' + big);
  assert.ok(windows > 1000);
});

test('an old home around its own front door is noticed, and clearing the way repairs it', () => {
  const plan = shut();
  assert.deepEqual(across(plan), ['r5']);
  assert.equal(facing(plan.rooms, plan.rooms[2], 'left').length, 0, 'the yard is no street');
  assert.equal(finish(plan).rooms[2].window.side, 'right');
  const free = across(plan).reduce(remove, plan);
  assert.equal(across(free).length, 0);
  assert.deepEqual(
    free.rooms.map((r) => r.id),
    ['r1', 'r2', 'r3', 'r4'],
  );
});
