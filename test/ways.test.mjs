// Back doors, fire escapes, balconies, stairs and places of work: every answer against the same rules written a second time.
import test from 'node:test';
import assert from 'node:assert/strict';
import { night, lost, fixes, mend, harm, deadly, exits, BEHIND } from '../public/core.js';

let seed = 77;
const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296,
  int = (n) => Math.floor(rnd() * n);

/** Two or three floors, stairs between them, and all kinds of ways out. */
function make(work) {
  const n = 3 + int(8),
    base = 1 + int(3),
    rooms = [],
    doors = [];
  for (let i = 0; i < n; i++) {
    const up = i && rnd() < 0.2,
      from = i ? int(i) : 0,
      floor = i ? rooms[from].floor + (up ? (rnd() < 0.75 ? 1 : -1) : 0) : base,
      ways = [];
    if (!i) ways.push({ side: 'top', at: 1 });
    for (const back of ['door', 'escape', 'balcony'])
      if (rnd() < 0.09) ways.push({ side: 'top', at: 1, back, ...(rnd() < 0.3 && { shut: true }) });
    const out = ways.filter((e) => !e.shut && (e.back !== 'balcony' || floor <= 1)),
      shut = ways.filter((e) => e.shut),
      balcony = ways.find((e) => !e.shut && e.back === 'balcony' && floor > 1);
    rooms.push({
      id: 'r' + i,
      floor,
      alarm: rnd() < 0.4,
      window: rnd() < 0.5 ? { side: 'left', at: 1 } : undefined,
      ladder: !work && rnd() < 0.1,
      check: !!work && rnd() < 0.2,
      sleep: rnd() < 0.5,
      exits: out,
      exit: out[0],
      ...(shut.length && { shut }),
      ...(balcony && { balcony }),
    });
    if (i) doors.push({ a: 'r' + from, b: 'r' + i, ...(up ? { stairs: true } : { open: rnd() < 0.15 }) });
  }
  return {
    rooms,
    doors,
    ...(work && { work: 'shop' }),
    people: work
      ? rooms.filter(() => rnd() < 0.7).map((r) => ({ id: r.id, room: r.id, help: false }))
      : Array.from({ length: 1 + int(5) }, (_, i) => ({
          id: 'p' + i,
          room: 'r' + int(n),
          help: rnd() < 0.4,
        })),
  };
}
/** What burns, found by going over all doors until nothing changes. */
function burnt(h, fire) {
  const gone = new Set([fire]),
    floor = (id) => h.rooms.find((r) => r.id === id).floor;
  for (let size = 0; size !== gone.size;) {
    size = gone.size;
    for (const d of h.doors)
      for (const [from, to] of [
        [d.a, d.b],
        [d.b, d.a],
      ])
        if (gone.has(from) && (d.open || (d.stairs && floor(to) > floor(from)))) gone.add(to);
  }
  return gone;
}
/** Everywhere somebody can walk to. */
function around(h, from, gone) {
  const seen = new Set(gone.has(from) ? [] : [from]);
  for (let size = -1; size !== seen.size;) {
    size = seen.size;
    for (const d of h.doors) {
      if (seen.has(d.a) && !gone.has(d.b)) seen.add(d.b);
      if (seen.has(d.b) && !gone.has(d.a)) seen.add(d.a);
    }
  }
  return h.rooms.filter((r) => seen.has(r.id));
}
function getsOut(h, p, gone) {
  const near = around(h, p.room, gone);
  if (near.some((r) => r.exits.length)) return 'door';
  if (near.some((r) => (r.window && r.floor <= 1) || ((r.window || r.balcony) && r.ladder && r.floor <= 3)))
    return 'window';
  return near.some((r) => r.window || r.balcony) ? 'wait' : 'trapped';
}
function expected(h, fire) {
  const gone = burnt(h, fire),
    at = (id) => h.rooms.find((r) => r.id === id);
  if (h.work)
    return h.people.map((p) =>
      p.room === fire
        ? 'run'
        : !at(p.room).alarm && !at(p.room).check
          ? 'asleep'
          : gone.has(p.room)
            ? 'run'
            : getsOut(h, p, gone),
    );
  const inside = h.rooms.some((r) => gone.has(r.id) && r.alarm),
    heard = inside || h.rooms.some((r) => r.alarm && r.floor >= at(fire).floor),
    able = h.people.filter((p) => !p.help);
  return h.people.map((p) => {
    if (gone.has(p.room)) return !inside ? 'asleep' : !p.help ? 'run' : able.length ? 'fetch' : 'alone';
    if (!heard) return 'asleep';
    const comes = (q) =>
      gone.has(q.room)
        ? inside &&
          around(h, q.room, new Set([...gone].filter((g) => g !== q.room))).some((r) => r.id === p.room)
        : around(h, q.room, gone).some((r) => r.id === p.room);
    return p.help && !able.some(comes) ? 'alone' : getsOut(h, p, gone);
  });
}
for (const work of [false, true])
  test(`${work ? 'places of work' : 'homes'} with floors and other ways out, against the rules written twice`, () => {
    const seen = {},
      gates = {};
    for (let k = 0; k < 6000; k++) {
      const h = make(work);
      for (const f of h.rooms) {
        const want = expected(h, f.id),
          gone = lost(h, f.id);
        assert.deepEqual([...gone].sort(), [...burnt(h, f.id)].sort());
        night(h, f.id).forEach((p, i) => {
          seen[p.end] = (seen[p.end] ?? 0) + 1;
          assert.equal(p.end, want[i]);
          if (!p.path) return;
          // the way that is shown passes no burning room, joins up, and ends at something that is really there
          let at = p.room;
          for (const d of p.path) {
            assert.ok(d.a === at || d.b === at);
            at = d.a === at ? d.b : d.a;
            assert.ok(!gone.has(at));
          }
          const last = h.rooms.find((r) => r.id === at);
          assert.equal(p.via, at);
          if (p.end === 'door') assert.ok(exits(last).includes(p.gate));
          else assert.ok(p.gate && [last.window, last.balcony].includes(p.gate));
          const how = p.end === 'window' ? 'window' : (p.gate.back ?? 'front');
          gates[how] = (gates[how] ?? 0) + 1;
          // nobody is sent down a fire escape while a door is open to them
          if (['escape', 'balcony'].includes(p.gate.back) && p.end === 'door')
            assert.ok(
              !around(h, p.room, gone).some((r) => r.exits.some((e) => !e.back || e.back === 'door')),
            );
        });
      }
    }
    console.log(JSON.stringify({ ...seen, gates }));
    assert.equal(Object.keys(seen).length, work ? 6 : 8);
    assert.equal(Object.keys(gates).length, 5);
  });
test('no suggested change makes any fire worse, and they end with nobody untold', () => {
  const RANK = { alone: 0, trapped: 0, asleep: 0, wait: 1 };
  let n = 0;
  for (let k = 0; k < 900; k++) {
    let h = make(k % 2);
    for (const f of fixes(h).filter((f) => f.kind !== 'move')) {
      const m = mend(h, f);
      assert.ok(Math.abs(harm(h) - harm(m) - f.gain) < 1e-9);
      for (const r of h.rooms) {
        const after = night(m, r.id);
        night(h, r.id).forEach((p, i) => {
          n++;
          assert.ok(
            (RANK[after[i].end] ?? 2) >= (RANK[p.end] ?? 2),
            `${f.kind}: ${p.end} became ${after[i].end}`,
          );
        });
      }
    }
    for (let i = 0, f; (f = fixes(h)[0]); i++) {
      h = mend(h, f);
      assert.ok(i < 80);
    }
    if (h.work)
      for (const id of deadly(h))
        for (const p of night(h, id)) if (BEHIND.has(p.end)) assert.equal(p.end, 'trapped');
  }
  console.log('outcomes compared ' + n);
});
test('a locked back door is no way out, and the key is the first thing to fix', () => {
  const shop = {
    work: 'shop',
    rooms: [
      { id: 'shop', floor: 1, alarm: true, exits: [{ side: 'bottom', at: 2 }] },
      {
        id: 'store',
        floor: 1,
        alarm: true,
        exits: [],
        shut: [{ side: 'top', at: 2, back: 'door', shut: true }],
      },
    ],
    doors: [{ a: 'shop', b: 'store' }],
    people: [
      { id: 'shop', room: 'shop' },
      { id: 'store', room: 'store' },
    ],
  };
  shop.rooms[0].exit = shop.rooms[0].exits[0];
  assert.deepEqual(
    night(shop, 'shop').map((p) => p.end),
    ['run', 'trapped'],
  );
  const [first] = fixes(shop);
  assert.equal(first.kind, 'unlock');
  const open = mend(shop, first);
  assert.deepEqual(
    night(open, 'shop').map((p) => p.end),
    ['run', 'door'],
  );
  assert.equal(night(open, 'shop')[1].gate.back, 'door');
  assert.deepEqual(deadly(open), []);
});
