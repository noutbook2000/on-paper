// The paper flaps: each one gives the room it promises. The dashed doors: each one stands in a wall that two rooms share.
import test from 'node:test';
import assert from 'node:assert/strict';
import { start, pull, commit, spare, falls, remove, finish, KINDS, MOST } from '../public/build.js';
import { places } from '../public/flaps.js';
import { route } from '../public/core.js';

let seed = 11;
const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296,
  pick = (a) => a[Math.floor(rnd() * a.length)],
  kinds = Object.keys(KINDS);
const over = (a, b) =>
  Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 1e-4 &&
  Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 1e-4;

test('a home can be drawn by flaps alone, and every flap gives a room', () => {
  let flaps = 0,
    stuck = 0;
  for (let k = 0; k < 400; k++) {
    let plan = start();
    for (let i = 0; i < 9; i++) {
      const list = places(plan);
      flaps += list.length;
      if (!list.length) {
        stuck++;
        break;
      }
      for (const f of list) {
        const next = commit(plan, f.made);
        assert.equal(next.rooms.length, plan.rooms.length + 1);
        assert.ok(!plan.rooms.some((r) => over(r, next.rooms.at(-1))), 'a new room on top of an old one');
      }
      plan = commit(plan, pick(list).made, pick(kinds));
    }
  }
  assert.equal(stuck, 0, 'a home with no flap left');
  console.log('flaps tried ' + flaps);
});

test('a full sheet has no flaps', () => {
  let plan = start();
  while (plan.rooms.length < MOST) plan = commit(plan, pick(places(plan)).made, 'other');
  assert.equal(places(plan).length, 0);
});

test('a missing door joins two neighbors, and taking a room away takes what is only behind it', () => {
  let doors = 0;
  for (let k = 0; k < 600; k++) {
    let plan = start();
    for (let i = 0; i < 9; i++) {
      const a = pick(plan.rooms),
        p = [a.x + a.w / 2, a.y + a.h / 2],
        turn = rnd() * 6.283,
        m = pull(plan, a.id, p, [p[0] + Math.cos(turn) * 5, p[1] + Math.sin(turn) * 5]);
      if (m) plan = commit(plan, m, pick(kinds));
    }
    for (const d of spare(plan)) {
      doors++;
      assert.ok(!plan.doors.some((q) => (q.a === d.a && q.b === d.b) || (q.a === d.b && q.b === d.a)));
      assert.ok(
        route({ ...plan, doors: [d] }, d.a, (r) => r === d.b),
        'the new door leads nowhere',
      );
    }
    const last = plan.rooms.at(-1);
    if (plan.rooms.length > 1) {
      assert.equal(remove(plan, last.id).rooms.length, plan.rooms.length - falls(plan, last.id));
      finish(remove(plan, last.id));
    }
  }
  console.log('missing doors tried ' + doors);
  assert.ok(doors > 100);
});
