// From rooms seen on a picture of a plan to a home that can be burned: common walls, doors, a front door that leads outside, windows.
// Whatever the picture does not tell is filled in with the likeliest thing and marked with `guess`, and the person is asked about it.
import { DOOR, E, MOST, edit, guess, sheetOf, spread, upright } from './build.js';
import { inner, nearest, pierce, places } from './move.js';

/** The smallest room, the widest room and the widest home, in the measure of the plan. A door is `WIDE`. */
const LEAST = 1.75,
  MOSTLY = 14,
  WHOLE = 20,
  WIDE = 1.5;

/** Lists of things that hang together, the longest first. */
function together(things, touch) {
  const left = new Set(things),
    all = [];
  while (left.size) {
    const list = [left.values().next().value];
    left.delete(list[0]);
    for (const r of list)
      for (const q of [...left])
        if (touch(r, q)) {
          left.delete(q);
          list.push(q);
        }
    all.push(list);
  }
  return all.sort((a, b) => b.length - a.length);
}
/** The rooms of a picture, floor by floor: rooms with bare paper between them are on different floors, or something is missing. */
export function sheets({ rooms, door }) {
  const near = (a, b) => {
    const [w, h] = [0, 1].map((k) => Math.min(a.box[k + 2], b.box[k + 2]) - Math.max(a.box[k], b.box[k]));
    return (w > -door * 0.7 && h > door * 0.9) || (h > -door * 0.7 && w > door * 0.9);
  };
  return together(rooms, near);
}

/** Walls that nearly line up do line up. Returns the lines, and which of them each room stands on. */
function lines(boxes, a, b, tol) {
  const list = boxes
    .flatMap((q, i) => [
      { v: q[a], n: 1, own: [{ i, end: 0 }] },
      { v: q[b], n: 1, own: [{ i, end: 1 }] },
    ])
    .sort((p, q) => p.v - q.v);
  for (;;) {
    let k = 0,
      gap = tol;
    for (let i = 1; i < list.length; i++) {
      const [p, q] = [list[i - 1], list[i]];
      // two walls of one room never become one
      if (q.v - p.v < gap && !p.own.some((u) => q.own.some((w) => w.i === u.i))) {
        gap = q.v - p.v;
        k = i;
      }
    }
    if (!k) break;
    const [p, q] = [list[k - 1], list[k]],
      n = p.n + q.n;
    list.splice(k - 1, 2, { v: (p.v * p.n + q.v * q.n) / n, n, own: [...p.own, ...q.own] });
  }
  const on = boxes.map(() => [0, 0]);
  list.forEach((l, k) => l.own.forEach(({ i, end }) => (on[i][end] = k)));
  return { at: list.map((l) => l.v), on };
}
/** The same lines in the measure of the plan, far enough apart for the smallest room. */
function measured({ at, on }, k) {
  const out = [0];
  for (let j = 1; j < at.length; j++)
    out[j] = Math.max(
      Math.round((at[j] - at[0]) * k * 4) / 4,
      out[j - 1] + 1,
      ...on.filter(([, b]) => b === j).map(([a]) => out[a] + LEAST),
    );
  return out;
}
/** Takes a point of the picture to the plan: between two lines it keeps its share of the way. */
const along = (from, to) => (v) => {
  const over = from.findIndex((f) => v <= f),
    i = over < 0 ? from.length - 1 : Math.max(1, over),
    share = (v - from[i - 1]) / (from[i] - from[i - 1]);
  return to[i - 1] + Math.max(-0.1, Math.min(1.1, share)) * (to[i] - to[i - 1]);
};
/** Whether two rooms have a wall in common that is long enough for a door. */
const joined = (a, b) =>
  (Math.abs(a.x + a.w - b.x) < E || Math.abs(b.x + b.w - a.x) < E
    ? Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
    : Math.abs(a.y + a.h - b.y) < E || Math.abs(b.y + b.h - a.y) < E
      ? Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
      : 0) >=
  2 * DOOR - E;

/** One floor in the measure of the plan: its rooms, and the openings seen in their walls. `seen` is what the reader found, `list` the rooms of this floor. */
export function floor(seen, list = seen.rooms) {
  if (!list.length) return null;
  const D = seen.door,
    boxes = list.map((r) => r.box),
    X = lines(boxes, 0, 2, D * 0.56),
    Y = lines(boxes, 1, 3, D * 0.56),
    k = Math.min(
      WIDE / D,
      WHOLE / Math.max(X.at.at(-1) - X.at[0], Y.at.at(-1) - Y.at[0]),
      MOSTLY / Math.max(...boxes.flatMap((b) => [b[2] - b[0], b[3] - b[1]])),
    ),
    mx = measured(X, k),
    my = measured(Y, k),
    nx = mx.length - 1,
    ny = my.length - 1,
    // whose is each cell between the lines: the last one drawn has it
    cell = new Int32Array(nx * ny).fill(-1);
  boxes.forEach((_, n) => {
    for (let j = Y.on[n][0]; j < Y.on[n][1]; j++)
      for (let i = X.on[n][0]; i < X.on[n][1]; i++) cell[j * nx + i] = n;
  });
  let rooms = [];
  list.forEach(({ of }, n) => {
    let best = null;
    cell.forEach((v, c) => {
      if (v !== n) return;
      const i = c % nx,
        j = (c - i) / nx;
      let wide = nx - i;
      for (let b = j; b < ny && cell[b * nx + i] === n; b++) {
        let w = 0;
        while (w < wide && cell[b * nx + i + w] === n) w++;
        wide = w;
        const r = { of, x: mx[i], y: my[j], w: mx[i + wide] - mx[i], h: my[b + 1] - my[j] };
        if (Math.min(r.w, r.h) >= 2 * DOOR - E && (!best || r.w * r.h > best.w * best.h)) best = r;
      }
    });
    if (best) rooms.push(best);
  });
  // what stands apart has no way in; what does not fit on the sheet goes, the smallest first
  rooms = together(rooms, joined)[0] ?? [];
  while (rooms.length > MOST) {
    const small = [...rooms]
      .sort((a, b) => a.w * a.h - b.w * b.h)
      .find((r) => together(rooms.filter((q) => q !== r), joined).length === 1);
    rooms = rooms.filter((r) => r !== small);
  }
  const px = along(X.at, mx),
    py = along(Y.at, my),
    edge = D * 0.6,
    here = ({ x, y }) =>
      x > X.at[0] - edge && x < X.at.at(-1) + edge && y > Y.at[0] - edge && y < Y.at.at(-1) + edge;
  return {
    rooms,
    ways: seen.ways
      .filter(here)
      .map((w) => ({ ...w, x: px(w.x), y: py(w.y), wide: w.size > D * 1.35 && !w.leaf })),
  };
}

/** Names for the rooms nobody has named yet, as good a guess as their size and their doors allow. */
export function likely(plan) {
  let next = plan;
  const doors = (r) => plan.doors.filter((d) => !d.stairs && (d.a === r.id || d.b === r.id)).length,
    long = (r) => Math.max(r.w, r.h) / Math.min(r.w, r.h),
    size = (r) => r.w * r.h,
    enters = (r) =>
      r.id === plan.front.room || plan.doors.some((d) => d.stairs && [d.a, d.b].includes(r.id)),
    call = (r, kind) => (next = edit(next, r.id, { kind })),
    told = (test) => next.rooms.some((r) => !open.has(r.id) && test(r)),
    // the names still to be given
    open = new Set(plan.rooms.filter((r) => r.guess).map((r) => r.id)),
    name = (r, kind) => {
      call(r, kind);
      open.delete(r.id);
    },
    storeys = [...new Set(plan.rooms.map(sheetOf))].sort((a, b) => Math.abs(a) - Math.abs(b));
  for (const sheet of storeys) {
    const mine = plan.rooms.filter((r) => sheetOf(r) === sheet && r.guess),
      has = (k) => told((r) => sheetOf(r) === sheet && r.kind === k);
    if (plan.work) {
      const first = (r) => (enters(r) ? 1e3 : 0) + size(r);
      for (const r of mine.sort((a, b) => first(b) - first(a))) {
        const others = { ...next, rooms: next.rooms.filter((q) => !open.has(q.id)) };
        name(r, sheet && enters(r) && !has('way') ? 'way' : guess(others, { from: r.id, rect: r }));
      }
      continue;
    }
    const hub = (r) => doors(r) + long(r) * 0.4 + (enters(r) ? 1.2 : 0),
      rest = mine.sort((a, b) => hub(b) - hub(a));
    if (!has('hall') && rest.length) name(rest.shift(), 'hall');
    rest.sort((a, b) => size(b) - size(a));
    if (!has('bath') && rest.length > 1) name(rest.pop(), 'bath');
    const want = (storeys.length < 2 ? ['living', 'ours', 'kitchen', 'kid'] : sheet > 0 ? ['ours', 'kid', 'kid'] : sheet ? [] : ['living', 'kitchen']).filter(
      (k) => !(k === 'ours' ? told((r) => r.kind === 'ours' || r.kind === 'mine') : k !== 'kid' && told((r) => r.kind === k)),
    );
    for (const r of rest) name(r, want.shift() ?? 'other');
  }
  return next;
}

/** Puts a floor that was read onto a sheet of the home, in place of what was on that sheet. Without a home it becomes one: `work` says which place of work it is.
 * `below` is the room of the home where the stairs to this floor stand. Returns null when the rooms leave no wall for a front door. */
export function settle(plan, read, { work, sheet = 0, below } = {}) {
  if (!read?.rooms.length) return null;
  const old = new Set((plan?.rooms ?? []).filter((r) => sheetOf(r) === sheet).map((r) => r.id)),
    keep = (id) => !old.has(id),
    first = !plan || old.has(plan.front.room),
    fresh = read.rooms.slice(0, MOST - (plan?.rooms.length ?? 0) + old.size).map(({ x, y, w, h, of }, i) => ({
      id: 'r' + ((plan?.next ?? 1) + i),
      kind: 'other',
      ...(sheet && { sheet }),
      x,
      y,
      w,
      h,
      of,
      guess: true,
    })),
    ids = new Set(fresh.map((r) => r.id)),
    here = (list) => list.filter((q) => ids.has(q.a)),
    level = (w) => (q) => upright(q.side) === w.vert;
  let next = {
    base: 1,
    ...(work && { work }),
    ...plan,
    next: (plan?.next ?? 1) + fresh.length,
    rooms: [...(plan?.rooms ?? []).filter((r) => keep(r.id)), ...fresh],
    doors: (plan?.doors ?? []).filter((d) => keep(d.a) && keep(d.b)),
    front: first ? { room: fresh[0].id, side: 'top', at: -99 } : plan.front,
    ...(plan?.backs && { backs: plan.backs.filter((b) => keep(b.room)) }),
  };
  // the doors that were seen, the surest first
  for (const w of [...read.ways].sort((a, b) => b.leaf - a.leaf)) {
    if (w.glass) continue;
    const to = nearest(next, here(inner(next)).filter(level(w)), [w.x, w.y]);
    if (!to || to.far > 0.8) continue;
    // a second door between the same two rooms has to have been seen with its leaf
    if (!w.leaf && next.doors.some((d) => !d.stairs && [d.a, d.b].includes(to.a) && [d.a, d.b].includes(to.b)))
      continue;
    next = pierce(next, to);
    if (w.wide) next.doors.at(-1).open = true;
  }
  // the pieces of one room are joined by an opening
  fresh.forEach((a, i) =>
    fresh.slice(i + 1).forEach((b) => {
      if (a.of !== b.of || !joined(a, b)) return;
      const d = next.doors.find((q) => [q.a, q.b].includes(a.id) && [q.a, q.b].includes(b.id));
      if (d) return void (d.open = true);
      const to = inner(next, a.id).find((q) => [q.a, q.b].includes(b.id));
      if (!to) return;
      next = pierce(next, { ...to, at: (to.lo + to.hi) / 2 });
      next.doors.at(-1).open = true;
    }),
  );
  const many = (id) => next.doors.filter((d) => d.a === id || d.b === id).length;
  if (first) {
    // the front door: an opening seen in an outer wall, with a leaf if there is one, into a room with many doors
    const spots = places(next, 'front'),
      seen = read.ways
        .filter((w) => !w.glass && (!w.a || !w.b))
        .map((w) => ({ w, to: nearest(next, spots.filter(level(w)), [w.x, w.y]) }))
        .filter(({ to }) => to && to.far < 1)
        .map(({ w, to }) => ({ ...to, worth: (w.leaf ? 4 : 0) + Math.min(5, many(to.room)) - to.far })),
      any = spots.map((q) => ({
        ...q,
        at: (q.lo + q.hi) / 2,
        worth: many(q.room) + (q.side === 'bottom' ? 0.5 : 0),
      })),
      best = (seen.length ? seen : any).sort((a, b) => b.worth - a.worth)[0];
    if (!best) return null;
    next.front = { room: best.room, side: best.side, at: best.at, guess: true };
  }
  // the stairs arrive in the room with the most doors, until somebody says otherwise
  const hub = [...fresh].sort((a, b) => many(b.id) - many(a.id))[0].id,
    stairs = plan?.doors.find((d) => d.stairs && keep(d.a) !== keep(d.b)),
    foot = below ?? (stairs && (keep(stairs.a) ? stairs.a : stairs.b));
  if (foot) next.doors = [...next.doors, { a: foot, b: hub, stairs: true, guess: true }];
  // nobody is walled in: a room without a way to it gets a door, to the room with the most doors
  for (;;) {
    const got = new Set([first ? next.front.room : hub]);
    for (let grown = true; grown; ) {
      grown = false;
      for (const d of next.doors)
        if (!d.stairs && got.has(d.a) !== got.has(d.b)) {
          got.add(d.a).add(d.b);
          grown = true;
        }
    }
    const from = (q) => many(got.has(q.a) ? q.a : q.b),
      to = here(inner(next))
        .filter((q) => got.has(q.a) !== got.has(q.b))
        .sort((p, q) => from(q) - from(p) || q.hi - q.lo - p.hi + p.lo)[0];
    if (!to) break;
    next = pierce(next, { ...to, at: (to.lo + to.hi) / 2 });
  }
  // windows where they were drawn: until then no room has one, or the window it would get by itself stands in the way
  next.rooms = next.rooms.map((r) => (ids.has(r.id) ? { ...r, window: false } : r));
  for (const w of read.ways) {
    if (!w.glass || (w.a && w.b)) continue;
    const to = nearest(
        next,
        fresh.flatMap((r) => places(next, 'window', r.id)).filter(level(w)),
        [w.x, w.y],
      ),
      glass = to && (next.rooms.find((r) => r.id === to.room).glass ?? []);
    if (!to || to.far > 1 || glass.length > 3) continue;
    next = edit(next, to.room, { window: true, glass: [...glass, { side: to.side, at: to.at }] });
  }
  // a plan that shows its windows also shows which rooms have none; on a plan without any, nobody knows
  const shown = next.rooms.reduce((n, r) => n + (ids.has(r.id) ? (r.glass ?? []).length : 0), 0) > 1;
  next.rooms = next.rooms.map((r) => {
    if (!ids.has(r.id)) return r;
    const { of, window, ...rest } = r;
    return shown ? { ...rest, window, seen: true } : window ? { ...rest, window } : rest;
  });
  return spread(likely(next));
}
