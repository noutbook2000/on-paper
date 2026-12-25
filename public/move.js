// Putting things where they really are. Doors to the outside and windows go to any wall that can hold them, a door between two rooms slides along their wall, and a wall can be pulled.
// A move that would close the way out, cut a room off or lay one room over another is not made: the thing stops at the last place that works.
import {
  ACROSS,
  DOOR,
  E,
  SIDES,
  STEP,
  clamp,
  edit,
  facing,
  ground,
  hit,
  leads,
  out,
  only,
  sheetOf,
  sky,
  spot,
  street,
  upright,
  wall,
} from './build.js';

const get = (plan, id) => plan.rooms.find((r) => r.id === id),
  HALF = 0.8,
  CLEAR = 1.1;

const cut = (parts, lo, hi) =>
  parts.flatMap(([a, b]) =>
    [
      [a, Math.min(b, lo)],
      [Math.max(a, hi), b],
    ].filter(([m, n]) => n - m > -E),
  );

/** Every stretch of wall where the middle of a thing may stand: { room, side, lo, hi }.
 *  front    the way out from it stays free for good, so no room may stand across it
 *  back     any other way out, number `which` or a new one: a step of free ground, and from there a way to the street
 *  window   of the room `which` */
export function places(plan, what, which) {
  const list = [],
    airs = new Map(),
    half = what === 'window' ? 0.55 : HALF,
    doors = [
      ...(what === 'front' ? [] : [plan.front]),
      ...(plan.backs ?? []).filter((b, i) => what !== 'back' || i !== which),
    ];
  for (const r of plan.rooms) {
    const sheet = sheetOf(r);
    if (
      what === 'window' ? r.id !== which : what === 'front' && sheet !== sheetOf(get(plan, plan.front.room))
    )
      continue;
    const { rooms } = only(plan, sheet);
    if (!airs.has(sheet)) airs.set(sheet, sky(rooms));
    for (const side of SIDES) {
      const W = wall(r, side),
        V = upright(side),
        dir = out(side);
      for (const [a, b] of facing(rooms, r, side, airs.get(sheet))) {
        let parts = b - a >= 2 * half ? [[a + half, b - half]] : [];
        for (const d of doors)
          if (d.room === r.id && d.side === side)
            parts = cut(
              parts,
              d.at - (what === 'window' ? 1.5 : 1.7),
              d.at + (what === 'window' ? 1.5 : 1.7),
            );
        if (what !== 'window')
          for (const q of rooms) {
            const near = (wall(q, ACROSS[side]).at - W.at) * dir;
            if (q === r || near < -E || (what === 'back' && near > STEP)) continue;
            const pad = what === 'front' ? CLEAR : HALF;
            parts = cut(parts, (V ? q.y : q.x) - pad, (V ? q.y + q.h : q.x + q.w) + pad);
          }
        for (const [lo, hi] of parts) list.push({ room: r.id, side, lo, hi });
      }
    }
  }
  return list;
}
/** The place nearest to a point, as { room, side, at, far }. */
export function nearest(plan, list, p) {
  let best = null;
  for (const { room, side, lo, hi } of list) {
    const at = clamp(Math.round((upright(side) ? p[1] : p[0]) * 10) / 10, lo, hi),
      q = spot(get(plan, room), side, at),
      far = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (!best || far < best.far) best = { room, side, at, far };
  }
  return best;
}
/** The home with that thing in its new place. */
export function put(plan, what, { room, side, at }, which, type) {
  if (what === 'front') return { ...plan, front: { room, side, at } };
  if (what === 'window') return edit(plan, room, { window: true, glass: { side, at } });
  const backs = [...(plan.backs ?? [])];
  backs[which ?? backs.length] = { room, side, at, type: type ?? backs[which]?.type ?? 'door' };
  return { ...plan, backs };
}
export const take = (plan, which) => ({ ...plan, backs: plan.backs.filter((b, i) => i !== which) });

/** The part of a wall that two rooms share, as { at, lo, hi } for the middle of a door in it. */
function shared(a, b, vert) {
  for (const side of vert ? ['left', 'right'] : ['top', 'bottom']) {
    const A = wall(a, side),
      B = wall(b, ACROSS[side]),
      lo = Math.max(A.lo, B.lo) + DOOR,
      hi = Math.min(A.hi, B.hi) - DOOR;
    if (Math.abs(A.at - B.at) < 0.01 && hi - lo > -E) return { at: A.at, lo, hi: Math.max(lo, hi) };
  }
  return null;
}
function fit(plan, d, p = [d.x, d.y]) {
  const s = shared(get(plan, d.a), get(plan, d.b), d.vert);
  if (!s) return null;
  const along = clamp(d.vert ? p[1] : p[0], s.lo, s.hi);
  return { ...d, x: d.vert ? s.at : along, y: d.vert ? along : s.at };
}
/** The door between two rooms, slid along their wall toward a point. */
export const slide = (plan, d, p) =>
  (!d.stairs &&
    fit(
      plan,
      d,
      p.map((v) => Math.round(v * 10) / 10),
    )) ||
  d;
/** Rooms nobody could get into without this door. */
export function shut(plan, door) {
  const seen = new Set([plan.front.room]);
  for (let grown = true; grown;) {
    grown = false;
    for (const d of plan.doors)
      if (d !== door && seen.has(d.a) !== seen.has(d.b)) {
        seen.add(d.a).add(d.b);
        grown = true;
      }
  }
  return plan.rooms.filter((r) => !seen.has(r.id)).map((r) => r.id);
}

/** Two rooms a hand's width apart: nobody builds that. */
const sliver = (r, q) =>
  [
    [r.x, r.w, q.x, q.w, r.y, r.h, q.y, q.h],
    [r.y, r.h, q.y, q.h, r.x, r.w, q.x, q.w],
  ].some(([a, m, b, n, c, u, d, v]) => {
    const gap = Math.max(b - a - m, a - b - n);
    return gap > E && gap < 0.9 && Math.min(c + u, d + v) - Math.max(c, d) > E;
  });
/** The home with one wall of a room moved to `to`, or null when that breaks something. Rooms that lean on the wall move with it. */
function moved(plan, id, side, to) {
  const from = wall(get(plan, id), side).at,
    sheet = sheetOf(get(plan, id)),
    level = (r) => sheetOf(r) === sheet,
    sides = new Map([[id, side]]),
    queue = [id];
  while (queue.length) {
    const r = get(plan, queue.pop()),
      s = sides.get(r.id),
      A = wall(r, s);
    for (const q of plan.rooms.filter(level)) {
      const B = wall(q, ACROSS[s]);
      if (sides.has(q.id) || Math.abs(B.at - from) > 0.01 || B.lo > A.hi - E || B.hi < A.lo + E) continue;
      sides.set(q.id, ACROSS[s]);
      queue.push(q.id);
    }
  }
  const rooms = plan.rooms.map((r) => {
    const s = sides.get(r.id);
    if (!s) return r;
    if (s === 'left') return { ...r, x: to, w: r.x + r.w - to };
    if (s === 'right') return { ...r, w: to - r.x };
    if (s === 'top') return { ...r, y: to, h: r.y + r.h - to };
    return { ...r, h: to - r.y };
  });
  if (rooms.some((r) => sides.has(r.id) && (Math.min(r.w, r.h) < 2 * DOOR - E || Math.max(r.w, r.h) > 14)))
    return null;
  if (
    rooms.some(
      (r, i) => sides.has(r.id) && rooms.some((q, k) => k !== i && level(q) && (hit(r, q) || sliver(r, q))),
    )
  )
    return null;
  const next = { ...plan, rooms },
    doors = plan.doors.map((d) => (!d.stairs && (sides.has(d.a) || sides.has(d.b)) ? fit(next, d) : d));
  if (doors.includes(null)) return null;
  const keep = (e) => {
    if (!sides.has(e.room)) return e;
    const W = wall(get(next, e.room), e.side);
    return W.hi - W.lo < 2 * HALF - E ? null : { ...e, at: clamp(e.at, W.lo + HALF, W.hi - HALF) };
  };
  next.doors = doors;
  next.front = keep(plan.front);
  if (plan.backs) next.backs = plan.backs.map(keep);
  if (!next.front || next.backs?.includes(null)) return null;
  const here = only(next, sheet),
    ways = [
      ...(here.front ? [street(here, CLEAR - 0.05)] : []),
      ...here.backs.map((b) => ground(here, b, HALF - 0.05, STEP - 0.05)),
    ];
  if (here.rooms.some((r) => ways.some((w) => hit(r, w)))) return null;
  return leads(here) ? next : null;
}
/** Pulls a wall toward `to` and stops where it has to. Walls like to line up with other walls. */
export function shift(plan, id, side, to) {
  const V = upright(side),
    from = wall(get(plan, id), side).at,
    lines = only(plan, sheetOf(get(plan, id))).rooms.flatMap((r) =>
      V ? [r.x, r.x + r.w] : [r.y, r.y + r.h],
    ),
    close = lines
      .filter((v) => Math.abs(v - to) < 0.4)
      .sort((a, b) => Math.abs(a - to) - Math.abs(b - to))[0],
    goal = close ?? Math.round(to * 4) / 4,
    way = Math.sign(goal - from),
    stops = [goal, ...lines.filter((v) => (v - from) * way > E && (goal - v) * way > E)];
  for (let v = Math.round(goal * 4) / 4; (v - from) * way > E; v -= way / 4)
    if ((goal - v) * way >= -E) stops.push(v);
  for (const v of stops.sort((a, b) => (b - a) * way)) {
    if (Math.abs(v - from) < E) break;
    const next = moved(plan, id, side, v);
    if (next) return next;
  }
  return plan;
}
