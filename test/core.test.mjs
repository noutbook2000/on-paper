import test from 'node:test';
import assert from 'node:assert/strict';
import { lost, night, fixes, harm, windowWorks, room, mend, deadly, BEHIND } from '../public/core.js';
import { home as sample } from '../public/home.js';
let seed = 11;
const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296,
  int = (n) => Math.floor(rnd() * n);
function make() {
  const n = 2 + int(9),
    rooms = Array.from({ length: n }, (_, i) => ({
      id: 'r' + i,
      floor: 1 + int(5),
      window: rnd() < 0.7,
      ladder: rnd() < 0.1,
      alarm: rnd() < 0.3,
      sleep: rnd() < 0.5,
      exit: i === 0 || rnd() < 0.08,
    })),
    doors = [];
  for (let i = 1; i < n; i++) doors.push({ a: 'r' + int(i), b: 'r' + i, open: rnd() < 0.15 });
  for (let k = int(3); k--;) {
    const a = int(n),
      b = int(n);
    if (a !== b) doors.push({ a: 'r' + a, b: 'r' + b });
  }
  return {
    rooms,
    doors,
    people: Array.from({ length: 1 + int(5) }, (_, i) => ({
      id: 'p' + i,
      room: 'r' + int(n),
      help: rnd() < 0.4,
    })),
  };
}
// an independent way to the same answers: a full table of who reaches whom
function table(h, gone) {
  const id = h.rooms.map((r) => r.id),
    M = id.map((a, i) => id.map((_, j) => i === j && !gone.has(a)));
  for (const d of h.doors)
    if (!gone.has(d.a) && !gone.has(d.b)) {
      const i = id.indexOf(d.a),
        j = id.indexOf(d.b);
      M[i][j] = M[j][i] = true;
    }
  for (let k = 0; k < id.length; k++)
    for (let i = 0; i < id.length; i++) for (let j = 0; j < id.length; j++) M[i][j] ||= M[i][k] && M[k][j];
  return (a, b) => M[id.indexOf(a)][id.indexOf(b)];
}
/** The same rules written a second time, from the words of the comment, on the table instead of the search. */
function expected(h, f) {
  const gone = lost(h, f),
    can = table(h, gone),
    rooms = h.rooms,
    at = (id) => rooms.find((r) => r.id === id),
    beepInside = rooms.filter((r) => gone.has(r.id)).some((r) => r.alarm),
    beep = beepInside || rooms.filter((r) => r.alarm).some((r) => r.floor >= at(f).floor);
  return h.people.map((p) => {
    const adults = h.people.filter((q) => !q.help);
    if (gone.has(p.room)) {
      if (!beepInside) return 'asleep';
      if (!p.help) return 'run';
      return adults.length ? 'fetch' : 'alone';
    }
    if (!beep) return 'asleep';
    if (p.help) {
      const ok = adults.some((q) => {
        if (!gone.has(q.room)) return can(q.room, p.room);
        if (!beepInside) return false;
        return table(h, new Set([...gone].filter((g) => g !== q.room)))(q.room, p.room);
      });
      if (!ok) return 'alone';
    }
    const near = rooms.filter((r) => can(p.room, r.id));
    return near.some((r) => r.exit)
      ? 'door'
      : near.some(windowWorks)
        ? 'window'
        : near.some((r) => r.window)
          ? 'wait'
          : 'trapped';
  });
}
test('8 000 homes: every sleeper, every fire, against the rules written twice', () => {
  let n = 0;
  const seen = {};
  for (let k = 0; k < 8000; k++) {
    const h = make();
    for (const f of h.rooms) {
      const want = expected(h, f.id),
        gone = lost(h, f.id);
      night(h, f.id).forEach((p, i) => {
        n++;
        seen[p.end] = (seen[p.end] || 0) + 1;
        assert.equal(p.end, want[i]);
        if (p.path) for (const d of p.path) assert.ok(!gone.has(d.a) && !gone.has(d.b));
      });
    }
  }
  console.log(JSON.stringify({ checked: n, ...seen }));
  assert.ok(n > 100000);
  assert.equal(Object.keys(seen).length, 8);
});
test('a suggested change never leaves anybody worse off in any fire', () => {
  let n = 0,
    worse = 0;
  const RANK = { alone: 0, trapped: 0, asleep: 0, wait: 1 };
  for (let k = 0; k < 700; k++) {
    const h = make(),
      base = harm(h);
    for (const f of fixes(h)) {
      const m = mend(h, f);
      assert.equal(base - harm(m), f.gain);
      if (f.kind === 'move') continue;
      for (const r of h.rooms) {
        const a = night(h, r.id),
          b = night(m, r.id);
        a.forEach((p, i) => {
          n++;
          if ((RANK[b[i].end] ?? 2) < (RANK[p.end] ?? 2)) worse++;
        });
      }
    }
  }
  console.log('outcomes compared ' + n + ', worse ' + worse);
  assert.equal(worse, 0);
});
test('taking the first suggestion again and again leaves nobody behind, unless there is no window to sleep by', () => {
  let homes = 0,
    most = 0,
    stuck = 0;
  for (let k = 0; k < 900; k++) {
    let h = make();
    if (!h.rooms.some((r) => r.window && r.sleep)) continue;
    homes++;
    let n = 0;
    for (let f; (f = fixes(h)[0]); n++) {
      h = mend(h, f);
      assert.ok(n < 60);
    }
    most = Math.max(most, n);
    for (const id of deadly(h))
      for (const p of night(h, id))
        if (BEHIND.has(p.end)) {
          stuck++;
          assert.equal(p.end, 'trapped');
        }
  }
  console.log(JSON.stringify({ homes, most, stuck }));
});
test('no alarm at all: nobody wakes, whatever burns', () => {
  const h = { ...sample, rooms: sample.rooms.map((r) => ({ ...r, alarm: false })) };
  for (const r of h.rooms) assert.ok(night(h, r.id).every((p) => p.end === 'asleep'));
});
test('the sample home: the hall takes the way to Mia', () => {
  const e = Object.fromEntries(night(sample, 'hall').map((p) => [p.id, p.end]));
  assert.equal(e.mia, 'alone');
  assert.equal(
    night(sample, 'bath').every((p) => p.end === 'door'),
    true,
  );
});
