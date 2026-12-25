// Building a home by pulling rooms out of rooms. Press inside a room, drag out through a wall: a new room unfolds there and the door is where the finger went through.
// Drag into a room that already exists and only the door appears. Nothing here can overlap, float free or lose its door.

export const KINDS = {
  hall: { name: 'Hall', the: 'The hall', ask: 'a hall' },
  living: { name: 'Living room', the: 'The living room', ask: 'the living room', window: true },
  kitchen: { name: 'Kitchen', the: 'The kitchen', ask: 'the kitchen', window: true },
  bath: { name: 'Bathroom', the: 'The bathroom', ask: 'a bathroom' },
  ours: {
    name: 'Our room',
    the: 'Your room',
    ask: 'where you two sleep',
    who: 'My partner and me',
    window: true,
    sleep: ['you', 'partner'],
  },
  mine: {
    name: 'My room',
    the: 'Your room',
    ask: 'where you sleep',
    who: 'Me',
    window: true,
    sleep: ['you'],
  },
  kid: {
    name: 'Kid’s room',
    the: 'The kid’s room',
    ask: 'a child’s room',
    who: 'A child',
    window: true,
    sleep: ['child'],
  },
  elder: {
    name: 'Grandparent’s room',
    tag: 'Grandparent',
    the: 'The grandparent’s room',
    ask: 'a grandparent’s room',
    who: 'A grandparent',
    window: true,
    sleep: ['elder'],
  },
  adult: {
    name: 'Another adult’s room',
    tag: 'Other adult',
    the: 'The other bedroom',
    ask: 'another adult’s room',
    who: 'Another adult',
    window: true,
    sleep: ['adult'],
  },
  stairs: { name: 'Stairs up', the: 'The staircase', ask: 'the way upstairs' },
  other: { name: 'Another room', the: 'That room', ask: 'another room', window: true },
};
const WHO = {
    you: ['You', 'another adult', 'one more adult'],
    partner: ['your partner', 'another partner'],
    child: ['your child', 'your second child', 'your third child', 'your fourth child'],
    elder: ['the grandparent', 'the second grandparent'],
    adult: ['the other adult', 'one more adult', 'another adult'],
  },
  HELP = new Set(['child', 'elder']);
export const SIDES = ['top', 'right', 'bottom', 'left'],
  upright = (side) => side === 'left' || side === 'right',
  out = (side) => (side === 'top' || side === 'left' ? -1 : 1);
/** The wall of a room: where it stands (`at`) and how far it runs (`lo`..`hi`). */
export const wall = (r, side) =>
  upright(side)
    ? { at: side === 'left' ? r.x : r.x + r.w, lo: r.y, hi: r.y + r.h }
    : { at: side === 'top' ? r.y : r.y + r.h, lo: r.x, hi: r.x + r.w };
export const spot = (r, side, along, off = 0) => {
  const w = wall(r, side),
    n = w.at + out(side) * off;
  return upright(side) ? [n, along] : [along, n];
};
const E = 1e-6,
  DOOR = 0.7,
  clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
  hit = (a, b) => a.x < b.x + b.w - E && b.x < a.x + a.w - E && a.y < b.y + b.h - E && b.y < a.y + a.h - E,
  holds = (r, [x, y]) => x > r.x + E && x < r.x + r.w - E && y > r.y + E && y < r.y + r.h - E;

export const MOST = 18;
export const start = () => ({
  rooms: [{ id: 'r1', kind: 'hall', x: 0, y: 0, w: 4, h: 3 }],
  doors: [],
  front: { room: 'r1', side: 'bottom', at: 2 },
  base: 1,
  next: 2,
});
/** The way to the front door: from the threshold straight out, without end. A home may stand on both sides of it, never across it. */
function street(plan, half = 2) {
  const { room, side, at } = plan.front,
    r = plan.rooms.find((q) => q.id === room),
    [a, b] = spot(r, side, at - half),
    [c, d] = spot(r, side, at + half, 500);
  return { x: Math.min(a, c), y: Math.min(b, d), w: Math.abs(c - a), h: Math.abs(d - b) };
}
/** Rooms that stand across the way in. Only homes drawn before that was forbidden have any. */
export const across = (plan) => plan.rooms.filter((r) => hit(r, street(plan, 0.8))).map((r) => r.id);

/** What a drag from `p0` (inside `from`) to `p` would make right now: a new room, a door into a room that is already there, or nothing. */
export function pull(plan, from, p0, p) {
  const a = plan.rooms.find((r) => r.id === from);
  if (!a || holds(a, p)) return null;
  const full = plan.rooms.length >= MOST;
  const dx = p[0] - p0[0],
    dy = p[1] - p0[1];
  let side = null,
    best = 9;
  for (const s of SIDES) {
    const w = wall(a, s),
      d = upright(s) ? dx : dy,
      o = upright(s) ? p0[0] : p0[1],
      end = upright(s) ? p[0] : p[1];
    if ((end - w.at) * out(s) <= E || !d) continue;
    const t = (w.at - o) / d;
    if (t >= -E && t < best) {
      best = t;
      side = s;
    }
  }
  if (!side) return null;
  const V = upright(side),
    W = wall(a, side),
    dir = out(side),
    g0 = V ? p0[1] + dy * best : p0[0] + dx * best,
    g = clamp(g0, W.lo + DOOR, W.hi - DOOR),
    far = ((V ? p[0] : p[1]) - W.at) * dir,
    along = V ? p[1] : p[0];
  if (far < 0.35) return null;
  const by = plan.rooms.find((r) => r !== a && holds(r, spot(a, side, g, 0.2)));
  if (by) {
    const B = wall(by, side),
      face = wall(by, { top: 'bottom', bottom: 'top', left: 'right', right: 'left' }[side]);
    if (Math.abs(face.at - W.at) > 0.01) return null;
    const lo = Math.max(W.lo, B.lo) + DOOR,
      hi = Math.min(W.hi, B.hi) - DOOR;
    if (hi < lo || floorOf(plan, a) !== floorOf(plan, by)) return null;
    return { type: 'door', door: doorAt(a, by, side, clamp(g, lo, hi)) };
  }
  if (full) return null;
  const lines = plan.rooms.flatMap((r) => (V ? [r.y, r.y + r.h] : [r.x, r.x + r.w])),
    deep = plan.rooms.flatMap((r) => (V ? [r.x, r.x + r.w] : [r.y, r.y + r.h])).map((v) => (v - W.at) * dir),
    snap = (v, l, near = 0.7) => {
      const c = l.filter((q) => Math.abs(q - v) < near).sort((m, n) => Math.abs(m - v) - Math.abs(n - v))[0];
      return c ?? Math.round(v * 2) / 2;
    };
  let lo = snap(Math.min(g, along) - 1.6, lines, 1.3),
    hi = snap(Math.max(g, along) + 1.6, lines, 1.3),
    depth = snap(
      Math.max(far, 3),
      deep.filter((v) => v >= 2.6),
    );
  if (hi - lo < 2.8) {
    if (along < g) lo = hi - 2.8;
    else hi = lo + 2.8;
  }
  lo = Math.min(lo, g - DOOR);
  hi = Math.max(hi, g + DOOR);
  const rect = () => {
    const n0 = Math.min(W.at, W.at + dir * depth);
    return V ? { x: n0, y: lo, w: depth, h: hi - lo } : { x: lo, y: n0, w: hi - lo, h: depth };
  };
  for (let k = 0; k < 60; k++) {
    const r = rect(),
      o = [...plan.rooms, street(plan)].find((q) => hit(q, r));
    if (!o) break;
    const ol = V ? o.y : o.x,
      oh = ol + (V ? o.h : o.w);
    if (oh <= g - DOOR + E) lo = oh;
    else if (ol >= g + DOOR - E) hi = ol;
    else depth = Math.min(...[V ? o.x : o.y, V ? o.x + o.w : o.y + o.h].map((v) => (v - W.at) * dir));
    if (depth < 2 * DOOR - E) return null;
  }
  if (depth < 2 * DOOR - E || hi - lo < 2 * DOOR - E) return null;
  const box = close(plan, rect(), side);
  if ([...plan.rooms, street(plan)].some((q) => hit(q, box))) return null;
  return { type: 'room', rect: box, side, from, at: g };
}
/** No slivers of nothing between two rooms: a gap narrower than a cupboard is closed. */
function close(plan, box, side) {
  let b = { ...box };
  for (const s of SIDES) {
    if (s === { top: 'bottom', bottom: 'top', left: 'right', right: 'left' }[side]) continue;
    const W = wall(b, s),
      V = upright(s),
      gaps = plan.rooms
        .filter((q) => {
          const [lo, hi] = V ? [q.y, q.y + q.h] : [q.x, q.x + q.w];
          return lo < W.hi - E && hi > W.lo + E;
        })
        .map(
          (q) =>
            (wall(q, { top: 'bottom', bottom: 'top', left: 'right', right: 'left' }[s]).at - W.at) * out(s),
        )
        .filter((v) => v > -E);
    const gap = Math.min(...gaps);
    if (gap < E || gap > 0.9) continue;
    const n = { ...b };
    if (V) {
      n.w += gap;
      if (s === 'left') n.x -= gap;
    } else {
      n.h += gap;
      if (s === 'top') n.y -= gap;
    }
    if (![...plan.rooms, street(plan)].some((q) => hit(q, n))) b = n;
  }
  return b;
}
const doorAt = (a, b, side, at) => {
  const [x, y] = spot(a, side, at);
  return { a: a.id, b: b.id, x, y, vert: upright(side) };
};
/** Makes the pull real. */
export function commit(plan, made, kind) {
  if (made.type === 'door') {
    const same = (d) =>
      (d.a === made.door.a && d.b === made.door.b) || (d.a === made.door.b && d.b === made.door.a);
    return { ...plan, doors: [...plan.doors.filter((d) => !same(d)), made.door] };
  }
  const a = plan.rooms.find((r) => r.id === made.from),
    room = {
      id: 'r' + plan.next,
      kind: kind ?? guess(plan, made),
      from: a.id,
      side: made.side,
      ...made.rect,
    };
  return {
    ...plan,
    next: plan.next + 1,
    rooms: [...plan.rooms, room],
    doors: [...plan.doors, doorAt(a, room, made.side, made.at)],
  };
}
/** The likeliest room nobody has drawn yet, so most taps are not needed. */
export function guess(plan, made) {
  const has = (k) => plan.rooms.some((r) => r.kind === k),
    up = plan.rooms.find((r) => r.id === made.from)?.kind === 'stairs',
    long = Math.max(made.rect.w, made.rect.h) / Math.min(made.rect.w, made.rect.h) > 2.6;
  if (!has('hall') && (long || up)) return 'hall';
  const list = up ? ['ours', 'bath', 'kid'] : ['living', 'kitchen', 'ours', 'bath', 'kid'];
  if (has('mine')) list.splice(list.indexOf('ours'), 1);
  return list.find((k) => !has(k)) ?? 'other';
}
export const edit = (plan, id, change) => ({
  ...plan,
  rooms: plan.rooms.map((r) => (r.id === id ? { ...r, ...change } : r)),
});
/** Takes a room away together with everything that hung on it. */
export function remove(plan, id) {
  if (id === plan.front.room) return plan;
  const rooms = plan.rooms.filter((r) => r.id !== id),
    doors = plan.doors.filter((d) => d.a !== id && d.b !== id),
    keep = new Set([plan.front.room]);
  for (let grown = true; grown;) {
    grown = false;
    for (const d of doors)
      if (keep.has(d.a) !== keep.has(d.b)) {
        keep.add(d.a);
        keep.add(d.b);
        grown = true;
      }
  }
  const left = rooms.filter((r) => keep.has(r.id));
  return {
    ...plan,
    rooms: left.map((r) =>
      r.from && !keep.has(r.from)
        ? {
            ...r,
            from: doors
              .map((d) => (d.a === r.id ? d.b : d.b === r.id ? d.a : null))
              .find((x) => x && keep.has(x)),
          }
        : r,
    ),
    doors: doors.filter((d) => keep.has(d.a) && keep.has(d.b)),
  };
}
/** How many rooms go when this one is taken away: itself and whatever can only be entered through it. */
export const falls = (plan, id) => plan.rooms.length - remove(plan, id).rooms.length;
/** Rooms that share a wall but no door, and where that door would stand. */
export function spare(plan) {
  const list = [],
    known = (a, b) =>
      plan.doors.some((d) => (d.a === a.id && d.b === b.id) || (d.a === b.id && d.b === a.id));
  plan.rooms.forEach((a, i) =>
    plan.rooms.slice(i + 1).forEach((b) => {
      if (known(a, b) || floorOf(plan, a) !== floorOf(plan, b)) return;
      for (const side of SIDES) {
        const A = wall(a, side),
          B = wall(b, { top: 'bottom', bottom: 'top', left: 'right', right: 'left' }[side]),
          lo = Math.max(A.lo, B.lo),
          hi = Math.min(A.hi, B.hi);
        if (Math.abs(A.at - B.at) < 0.01 && hi - lo >= 2 * DOOR) list.push(doorAt(a, b, side, (lo + hi) / 2));
      }
    }),
  );
  return list;
}
/** Everything pulled out of a staircase is one floor up. */
export function floorOf(plan, r) {
  let f = plan.base,
    q = r;
  for (let k = 0; q?.from && k < 40; k++) {
    q = plan.rooms.find((x) => x.id === q.from);
    if (q?.kind === 'stairs') f++;
  }
  return f;
}

/** The stretches of a wall with nothing behind them. */
export function open(rooms, r, side) {
  const W = wall(r, side),
    O = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' }[side];
  let free = [[W.lo, W.hi]];
  for (const q of rooms) {
    if (q.id === r.id) continue;
    const B = wall(q, O);
    if (Math.abs(B.at - W.at) > 0.01) continue;
    free = free.flatMap(([a, b]) =>
      B.hi <= a + E || B.lo >= b - E
        ? [[a, b]]
        : [
            [a, B.lo],
            [B.hi, b],
          ].filter(([m, n]) => n - m > E),
    );
  }
  return free;
}
/** Tells whether a point outside the home has a way to the street, or lies in a yard with rooms all around it. */
export function sky(rooms) {
  const cuts = (at, size) => {
    const all = rooms.flatMap((r) => [r[at], r[at] + r[size]]).sort((a, b) => a - b),
      some = all.filter((v, i) => !i || v - all[i - 1] > 0.02);
    return [some[0] - 9, ...some, some.at(-1) + 9];
  };
  const X = cuts('x', 'w'),
    Y = cuts('y', 'h'),
    n = X.length - 1,
    m = Y.length - 1,
    mid = (l, i) => (l[i] + l[i + 1]) / 2,
    seen = new Set([0]),
    queue = [0];
  while (queue.length) {
    const c = queue.pop(),
      i = c % n,
      j = (c - i) / n;
    for (const [u, v] of [
      [i + 1, j],
      [i - 1, j],
      [i, j + 1],
      [i, j - 1],
    ]) {
      if (
        u < 0 ||
        v < 0 ||
        u >= n ||
        v >= m ||
        seen.has(v * n + u) ||
        rooms.some((r) => holds(r, [mid(X, u), mid(Y, v)]))
      )
        continue;
      seen.add(v * n + u);
      queue.push(v * n + u);
    }
  }
  const cell = (l, v) =>
    Math.max(
      0,
      Math.min(
        l.length - 2,
        l.findLastIndex((q) => q <= v),
      ),
    );
  return { X, Y, free: ([x, y]) => seen.has(cell(Y, y) * n + cell(X, x)) };
}
/** The stretches of a wall that look out on the street: a window anywhere else is no way out. */
export function facing(rooms, r, side, out = sky(rooms)) {
  const lines = upright(side) ? out.Y : out.X,
    list = [];
  for (const [a, b] of open(rooms, r, side)) {
    const stops = [a, ...lines.filter((v) => v > a + 0.02 && v < b - 0.02), b];
    for (let i = 1; i < stops.length; i++) {
      if (!out.free(spot(r, side, (stops[i - 1] + stops[i]) / 2, 0.03))) continue;
      if (list.length && Math.abs(list.at(-1)[1] - stops[i - 1]) < E) list.at(-1)[1] = stops[i];
      else list.push([stops[i - 1], stops[i]]);
    }
  }
  return list;
}
function outside(rooms, r, taken, need, air) {
  let best = null;
  for (const s of SIDES)
    for (const [a, b] of facing(rooms, r, s, air)) {
      let parts = [[a, b]];
      for (const t of taken)
        if (t.side === s)
          parts = parts.flatMap(([m, n]) =>
            [
              [m, Math.min(n, t.at - t.half)],
              [Math.max(m, t.at + t.half), n],
            ].filter(([u, v]) => v - u > E),
          );
      for (const [m, n] of parts)
        if (n - m >= need && (!best || n - m > best.len + 0.3))
          best = { side: s, at: (m + n) / 2, len: n - m, half: Math.min(1, (n - m) / 2 - 0.12) };
    }
  return best;
}

/** The finished home in the shape the fire logic reads: names, floors, windows on real outside walls, and who sleeps where. */
export function finish(plan) {
  const seen = {},
    count = {},
    people = [],
    air = sky(plan.rooms);
  const rooms = plan.rooms.map((r) => {
    const K = KINDS[r.kind],
      n = (seen[r.kind] = (seen[r.kind] || 0) + 1),
      taken = [],
      q = {
        id: r.id,
        kind: r.kind,
        x: r.x,
        y: r.y,
        w: r.w,
        h: r.h,
        from: r.from,
        side: r.side,
        name: n > 1 ? `${K.name} ${n}` : K.name,
        tag: (K.tag ?? K.name) + (n > 1 ? `\u00a0${n}` : ''),
        the:
          n > 1
            ? K.the.replace(
                /^(The|Your|That) /,
                (m) => `${m}${['', '', 'second', 'third', 'fourth', 'fifth'][n] ?? 'next'} `,
              )
            : K.the,
        floor: floorOf(plan, r),
        alarm: !!r.alarm,
        sleep: !!K.sleep,
      };
    if (plan.front.room === r.id) {
      q.exit = { side: plan.front.side, at: plan.front.at };
      taken.push({ ...q.exit, half: 1 });
    } else if (r.back) {
      const o = outside(plan.rooms, r, taken, 1.5, air);
      if (o) {
        q.exit = o;
        taken.push({ ...o, half: 1 });
      }
    }
    if (r.window ?? !!K.window) {
      const o = outside(plan.rooms, r, taken, 1, air);
      if (o) q.window = o;
    }
    for (const who of K.sleep ?? []) {
      const i = (count[who] = (count[who] ?? -1) + 1);
      people.push({
        id: `${r.id}-${who}`,
        name: WHO[who][i] ?? WHO[who].at(-1),
        room: r.id,
        help: HELP.has(who),
      });
    }
    return q;
  });
  const x = Math.min(...rooms.map((r) => r.x)),
    y = Math.min(...rooms.map((r) => r.y));
  return {
    x,
    y,
    w: Math.max(...rooms.map((r) => r.x + r.w)) - x,
    h: Math.max(...rooms.map((r) => r.y + r.h)) - y,
    rooms,
    doors: plan.doors,
    people,
  };
}
