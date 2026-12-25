// Everything in a home can be moved to where it really is, and however it is moved, the home stays one that can exist.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  start,
  pull,
  commit,
  remove,
  finish,
  edit,
  floorOf,
  spot,
  wall,
  storey,
  spare,
  spread,
  sheetOf,
  arrange,
  KINDS,
  SIDES,
} from '../public/build.js';
import {
  places,
  nearest,
  put,
  take,
  slide,
  shut,
  shift,
  inner,
  pierce,
  windows,
  wallUp,
} from '../public/move.js';
import { places as flaps } from '../public/flaps.js';
import { night, route, exits, panes } from '../public/core.js';

let seed = 41;
const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296,
  pick = (a) => a[Math.floor(rnd() * a.length)],
  kinds = Object.keys(KINDS),
  room = (plan, id) => plan.rooms.find((r) => r.id === id),
  inside = (rooms, x, y) => rooms.some((r) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h);

/** Is there a way from this point to the edge of the sheet? Walks a fine grid, so it shares nothing with the site's own answer. */
function reaches(rooms, [px, py]) {
  const S = 0.2,
    L = Math.min(...rooms.map((r) => r.x)) - 1,
    U = Math.min(...rooms.map((r) => r.y)) - 1,
    W = Math.ceil((Math.max(...rooms.map((r) => r.x + r.w)) + 1 - L) / S),
    H = Math.ceil((Math.max(...rooms.map((r) => r.y + r.h)) + 1 - U) / S),
    at = [Math.floor((px - L) / S), Math.floor((py - U) / S)],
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
/** Everything that has to be true of a home. */
function sound(plan, what) {
  const home = finish(plan),
    sheet = (r) => plan.rooms.filter((q) => sheetOf(q) === sheetOf(r));
  plan.rooms.forEach((r, i) => {
    assert.ok(r.w > 1.39 && r.h > 1.39, `${what}: a room of ${r.w} by ${r.h}`);
    for (const q of plan.rooms.slice(i + 1))
      assert.ok(
        Math.min(r.x + r.w, q.x + q.w) - Math.max(r.x, q.x) < 1e-4 ||
          Math.min(r.y + r.h, q.y + q.h) - Math.max(r.y, q.y) < 1e-4,
        `${what}: one room lies over another`,
      );
    for (const q of plan.rooms)
      if (sheetOf(q) !== sheetOf(r))
        assert.ok(
          Math.max(r.x - q.x - q.w, q.x - r.x - r.w, r.y - q.y - q.h, q.y - r.y - r.h) > 2.9,
          `${what}: two sheets touch`,
        );
    assert.ok(
      route(home, plan.front.room, (x) => x === r.id),
      `${what}: a room nobody can enter`,
    );
  });
  for (const d of plan.doors.filter((q) => !q.stairs))
    for (const id of [d.a, d.b]) {
      const r = room(plan, id),
        [n, along] = d.vert ? [d.x, d.y] : [d.y, d.x],
        W = (d.vert ? ['left', 'right'] : ['top', 'bottom'])
          .map((s) => wall(r, s))
          .find((w) => Math.abs(w.at - n) < 0.01);
      assert.ok(W && along > W.lo + 0.6 && along < W.hi - 0.6, `${what}: a door off its wall`);
    }
  plan.doors.forEach((d, i) => {
    for (const q of plan.doors.slice(i + 1))
      assert.ok(
        d.stairs || q.stairs || Math.hypot(d.x - q.x, d.y - q.y) > 0.9,
        `${what}: one door lies over another`,
      );
  });
  // the way out of the front door is free for good, a step to each side of the threshold
  const f = plan.front;
  for (let far = 0.1; far < 40; far += 0.3)
    for (const off of [-0.75, 0, 0.75])
      assert.ok(
        !inside(sheet(room(plan, f.room)), ...spot(room(plan, f.room), f.side, f.at + off, far)),
        `${what}: a room in front of the front door`,
      );
  for (const r of home.rooms) {
    for (const e of exits(r)) {
      const W = wall(r, e.side);
      assert.ok(e.at > W.lo + 0.6 && e.at < W.hi - 0.6, `${what}: a way out in a corner`);
      assert.ok(reaches(sheet(r), spot(r, e.side, e.at, 0.2)), `${what}: a way out into a closed yard`);
    }
    panes(r).forEach((w, i) => {
      const W = wall(r, w.side);
      assert.ok(
        w.half > 0.37 && w.at - w.half > W.lo && w.at + w.half < W.hi,
        `${what}: a window in a corner`,
      );
      assert.ok(reaches(sheet(r), spot(r, w.side, w.at, 0.2)), `${what}: a window into a closed yard`);
      for (const e of exits(r))
        assert.ok(e.side !== w.side || Math.abs(e.at - w.at) > 1, `${what}: a window in a door`);
      for (const o of panes(r).slice(i + 1))
        assert.ok(
          o.side !== w.side || Math.abs(o.at - w.at) > o.half + w.half,
          `${what}: one window lies over another`,
        );
    });
    assert.equal(panes(r)[0], r.window);
    for (const p of night(home, r.id)) assert.ok(p.end);
  }
  exits(room(home, f.room)).forEach((e, i) => assert.equal(!!e.back, i > 0));
  return home;
}

/** The floors laid out for a frame: larger, apart from each other, and the very same home. */
function laid(home, asp, gap) {
  const now = arrange(home, { asp, gap }),
    size = (h) => Math.min(asp / h.w, 1 / h.h);
  assert.ok(size(now) > size(home) - 1e-9, 'laid out smaller than before');
  const by = new Map();
  home.rooms.forEach((r, i) => {
    const q = now.rooms[i],
      move = [q.x - r.x, q.y - r.y],
      [dx, dy] = by.get(sheetOf(r)) ?? move;
    by.set(sheetOf(r), [dx, dy]);
    const same = (a, b, what) => assert.ok(Math.hypot(a[0] + dx - b[0], a[1] + dy - b[1]) < 1e-6, what);
    same([r.x, r.y], [q.x, q.y], 'a floor came apart');
    assert.deepEqual([q.w, q.h, q.id], [r.w, r.h, r.id]);
    assert.equal(exits(r).length, exits(q).length);
    exits(r).forEach((e, k) =>
      same(spot(r, e.side, e.at, 0), spot(q, exits(q)[k].side, exits(q)[k].at, 0), 'a way out stayed behind'),
    );
    assert.equal(panes(r).length, panes(q).length);
    panes(r).forEach((w, k) =>
      same(spot(r, w.side, w.at, 0), spot(q, panes(q)[k].side, panes(q)[k].at, 0), 'a window stayed behind'),
    );
    for (const k of ['window', 'balcony'])
      if (r[k]) same(spot(r, r[k].side, r[k].at, 0), spot(q, q[k].side, q[k].at, 0), k + ' stayed behind');
    for (const o of now.rooms)
      if (now !== home && sheetOf(o) !== sheetOf(q))
        assert.ok(
          Math.max(q.x - o.x - o.w, o.x - q.x - q.w, q.y - o.y - o.h, o.y - q.y - q.h) > gap - 0.01,
          'two floors touch',
        );
    assert.ok(q.x > now.x - 1e-6 && q.x + q.w < now.x + now.w + 1e-6, 'out of the frame');
    assert.ok(q.y > now.y - 1e-6 && q.y + q.h < now.y + now.h + 1e-6, 'out of the frame');
    assert.deepEqual(
      night(now, r.id).map((p) => [p.id, p.end, p.via]),
      night(home, r.id).map((p) => [p.id, p.end, p.via]),
    );
  });
  home.doors.forEach((d, i) => {
    if (d.stairs) return;
    const [dx, dy] = by.get(sheetOf(room(home, d.a))),
      q = now.doors[i];
    assert.ok(Math.hypot(d.x + dx - q.x, d.y + dy - q.y) < 1e-6, 'a door stayed behind');
  });
  return now !== home;
}

test('3 000 homes with everything moved about stay homes that can exist', () => {
  const count = {};
  let most = 0,
    moved = 0;
  for (let n = 0; n < 3000; n++) {
    let plan = start();
    for (let i = 0; i < 16; i++) {
      const a = pick(plan.rooms),
        p = [a.x + a.w / 2 + (rnd() - 0.5) * 16, a.y + a.h / 2 + (rnd() - 0.5) * 16],
        what = pick([
          'flap',
          'flap',
          'flap',
          'pull',
          'front',
          'back',
          'window',
          'window',
          'brick',
          'more',
          'wall',
          'wall',
          'door',
          'open',
          'join',
          'remove',
          'take',
          'floor',
        ]),
        was = plan;
      if (what === 'flap') {
        const l = flaps(plan);
        if (l.length) plan = commit(plan, pick(l).made, pick(kinds));
      } else if (what === 'pull') {
        const m = pull(plan, a.id, [a.x + a.w / 2, a.y + a.h / 2], p);
        if (m) plan = commit(plan, m, pick(kinds));
      } else if (what === 'front' || what === 'back' || what === 'window') {
        // half of the time one that is there already moves, otherwise there is one more
        const many =
            what === 'window' ? windows(plan, a.id).length : what === 'back' ? plan.backs?.length : 0,
          which = many && (rnd() < 0.5 || many > 2) ? 0 : undefined,
          at = nearest(
            plan,
            what === 'window' ? places(plan, what, a.id, which) : places(plan, what, which),
            p,
          );
        if (at) {
          plan = put(plan, what, at, which);
          if (what === 'window')
            assert.ok(windows(plan, at.room).length >= many, 'a window is gone because of another one');
        }
      } else if (what === 'brick') {
        const many = windows(plan, a.id).length;
        if (many) plan = wallUp(plan, a.id, Math.floor(rnd() * many));
        if (many)
          assert.ok(windows(plan, a.id).length < Math.max(many, 1), 'a window that cannot be taken out');
      } else if (what === 'more') {
        const at = nearest(plan, inner(plan, rnd() < 0.5 ? a.id : undefined), p);
        if (at) plan = pierce(plan, at);
      } else if (what === 'wall') plan = shift(plan, a.id, pick(SIDES), rnd() < 0.5 ? p[0] : p[1]);
      else if (what === 'door' && plan.doors.length) {
        const d = pick(plan.doors);
        plan = { ...plan, doors: plan.doors.map((x) => (x === d ? slide(plan, d, p) : x)) };
      } else if (what === 'open' && plan.doors.length) {
        const d = pick(plan.doors);
        if (!shut(plan, d).length) plan = { ...plan, doors: plan.doors.filter((x) => x !== d) };
      } else if (what === 'remove' && rnd() < 0.3) plan = remove(plan, a.id);
      else if (what === 'join') {
        const l = spare(plan);
        if (l.length) plan = { ...plan, doors: [...plan.doors, pick(l)] };
      } else if (what === 'take' && plan.backs?.length) plan = take(plan, 0);
      else if (what === 'floor') plan = storey(plan, a.id, rnd() < 0.7 ? 1 : -1) ?? plan;
      if (plan !== was) {
        plan = spread(plan);
        assert.deepEqual(spread(plan), plan, 'the sheets keep still');
      }
      if (plan !== was) count[what] = (count[what] ?? 0) + 1;
    }
    const home = sound(plan, 'after everything');
    if (laid(home, pick([0.9, 1.2, 1.9]), pick([1.8, 2.4]))) moved++;
    most = Math.max(most, plan.rooms.length);
  }
  console.log(JSON.stringify({ ...count, most, moved }));
  assert.ok(moved > 300, 'floors laid out anew');
  for (const k of [
    'front',
    'back',
    'window',
    'brick',
    'more',
    'wall',
    'door',
    'open',
    'remove',
    'take',
    'floor',
  ])
    assert.ok(count[k] > (k === 'open' ? 20 : 200), k);
});

test('a front door goes to the wall that was touched, and the room behind it can no longer be taken away', () => {
  let plan = start();
  plan = commit(plan, pull(plan, 'r1', [2, 1.5], [2, -3]), 'living');
  const top = room(plan, 'r2').y,
    at = nearest(plan, places(plan, 'front'), [2, top]);
  assert.deepEqual([at.room, at.side], ['r2', 'top']);
  plan = put(plan, 'front', at);
  assert.equal(remove(plan, 'r2'), plan);
  assert.equal(remove(plan, 'r1').rooms.length, 1);
  assert.equal(finish(plan).rooms[1].exit.side, 'top');
});

test('a home that closed in its own front door is mended by moving the door, without losing a room', () => {
  const plan = {
    base: 1,
    next: 6,
    rooms: [
      { id: 'r1', kind: 'hall', x: 0, y: 0, w: 4, h: 3 },
      { id: 'r2', kind: 'kitchen', x: -4, y: 0, w: 4, h: 9, from: 'r1', side: 'left' },
      { id: 'r3', kind: 'ours', x: 4, y: 0, w: 4, h: 9, from: 'r1', side: 'right' },
      { id: 'r4', kind: 'kid', x: -4, y: 9, w: 12, h: 3, from: 'r2', side: 'bottom' },
    ],
    doors: [
      { a: 'r1', b: 'r2', x: 0, y: 1.5, vert: true },
      { a: 'r1', b: 'r3', x: 4, y: 1.5, vert: true },
      { a: 'r2', b: 'r4', x: -2, y: 9, vert: false },
    ],
    front: { room: 'r1', side: 'bottom', at: 2 },
  };
  const at = nearest(plan, places(plan, 'front'), [2, 3]);
  assert.ok(at);
  const next = put(plan, 'front', at);
  assert.equal(next.rooms.length, 4);
  sound(next, 'mended');
});

test('a second door outside saves the ones behind the hall', () => {
  let plan = start();
  plan = commit(plan, pull(plan, 'r1', [2, 1.5], [2, -3]), 'hall');
  plan = commit(plan, pull(plan, 'r2', [2, -1.5], [2, -6]), 'kid');
  plan = commit(plan, pull(plan, 'r2', [2, -1.5], [7, -1.5]), 'ours');
  plan = { ...plan, rooms: plan.rooms.map((r) => ({ ...r, alarm: true, window: false })) };
  const ends = (p) => night(finish(p), 'r1').map((q) => q.end);
  assert.deepEqual(ends(plan), ['trapped', 'trapped', 'trapped']);
  const at = nearest(plan, places(plan, 'back'), [2, room(plan, 'r3').y]),
    next = put(plan, 'back', at);
  assert.deepEqual(ends(next), ['door', 'door', 'door']);
  assert.deepEqual(ends(take(next, 0)), ['trapped', 'trapped', 'trapped']);
});

test('a room taken out of the middle leaves the floors as they were', () => {
  let plan = start();
  plan = commit(plan, pull(plan, 'r1', [2, 1.5], [2, -3]), 'stairs');
  plan = commit(plan, pull(plan, 'r2', [2, -1.5], [2, -6]), 'hall');
  plan = commit(plan, pull(plan, 'r3', [2, -4.5], [2, -9]), 'kid');
  assert.deepEqual(
    plan.rooms.map((r) => floorOf(plan, r)),
    [1, 1, 2, 2],
  );
  const front = nearest(plan, places(plan, 'front'), [-1, room(plan, 'r2').y + 1]),
    next = remove(put(plan, 'front', front), 'r1');
  assert.equal(front.room, 'r2');
  assert.deepEqual(
    next.rooms.map((r) => floorOf(next, r)),
    [1, 2, 2],
  );
  assert.equal(edit(next, 'r4', { kind: 'adult' }).rooms.length, 3);
});

test('two rooms side by side get a door where the wall was touched, and then another one', () => {
  let plan = start('office');
  plan = commit(plan, pull(plan, 'r1', [2.5, 2], [2.5, -3]), 'galley');
  plan = commit(plan, pull(plan, 'r1', [2.5, 2], [-3, 2]), 'office');
  plan = commit(plan, pull(plan, 'r3', [-1.5, 2], [-1.5, -3]), 'meet');
  // the kitchen can only be entered through the meeting room
  plan = { ...plan, doors: plan.doors.filter((d) => d.b !== 'r2') };
  const through = inner(plan, 'r4').find((q) => [q.a, q.b].includes('r2'));
  plan = pierce(plan, { ...through, at: (through.lo + through.hi) / 2 });
  plan = { ...plan, rooms: plan.rooms.map((r) => ({ ...r, alarm: true, window: false })) };
  const cook = (p) => night(finish(p), 'r4').find((q) => q.room === 'r2').end,
    wall1 = inner(plan, 'r1').filter((q) => [q.a, q.b].includes('r2')),
    at = nearest(plan, wall1, [1.2, 0]);
  assert.equal(wall1.length, 1);
  assert.notEqual(cook(plan), 'door');
  const next = pierce(plan, at);
  assert.equal(cook(next), 'door');
  assert.deepEqual([next.doors.at(-1).x, next.doors.at(-1).y, next.doors.at(-1).vert], [1.2, 0, false]);
  const rest = inner(next, 'r1').filter((q) => [q.a, q.b].includes('r2'));
  assert.ok(rest.length && rest.every((q) => q.lo >= 2.7 - 1e-9), 'the next one keeps its distance');
  const two = pierce(next, nearest(next, rest, [4, 0])),
    moved = slide(two, two.doors.at(-1), [1.2, 0]);
  assert.ok(Math.abs(moved.x - 1.2) >= 1.5 - 1e-9, 'a door cannot be pulled over another one');
  assert.deepEqual(shut(two, two.doors.at(-1)), [], 'with two doors neither is the only way in');
});

test('a room has as many windows as were put in, and a home saved with one still opens', () => {
  let plan = edit(start(), 'r1', { kind: 'living' });
  assert.equal(windows(plan, 'r1').length, 1);
  const first = windows(plan, 'r1')[0];
  plan = put(plan, 'window', { room: 'r1', side: 'left', at: 1.5 });
  assert.deepEqual(windows(plan, 'r1'), [first, { side: 'left', at: 1.5 }], 'the one that was there stays');
  plan = put(plan, 'window', { room: 'r1', side: 'right', at: 1 }, 1);
  assert.deepEqual(windows(plan, 'r1')[1], { side: 'right', at: 1 });
  plan = wallUp(plan, 'r1', 0);
  assert.deepEqual(windows(plan, 'r1'), [{ side: 'right', at: 1 }]);
  plan = wallUp(plan, 'r1', 0);
  assert.deepEqual(windows(plan, 'r1'), []);
  const old = edit(start(), 'r1', { window: true, glass: { side: 'left', at: 1.2 } });
  assert.deepEqual(windows(old, 'r1'), [{ side: 'left', at: 1.2 }]);
});
