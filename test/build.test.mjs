import test from 'node:test';
import assert from 'node:assert/strict';
import {
  start,
  pull,
  commit,
  finish,
  remove,
  open,
  wall,
  KINDS,
  WORK,
  PLACES,
  storey,
  floorOf,
} from '../public/build.js';
import { places, put } from '../public/move.js';
import { night, route } from '../public/core.js';
import { layout } from '../public/draw.js';
let seed = 3;
const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296,
  pick = (a) => a[Math.floor(rnd() * a.length)],
  kinds = Object.keys(KINDS);
const overlap = (a, b) =>
  Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 1e-4 &&
  Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 1e-4;
let worst = 0;
function sound(plan) {
  for (const r of plan.rooms) {
    assert.ok(r.w >= 1.39 && r.h >= 1.39, `size ${r.w}x${r.h}`);
    for (const q of plan.rooms) if (q !== r) assert.ok(!overlap(r, q), 'rooms overlap');
  }
  const id = new Set(plan.rooms.map((r) => r.id));
  for (const d of plan.doors) {
    assert.ok(id.has(d.a) && id.has(d.b));
    for (const k of [d.a, d.b]) {
      const r = plan.rooms.find((q) => q.id === k),
        s = d.vert ? ['left', 'right'] : ['top', 'bottom'],
        n = d.vert ? d.x : d.y,
        g = d.vert ? d.y : d.x;
      const near = s.map((x) => wall(r, x)).sort((u, v) => Math.abs(u.at - n) - Math.abs(v.at - n))[0],
        w = near;
      worst = Math.max(worst, Math.abs(near.at - n));
      assert.ok(Math.abs(near.at - n) <= 0.01, `door off its wall by ${Math.abs(near.at - n)}`);
      assert.ok(g >= w.lo + 0.6 && g <= w.hi - 0.6, 'door in a corner');
    }
  }
  const h = finish(plan);
  for (const r of h.rooms) {
    assert.ok(
      route(h, plan.front.room, (x) => x === r.id),
      'a room nobody can enter',
    );
    if (r.window)
      assert.ok(
        open(plan.rooms, r, r.window.side).some(([a, b]) => r.window.at > a && r.window.at < b),
        'window into another room',
      );
  }
  for (const r of h.rooms) for (const p of night(h, r.id)) assert.ok(p.end);
  return h;
}
/** A pull that a person would expect to work: it ends well outside, on bare table, and the wall it crosses has room behind it. */
function roomy(plan, a, p0, p) {
  const free = (q, pad) =>
    !plan.rooms.some(
      (r) => q[0] > r.x - pad && q[0] < r.x + r.w + pad && q[1] > r.y - pad && q[1] < r.y + r.h + pad,
    );
  if (!free(p, 1.6)) return false;
  const f = plan.rooms[0];
  if (p[1] > f.y + f.h - 1) return false;
  let inA = true;
  for (let t = 0; t <= 1; t += 0.02) {
    const q = [p0[0] + (p[0] - p0[0]) * t, p0[1] + (p[1] - p0[1]) * t],
      own = q[0] >= a.x && q[0] <= a.x + a.w && q[1] >= a.y && q[1] <= a.y + a.h;
    if (!own) inA = false;
    if (
      !inA &&
      plan.rooms.some(
        (r) =>
          r !== a && q[0] > r.x - 0.8 && q[0] < r.x + r.w + 0.8 && q[1] > r.y - 0.8 && q[1] < r.y + r.h + 0.8,
      )
    )
      return false;
  }
  return true;
}
test('4 000 homes made of wild drags stay sound', () => {
  let rooms = 0,
    doors = 0,
    refused = 0,
    biggest = 0,
    fair = 0,
    denied = 0;
  for (let k = 0; k < 4000; k++) {
    let plan = start();
    const n = 2 + Math.floor(rnd() * 12);
    for (let i = 0; i < n; i++) {
      const a = pick(plan.rooms),
        p0 = [a.x + a.w * (0.05 + 0.9 * rnd()), a.y + a.h * (0.05 + 0.9 * rnd())],
        ang = rnd() * 6.283,
        L = 0.3 + rnd() * 9;
      const p = [p0[0] + Math.cos(ang) * L, p0[1] + Math.sin(ang) * L],
        m = pull(plan, a.id, p0, p);
      if (!plan.backs?.length && roomy(plan, a, p0, p)) {
        fair++;
        if (!m) denied++;
      }
      if (!m) {
        refused++;
        continue;
      }
      m.type === 'room' ? rooms++ : doors++;
      plan = commit(plan, m, rnd() < 0.6 ? pick(kinds) : undefined);
      if (rnd() < 0.08) plan = remove(plan, pick(plan.rooms).id);
      if (rnd() < 0.1) {
        const at = pick(places(plan, 'back'));
        if (at) plan = put(plan, 'back', { ...at, at: (at.lo + at.hi) / 2 });
      }
    }
    sound(plan);
    biggest = Math.max(biggest, plan.rooms.length);
  }
  console.log(JSON.stringify({ rooms, doors, refused, biggest, fair, denied, worst }));
  assert.ok(rooms > 10000);
  assert.ok(denied / fair < 0.02, `refused ${denied} of ${fair} fair pulls`);
});
test('a straight pull always gives a room on an empty side', () => {
  for (const [d, w] of [
    [[0, -3], 'top'],
    [[3.5, 0], 'right'],
    [[-3.5, 0], 'left'],
  ]) {
    const m = pull(start(), 'r1', [2, 1.5], [2 + d[0], 1.5 + d[1]]);
    assert.equal(m.type, 'room');
    assert.equal(m.side, w);
  }
});
test('nothing is ever built over the way in', () => {
  const m = pull(start(), 'r1', [2, 1.5], [2, 6]);
  assert.equal(m, null);
});
test('rooms pulled out of the stairs are upstairs', () => {
  let p = start();
  p = commit(p, pull(p, 'r1', [2, 1.5], [2, -2]), 'stairs');
  p = commit(p, pull(p, 'r2', [2, -1.5], [2, -5]), 'kid');
  assert.equal(floorOf(p, p.rooms[2]), 2);
  assert.equal(finish(p).rooms[2].floor, 2);
});
test('names, beds and alarms never sit on a doorway or on each other', () => {
  const hit = (a, b, e = 0.01) =>
    a[0] < b[0] + b[2] - e && b[0] < a[0] + a[2] - e && a[1] < b[1] + b[3] - e && b[1] < a[1] + a[3] - e;
  let all = 0,
    tight = 0,
    tightBig = 0;
  for (let k = 0; k < 2400; k++) {
    // every second one is a shop, a café or an office; stairs, back doors and balconies need their space too
    const work = k % 2 ? pick(Object.keys(PLACES)) : undefined,
      some = work ? Object.keys(WORK) : kinds;
    let plan = start(work);
    for (let i = 0; i < 9; i++) {
      const a = pick(plan.rooms),
        p0 = [a.x + a.w * rnd(), a.y + a.h * rnd()],
        ang = rnd() * 6.283,
        m = pull(plan, a.id, p0, [p0[0] + Math.cos(ang) * 4, p0[1] + Math.sin(ang) * 4]);
      if (m) plan = commit(plan, m, rnd() < 0.5 ? pick(some) : undefined);
      if (rnd() < 0.06) plan = storey(plan, a.id, rnd() < 0.8 ? 1 : -1) ?? plan;
      const at = rnd() < 0.08 && pick(places(plan, 'back'));
      if (at)
        plan = put(
          plan,
          'back',
          { ...at, at: (at.lo + at.hi) / 2 },
          undefined,
          pick(['door', 'escape', 'balcony']),
        );
    }
    plan = { ...plan, rooms: plan.rooms.map((r) => ({ ...r, alarm: rnd() < 0.5 })) };
    const h = finish(plan);
    for (const r of h.rooms) {
      const l = layout(h, r);
      all++;
      if (l.tight) {
        tight++;
        if (r.w >= 3 && r.h >= 3) tightBig++;
        continue;
      }
      assert.ok(
        l.clear.every((q) => !hit(l.at, q)),
        'name on a doorway',
      );
      if (r.kind === 'stairs' || r.kind === 'flight') continue;
      const box = l.things.map((t) => t.slice(1, 5));
      for (const b of box) {
        assert.ok(!hit(l.at, b), 'name on furniture');
        assert.ok(b[0] > 0 && b[1] > 0 && b[0] + b[2] < r.w && b[1] + b[3] < r.h, 'furniture through a wall');
      }
      if (r.alarm) {
        const [x, y, q] = l.alarm,
          A = [x - q, y - q, 2 * q, 2 * q];
        assert.ok(![l.at, ...box].some((b) => hit(A, b)), 'alarm on something');
      }
    }
  }
  console.log(
    'rooms ' + all + ', too tight for everything ' + tight + ', of them 3 by 3 or larger ' + tightBig,
  );
  assert.ok(tight / all < 0.03);
});
