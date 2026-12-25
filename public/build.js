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
  flight: { name: 'Stairs', the: 'The staircase', ask: 'the staircase' },
  other: { name: 'Another room', the: 'That room', ask: 'another room', window: true },
};
/** Rooms where people work. Nobody sleeps here, so in every room somebody may be up and about; `on` is how you say where they are. */
export const WORK = {
  shop: { name: 'Shop floor', the: 'The shop floor', ask: 'the shop floor', on: 'on' },
  dining: { name: 'Dining room', the: 'The dining room', ask: 'the dining room' },
  desk: { name: 'Reception', the: 'The reception', ask: 'the reception', on: 'at' },
  galley: { name: 'Kitchen', the: 'The kitchen', ask: 'the kitchen', on: 'in' },
  store: { name: 'Storeroom', the: 'The storeroom', ask: 'the storeroom' },
  rest: { name: 'Restroom', the: 'The restroom', ask: 'a restroom' },
  office: { name: 'Office', the: 'The office', ask: 'an office', window: true },
  meet: { name: 'Meeting room', the: 'The meeting room', ask: 'a meeting room', window: true },
  staff: { name: 'Staff room', the: 'The staff room', ask: 'the staff room', window: true },
  way: { name: 'Hallway', the: 'The hallway', ask: 'a hallway', empty: true },
  flight: { ...KINDS.flight, empty: true },
  space: { name: 'Another room', the: 'That room', ask: 'another room', window: true },
};
/** What each kind of place usually has, the room behind the front door first. */
export const PLACES = {
  shop: { name: 'A shop', of: 'shop', rooms: ['shop', 'store', 'rest', 'office', 'staff'] },
  cafe: { name: 'A café or restaurant', of: 'café', rooms: ['dining', 'galley', 'store', 'rest', 'office'] },
  office: { name: 'An office', of: 'office', rooms: ['desk', 'office', 'meet', 'galley', 'rest'] },
};
const kindOf = (k) => KINDS[k] ?? WORK[k];
const WHO = {
    you: ['You', 'another adult', 'one more adult'],
    partner: ['your partner', 'another partner'],
    child: ['your child', 'your second child', 'your third child', 'your fourth child'],
    elder: ['the grandparent', 'the second grandparent'],
    adult: ['the other adult', 'one more adult', 'another adult'],
  },
  HELP = new Set(['child', 'elder']);
export const SIDES = ['top', 'right', 'bottom', 'left'],
  ACROSS = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' },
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
export const E = 1e-6,
  DOOR = 0.7,
  clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
  hit = (a, b) => a.x < b.x + b.w - E && b.x < a.x + a.w - E && a.y < b.y + b.h - E && b.y < a.y + a.h - E,
  holds = (r, [x, y]) => x > r.x + E && x < r.x + r.w - E && y > r.y + E && y < r.y + r.h - E;

export const MOST = 18;
export const STOREY = { [-1]: 'Downstairs', 1: 'Upstairs', 2: 'Top floor' };
/** A home starts with its hall, a place of work (`work`: which one) with the room its visitors see. */
export const start = (work) => ({
  ...(work && { work }),
  rooms: [
    work
      ? { id: 'r1', kind: PLACES[work].rooms[0], x: 0, y: 0, w: 5, h: 4 }
      : { id: 'r1', kind: 'hall', x: 0, y: 0, w: 4, h: 3 },
  ],
  doors: [],
  front: { room: 'r1', side: 'bottom', at: work ? 2.5 : 2 },
  base: 1,
  next: 2,
});
/** Every floor is a sheet of its own: 0 is the first one drawn, 1 the one above it. Sheets lie side by side on the table and never touch. */
export const sheetOf = (r) => r.sheet ?? 0;
/** The home as if only that sheet existed. */
export function only(plan, sheet) {
  const here = (id) => plan.rooms.some((r) => r.id === id && sheetOf(r) === sheet);
  return {
    ...plan,
    rooms: plan.rooms.filter((r) => sheetOf(r) === sheet),
    front: here(plan.front.room) ? plan.front : null,
    backs: (plan.backs ?? []).filter((b) => here(b.room)),
  };
}
/** The ground in front of a door that leads outside, `half` to each side and `deep` away from the wall. */
export function ground(plan, { room, side, at }, half, deep) {
  const r = plan.rooms.find((q) => q.id === room),
    [a, b] = spot(r, side, at - half),
    [c, d] = spot(r, side, at + half, deep);
  return { x: Math.min(a, c), y: Math.min(b, d), w: Math.abs(c - a), h: Math.abs(d - b) };
}
/** The way to the front door: from the threshold straight out, without end. A home may stand on both sides of it, never across it. */
export const street = (plan, half = 2) => ground(plan, plan.front, half, 500);
/** Everything on this sheet that a new room has to keep off: the other rooms, the way to the front door, the step behind each back door. */
const kept = (here) => [
  ...here.rooms,
  ...(here.front ? [street(here)] : []),
  ...here.backs.map((b) => ground(here, b, 1, STEP)),
];
export const STEP = 1.4;
/** Whether every back door on this sheet leads outside, and not into a yard with rooms all around it. */
export function leads(here) {
  if (!here.backs.length) return true;
  const air = sky(here.rooms);
  return here.backs.every(({ room, side, at }) =>
    air.free(
      spot(
        here.rooms.find((r) => r.id === room),
        side,
        at,
        NEAR,
      ),
    ),
  );
}
/** Rooms that stand across the way in. Only homes drawn before that was forbidden have any. */
export function across(plan) {
  const { sheet = 0 } = plan.rooms.find((r) => r.id === plan.front.room);
  return plan.rooms.filter((r) => sheetOf(r) === sheet && hit(r, street(plan, 0.8))).map((r) => r.id);
}

/** What a drag from `p0` (inside `from`) to `p` would make right now: a new room, a door into a room that is already there, or nothing. */
export function pull(plan, from, p0, p) {
  const a = plan.rooms.find((r) => r.id === from);
  if (!a || holds(a, p)) return null;
  const full = plan.rooms.length >= MOST,
    here = only(plan, sheetOf(a));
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
  const by = here.rooms.find((r) => r !== a && holds(r, spot(a, side, g, 0.2)));
  if (by) {
    const B = wall(by, side),
      face = wall(by, ACROSS[side]);
    if (Math.abs(face.at - W.at) > 0.01) return null;
    const lo = Math.max(W.lo, B.lo) + DOOR,
      hi = Math.min(W.hi, B.hi) - DOOR;
    if (hi < lo || floorOf(plan, a) !== floorOf(plan, by)) return null;
    return { type: 'door', door: doorAt(a, by, side, clamp(g, lo, hi)) };
  }
  if (full) return null;
  const lines = here.rooms.flatMap((r) => (V ? [r.y, r.y + r.h] : [r.x, r.x + r.w])),
    deep = here.rooms.flatMap((r) => (V ? [r.x, r.x + r.w] : [r.y, r.y + r.h])).map((v) => (v - W.at) * dir),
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
      o = kept(here).find((q) => hit(q, r));
    if (!o) break;
    const ol = V ? o.y : o.x,
      oh = ol + (V ? o.h : o.w);
    if (oh <= g - DOOR + E) lo = oh;
    else if (ol >= g + DOOR - E) hi = ol;
    else depth = Math.min(...[V ? o.x : o.y, V ? o.x + o.w : o.y + o.h].map((v) => (v - W.at) * dir));
    if (depth < 2 * DOOR - E) return null;
  }
  if (depth < 2 * DOOR - E || hi - lo < 2 * DOOR - E) return null;
  const box = close(here, rect(), side);
  if (kept(here).some((q) => hit(q, box))) return null;
  if (!leads({ ...here, rooms: [...here.rooms, box] })) return null;
  return { type: 'room', rect: box, side, from, at: g };
}
/** No slivers of nothing between two rooms: a gap narrower than a cupboard is closed. */
function close(here, box, side) {
  let b = { ...box };
  for (const s of SIDES) {
    if (s === ACROSS[side]) continue;
    const W = wall(b, s),
      V = upright(s),
      gaps = here.rooms
        .filter((q) => {
          const [lo, hi] = V ? [q.y, q.y + q.h] : [q.x, q.x + q.w];
          return lo < W.hi - E && hi > W.lo + E;
        })
        .map((q) => (wall(q, ACROSS[s]).at - W.at) * out(s))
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
    if (!kept(here).some((q) => hit(q, n))) b = n;
  }
  return b;
}
const doorAt = (a, b, side, at) => {
  const [x, y] = spot(a, side, at);
  return { a: a.id, b: b.id, x, y, vert: upright(side) };
};
/** Is this a door between these two rooms? */
export const joins = (d, a, b) => !d.stairs && ((d.a === a && d.b === b) || (d.a === b && d.b === a));
/** Makes the pull real. */
export function commit(plan, made, kind) {
  if (made.type === 'door') {
    // the finger went through this wall: of the doors that are in it already, the nearest one moves there
    const n = made.door,
      far = (d) => Math.hypot(d.x - n.x, d.y - n.y),
      old = plan.doors.filter((d) => joins(d, n.a, n.b)).sort((a, b) => far(a) - far(b))[0];
    return { ...plan, doors: [...plan.doors.filter((d) => d !== old), n] };
  }
  const a = plan.rooms.find((r) => r.id === made.from),
    room = {
      id: 'r' + plan.next,
      kind: kind ?? guess(plan, made),
      from: a.id,
      side: made.side,
      ...(a.sheet && { sheet: a.sheet }),
      ...made.rect,
    };
  return {
    ...plan,
    next: plan.next + 1,
    rooms: [...plan.rooms, room],
    doors: [...plan.doors, doorAt(a, room, made.side, made.at)],
  };
}
const GAP = 3;
/** Another floor on a sheet of its own, joined by stairs to the room `id`. `step` is 1 for up and -1 for down. */
export function storey(plan, id, step) {
  const from = plan.rooms.find((r) => r.id === id),
    sheet = sheetOf(from) + step;
  if (!STOREY[sheet] || plan.rooms.length >= MOST || plan.rooms.some((r) => sheetOf(r) === sheet))
    return null;
  const room = {
    id: 'r' + plan.next,
    kind: plan.work ? 'way' : 'hall',
    sheet,
    x: from.x + from.w / 2 - 2,
    y: from.y,
    w: 4,
    h: 3,
  };
  return spread({
    ...plan,
    next: plan.next + 1,
    rooms: [...plan.rooms, room],
    doors: [...plan.doors, { a: id, b: room.id, stairs: true }],
  });
}
const bounds = (rooms) => [
  Math.min(...rooms.map((r) => r.x)),
  Math.min(...rooms.map((r) => r.y)),
  Math.max(...rooms.map((r) => r.x + r.w)),
  Math.max(...rooms.map((r) => r.y + r.h)),
];
/** Lays the sheets next to each other: behind the first one if it is wide, beside it if it is deep, and never in front of the front door. A sheet only moves when it has to. */
export function spread(plan) {
  const sheets = [1, 2, -1].filter((k) => plan.rooms.some((r) => sheetOf(r) === k));
  if (!sheets.length) return plan;
  const first = bounds(only(plan, 0).rooms),
    wide = first[2] - first[0] >= first[3] - first[1],
    away = plan.front.side,
    ways = (wide ? ['top', 'bottom', 'right', 'left'] : ['right', 'left', 'top', 'bottom']).filter(
      (s) => s !== away,
    ),
    lay = { ...plan.lay };
  let next = plan;
  const done = [first];
  for (const k of sheets) {
    const box = bounds(only(next, k).rooms),
      side =
        lay[k] && lay[k] !== away && !sheets.some((q) => q !== k && lay[q] === lay[k] && k !== 2)
          ? lay[k]
          : ways.find((s) => !sheets.some((q) => q !== k && lay[q] === s)),
      V = upright(side),
      dir = out(side),
      far = done.map((d) => (dir > 0 ? (V ? d[2] : d[3]) : V ? d[0] : d[1])),
      edge = (dir > 0 ? Math.max(...far) : Math.min(...far)) + dir * GAP,
      near = V ? (dir > 0 ? box[0] : box[2]) : dir > 0 ? box[1] : box[3],
      // across the way it only has to stay level with the first sheet
      [lo, hi, a, b] = V ? [box[1], box[3], first[1], first[3]] : [box[0], box[2], first[0], first[2]],
      drift = Math.round((a + b - lo - hi) * 1) / 2,
      off = Math.abs(drift) > Math.abs(b - a - hi + lo) / 2 + 0.5 ? drift : 0;
    lay[k] = side;
    const [dx, dy] = V ? [edge - near, off] : [off, edge - near];
    next = carry(next, k, dx, dy);
    done.push([box[0] + dx, box[1] + dy, box[2] + dx, box[3] + dy]);
  }
  return { ...next, lay };
}
/** The home with one sheet pushed over the table. */
function carry(plan, sheet, dx, dy) {
  if (Math.abs(dx) < E && Math.abs(dy) < E) return plan;
  const on = new Set(plan.rooms.filter((r) => sheetOf(r) === sheet).map((r) => r.id)),
    along = (e) => ({ ...e, at: e.at + (upright(e.side) ? dy : dx) });
  return {
    ...plan,
    rooms: plan.rooms.map((r) =>
      on.has(r.id)
        ? { ...r, x: r.x + dx, y: r.y + dy, ...(r.glass && { glass: [r.glass].flat().map(along) }) }
        : r,
    ),
    doors: plan.doors.map((d) => (!d.stairs && on.has(d.a) ? { ...d, x: d.x + dx, y: d.y + dy } : d)),
    front: on.has(plan.front.room) ? along(plan.front) : plan.front,
    ...(plan.backs && { backs: plan.backs.map((b) => (on.has(b.room) ? along(b) : b)) }),
  };
}
/** The likeliest room nobody has drawn yet, so most taps are not needed. */
export function guess(plan, made) {
  const has = (k) => plan.rooms.some((r) => r.kind === k),
    up = plan.rooms.find((r) => r.id === made.from)?.kind === 'stairs',
    long = Math.max(made.rect.w, made.rect.h) / Math.min(made.rect.w, made.rect.h) > 2.6;
  if (plan.work) {
    if (plan.rooms.length > 2 && long && !has('way')) return 'way';
    return PLACES[plan.work].rooms.find((k) => !has(k)) ?? 'space';
  }
  if (!has('hall') && (long || up)) return 'hall';
  const list =
    up || plan.rooms.find((r) => r.id === made.from)?.sheet
      ? ['ours', 'bath', 'kid']
      : ['living', 'kitchen', 'ours', 'bath', 'kid'];
  if (has('mine')) list.splice(list.indexOf('ours'), 1);
  return list.find((k) => !has(k)) ?? 'other';
}
export const edit = (plan, id, change) => ({
  ...plan,
  rooms: plan.rooms.map((r) => (r.id === id ? { ...r, ...change } : r)),
});
/** Takes a room away together with everything that hung on it. The room behind the front door stays. */
export function remove(plan, id) {
  if (id === plan.front.room) return plan;
  const doors = plan.doors.filter((d) => d.a !== id && d.b !== id),
    keep = new Set([plan.front.room]);
  for (let grown = true; grown;) {
    grown = false;
    for (const d of doors)
      if (keep.has(d.a) !== keep.has(d.b)) {
        keep.add(d.a).add(d.b);
        grown = true;
      }
  }
  return {
    ...plan,
    // a room's floor comes from the rooms it was unfolded from: where that chain is cut, the floor is written down
    rooms: plan.rooms
      .filter((r) => keep.has(r.id))
      .map((r) =>
        r.from && !keep.has(r.from) ? { ...r, from: undefined, up: rise(plan, r) - sheetOf(r) } : r,
      ),
    doors: doors.filter((d) => keep.has(d.a) && keep.has(d.b)),
    ...(plan.backs && { backs: plan.backs.filter((b) => keep.has(b.room)) }),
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
          B = wall(b, ACROSS[side]),
          lo = Math.max(A.lo, B.lo),
          hi = Math.min(A.hi, B.hi);
        if (Math.abs(A.at - B.at) < 0.01 && hi - lo >= 2 * DOOR) list.push(doorAt(a, b, side, (lo + hi) / 2));
      }
    }),
  );
  return list;
}
/** How many staircases lie between a room and the first one. Everything pulled out of a staircase is one floor up. */
export function rise(plan, r) {
  let n = sheetOf(r) + (r.up ?? 0);
  for (let q = r, k = 0; q?.from && k < 40; k++) {
    q = plan.rooms.find((x) => x.id === q.from);
    n += (q?.kind === 'stairs' ? 1 : 0) + (q?.up ?? 0);
  }
  return n;
}
/** `base` is the floor of the front door, wherever it stands. */
export const floorOf = (plan, r) =>
  plan.base +
  rise(plan, r) -
  rise(
    plan,
    plan.rooms.find((q) => q.id === plan.front.room),
  );

/** The stretches of a wall with nothing behind them. */
export function open(rooms, r, side) {
  const W = wall(r, side),
    O = ACROSS[side];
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
const THICK = 0.25;
export const NEAR = THICK + 0.05;
/** Tells whether a point outside the home has a way to the street, or lies in a yard with rooms all around it. */
export function sky(all) {
  // a gap nobody can squeeze through is no way to the street: every room counts a hand and a half wider than it is
  const rooms = all.map((r) => ({ x: r.x - THICK, y: r.y - THICK, w: r.w + 2 * THICK, h: r.h + 2 * THICK }));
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
    const stops = [a, ...lines.filter((v) => v > a + 0.02 && v < b - 0.02), b],
      here = [];
    for (let i = 1; i < stops.length; i++) {
      if (!out.free(spot(r, side, (stops[i - 1] + stops[i]) / 2, NEAR))) continue;
      if (here.length && Math.abs(here.at(-1)[1] - stops[i - 1]) < E) here.at(-1)[1] = stops[i];
      else here.push([stops[i - 1], stops[i]]);
    }
    // a wall runs into the corner, even where the neighbor stands a hand wider
    for (const s of here) {
      if (s[0] - a < NEAR) s[0] = a;
      if (b - s[1] < NEAR) s[1] = b;
    }
    list.push(...here);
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

/** The window where somebody put it, if there is still a wall to the street for it. Two in one wall share the space between them. */
function glazed(rooms, r, { side, at }, taken, air, others = []) {
  const [a, b] = facing(rooms, r, side, air).find(([m, n]) => at > m && at < n) ?? [0, 0],
    near = [
      ...taken.filter((t) => t.side === side).map((t) => [t.at, t.half]),
      ...others.filter((t) => t.side === side).map((t) => [t.at, Math.abs(t.at - at) / 2]),
    ],
    lo = Math.max(a, ...near.filter(([v]) => v < at).map(([v, w]) => v + w)),
    hi = Math.min(b, ...near.filter(([v]) => v >= at).map(([v, w]) => v - w)),
    half = Math.min(1, at - lo - 0.12, hi - at - 0.12);
  return half >= 0.38 ? { side, at, len: hi - lo, half } : null;
}
/** The finished home in the shape the fire logic reads: names, floors, windows on real outside walls, and who sleeps where. */
export function finish(plan) {
  const seen = {},
    count = {},
    people = [],
    floors = new Map();
  for (const r of plan.rooms)
    if (!floors.has(sheetOf(r))) {
      const { rooms } = only(plan, sheetOf(r));
      floors.set(sheetOf(r), { rooms, air: sky(rooms) });
    }
  const rooms = plan.rooms.map((r) => {
    const K = kindOf(r.kind),
      high = K.sleep ? '' : (STOREY[sheetOf(r)] ?? ''),
      n = (seen[r.kind + high] = (seen[r.kind + high] || 0) + 1),
      own = high ? `${high} ${K.name.toLowerCase()}` : K.name,
      the = high ? `The ${high.toLowerCase()} ${K.name.toLowerCase()}` : K.the,
      { rooms: near, air } = floors.get(sheetOf(r)),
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
        ...(r.sheet && { sheet: r.sheet }),
        name: n > 1 ? `${own} ${n}` : own,
        tag: (K.tag ?? own) + (n > 1 ? `\u00a0${n}` : ''),
        the:
          n > 1
            ? the.replace(
                /^(The|Your|That) /,
                (m) => `${m}${['', '', 'second', 'third', 'fourth', 'fifth'][n] ?? 'next'} `,
              )
            : the,
        floor: floorOf(plan, r),
        alarm: !!r.alarm,
        sleep: !!K.sleep,
      };
    const ways = [
        ...(plan.front.room === r.id ? [{ side: plan.front.side, at: plan.front.at }] : []),
        ...(plan.backs ?? [])
          .filter((b) => b.room === r.id)
          .map(({ side, at, type = 'door', shut }) => ({ side, at, back: type, ...(shut && { shut }) })),
      ],
      // from a balcony on the ground floor you step onto the street; from a higher one you can only call
      out = (e) => !e.shut && (e.back !== 'balcony' || q.floor <= 1);
    taken.push(...ways.map((e) => ({ ...e, half: 1 })));
    q.exits = ways.filter(out);
    if (q.exits.length) q.exit = q.exits[0];
    // a locked door is on the plan, but nobody gets out through it; a high balcony is a place to be seen
    const shut = ways.filter((e) => e.shut),
      balcony = ways.find((e) => e.back === 'balcony' && !out(e));
    if (shut.length) q.shut = shut;
    if (balcony) q.balcony = balcony;
    if (r.window ?? (!!K.window && sheetOf(r) >= 0)) {
      const put = [r.glass ?? []].flat(),
        all = put
          .map((g) =>
            glazed(
              near,
              r,
              g,
              taken,
              air,
              put.filter((o) => o !== g),
            ),
          )
          .filter(Boolean),
        first = all[0] ?? outside(near, r, taken, 1, air);
      // for a way out any window will do; the others are there to be drawn
      if (first) q.window = first;
      if (all.length > 1) q.windows = all;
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
    if (plan.work && !K.empty)
      people.push({
        id: r.id,
        name: `whoever is ${K.on ?? 'in'} ${q.the[0].toLowerCase()}${q.the.slice(1)}`,
        tag: q.name,
        room: r.id,
        help: false,
      });
    if (r.check) q.check = true;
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
    ...(plan.work && { work: plan.work }),
  };
}

/** The same home with its floors laid out as large as they fit into a frame, `asp` times as wide as it is high.
 * Higher floors come above lower ones, or to the right of them. `gain`: how much larger it has to get to be worth a change. */
export function arrange(home, { asp, gap = 1.8, gain = 1 }) {
  const floors = [...new Set(home.rooms.map(sheetOf))].sort((a, b) => a - b);
  if (floors.length < 2) return home;
  const box = new Map(floors.map((k) => [k, bounds(home.rooms.filter((q) => sheetOf(q) === k))])),
    wide = (k) => box.get(k)[2] - box.get(k)[0],
    high = (k) => box.get(k)[3] - box.get(k)[1],
    fits = (w, h) => Math.min(asp / w, 1 / h);
  let best = null;
  // every way to cut the list of floors into rows
  for (let cuts = 0; cuts < 1 << (floors.length - 1); cuts++) {
    const rows = [[]];
    floors.forEach((k, i) => {
      if (i && cuts & (1 << (i - 1))) rows.push([]);
      rows.at(-1).push(k);
    });
    const w = Math.max(...rows.map((r) => r.reduce((sum, k) => sum + wide(k), gap * (r.length - 1)))),
      h = rows.reduce((sum, r) => sum + Math.max(...r.map(high)), gap * (rows.length - 1)),
      k = fits(w, h);
    if (!best || k > best.k + 1e-9) best = { k, rows, w };
  }
  const all = bounds(home.rooms);
  if (best.k < fits(all[2] - all[0], all[3] - all[1]) * gain) return home;
  const by = new Map();
  let y = 0;
  for (const r of best.rows) {
    let x = (best.w - r.reduce((sum, k) => sum + wide(k), gap * (r.length - 1))) / 2;
    for (const k of r) {
      by.set(k, [x - box.get(k)[0], y - box.get(k)[3]]);
      x += wide(k) + gap;
    }
    y -= Math.max(...r.map(high)) + gap;
  }
  const move = (r, e) => e && { ...e, at: e.at + by.get(sheetOf(r))[upright(e.side) ? 1 : 0] },
    rooms = home.rooms.map((r) => {
      const [dx, dy] = by.get(sheetOf(r)),
        ways = r.exits?.map((e) => move(r, e));
      return {
        ...r,
        x: r.x + dx,
        y: r.y + dy,
        window: move(r, r.window),
        windows: r.windows?.map((e) => move(r, e)),
        balcony: move(r, r.balcony),
        shut: r.shut?.map((e) => move(r, e)),
        exits: ways,
        exit: ways?.[0],
      };
    }),
    [left, top, right, bottom] = bounds(rooms);
  return {
    ...home,
    x: left,
    y: top,
    w: right - left,
    h: bottom - top,
    rooms,
    doors: home.doors.map((d) => {
      if (d.stairs) return d;
      const [dx, dy] = by.get(sheetOf(home.rooms.find((r) => r.id === d.a)));
      return { ...d, x: d.x + dx, y: d.y + dy };
    }),
  };
}
