// A home is rooms joined by doors. A fire takes one room off the plan. Everything else follows: who can still reach the way out, and who can still reach the people who need help.
// Rooms joined without a door (`open`) burn together. Worst case on purpose: a burning room counts as impassable from the first second.

export const room = (home, id) => home.rooms.find((r) => r.id === id);
/** Rooms lost when `fire` burns: the room itself and everything open to it. Smoke also climbs open stairs, but does not come down them. */
export function lost(home, fire) {
  const out = new Set([fire]),
    queue = [fire];
  while (queue.length) {
    const r = queue.pop();
    for (const d of home.doors)
      if (d.open || d.stairs) {
        const n = d.a === r ? d.b : d.b === r ? d.a : null;
        if (n && !out.has(n) && (d.open || room(home, n).floor > room(home, r).floor)) {
          out.add(n);
          queue.push(n);
        }
      }
  }
  return out;
}
/** The way from one room to any room that `ok` accepts, as a list of doors; null when there is none. */
export function route(home, from, ok, gone = new Set()) {
  if (gone.has(from)) return null;
  const back = new Map([[from, null]]),
    queue = [from];
  while (queue.length) {
    const r = queue.shift();
    if (ok(r)) {
      const path = [];
      for (let x = r; back.get(x); x = back.get(x).room) path.unshift(back.get(x).door);
      return { room: r, path };
    }
    for (const d of home.doors) {
      const n = d.a === r ? d.b : d.b === r ? d.a : null;
      if (n && !gone.has(n) && !back.has(n)) {
        back.set(n, { room: r, door: d });
        queue.push(n);
      }
    }
  }
  return null;
}
/** A window counts as a second way out on the ground floor, or on the next two floors with an escape ladder. */
export const windowWorks = (r) => (!!r.window && r.floor <= 1) || (!!look(r) && r.floor <= 3 && !!r.ladder);
/** Every window of a room; the first one is the way out. */
export const panes = (r) => r.windows ?? (r.window ? [r.window] : []);
/** Where somebody who cannot get out can be seen and heard: a balcony, or a window. */
export const look = (r) => r.balcony ?? r.window;

/** The doors of a room that lead outside, and which of them to take: a door first, then a fire escape or a low balcony. */
export const exits = (r) => r.exits ?? (r.exit ? [r.exit] : []);
const WALK = (e) => !e.back || e.back === 'door',
  CLIMB = () => true;
/** The way out from a room: the doors to pass, the last room and the `gate` in its wall. Null when there is none. */
export function wayOut(home, from, gone) {
  for (const by of [WALK, CLIMB]) {
    const way = route(home, from, (r) => exits(room(home, r)).some(by), gone);
    if (way) return { path: way.path, via: way.room, gate: exits(room(home, way.room)).find(by) };
  }
  return null;
}
/** The way to a window that works, or null. */
export function wayDown(home, from, gone) {
  const way = route(home, from, (r) => windowWorks(room(home, r)), gone),
    r = way && room(home, way.room);
  return way && { path: way.path, via: way.room, gate: r.floor <= 1 && r.window ? r.window : look(r) };
}

/** Does an alarm ring for a fire that has taken these rooms? One inside it does. One elsewhere does only on the same floor or higher: smoke goes up. */
const rings = (home, fire, gone) =>
  home.rooms.some((r) => r.alarm && (gone.has(r.id) || r.floor >= room(home, fire).floor));

/** From worst to bad. The first three leave somebody behind. */
export const ENDS = ['alone', 'trapped', 'asleep', 'wait'],
  BEHIND = new Set(ENDS.slice(0, 3));

/** What happens to every sleeper when `fire` burns:
 *  door, window   they get out that way
 *  run, fetch     the fire is in their room and an alarm rings: run, or be carried, at the first beep
 *  wait           no way out: shut the door and signal from the window
 *  trapped        no way out and no window
 *  asleep         nothing wakes them (`why`: no alarm in the room, in the home, or only below the fire)
 *  alone          they need help and nobody can get to them */
export function night(home, fire) {
  if (home.work) return day(home, fire);
  const gone = lost(home, fire),
    inside = [...gone].some((id) => room(home, id).alarm),
    heard = rings(home, fire, gone),
    any = home.rooms.some((r) => r.alarm),
    helpers = home.people.filter((p) => !p.help);
  /** A helper in the burning room gets out of it only if the alarm there rings. */
  const reaches = (h, to) => {
    if (!gone.has(h.room)) return !!route(home, h.room, (r) => r === to, gone);
    if (!inside) return false;
    const rest = new Set(gone);
    rest.delete(h.room);
    return !!route(home, h.room, (r) => r === to, rest);
  };
  return home.people.map((p) => {
    if (gone.has(p.room))
      return !inside
        ? { ...p, end: 'asleep', why: 'room' }
        : !p.help
          ? { ...p, end: 'run' }
          : { ...p, end: helpers.length ? 'fetch' : 'alone' };
    if (!heard) return { ...p, end: 'asleep', why: any ? 'below' : 'home' };
    if (p.help && !helpers.some((h) => reaches(h, p.room))) return { ...p, end: 'alone' };
    return leave(home, p, gone);
  });
}
function leave(home, p, gone) {
  const door = wayOut(home, p.room, gone);
  if (door) return { ...p, end: 'door', ...door };
  const win = wayDown(home, p.room, gone);
  if (win) return { ...p, end: 'window', ...win };
  return { ...p, end: route(home, p.room, (r) => !!look(room(home, r)), gone) ? 'wait' : 'trapped' };
}
/** The same where people work. Everybody is awake, so whoever is in the burning room sees it and runs. The others have to be told: by an alarm they can hear in that room, or by somebody whose job it is to check it. */
function day(home, fire) {
  const gone = lost(home, fire),
    any = home.rooms.some((r) => r.alarm);
  return home.people.map((p) => {
    const r = room(home, p.room);
    if (p.room === fire) return { ...p, end: 'run' };
    if (!r.alarm && !r.check) return { ...p, end: 'asleep', why: any ? 'deaf' : 'none' };
    return gone.has(p.room) ? { ...p, end: 'run' } : leave(home, p, gone);
  });
}
// Being awake is a step toward getting out, so that two changes that only work together are still found one after the other.
const HARM = { asleep: 104, alone: 102, trapped: 100, wait: 12 };
/** A locked way out is worth opening even where nobody needs it yet. */
export const harm = (home) =>
  home.rooms.reduce(
    (sum, r) => sum + (r.shut?.length ?? 0) + night(home, r.id).reduce((s, p) => s + (HARM[p.end] || 0), 0),
    0,
  );
/** Rooms where a fire leaves somebody behind. */
export const deadly = (home) =>
  home.rooms.filter((r) => night(home, r.id).some((p) => BEHIND.has(p.end))).map((r) => r.id);

/** The home after one change. */
export function mend(home, fix) {
  const rooms = (change) => ({
      ...home,
      rooms: home.rooms.map((r) => (r.id === fix.room ? { ...r, ...change } : r)),
    }),
    person = (change) => ({
      ...home,
      people: home.people.map((p) => (p.id === fix.person ? { ...p, ...change } : p)),
    });
  return fix.kind === 'alarm'
    ? rooms({ alarm: true })
    : fix.kind === 'ladder'
      ? rooms({ ladder: true })
      : fix.kind === 'check'
        ? rooms({ check: true })
        : fix.kind === 'unlock'
          ? { ...home, rooms: home.rooms.map((r) => (r.id === fix.room ? unlocked(r) : r)) }
          : fix.kind === 'teach'
            ? person({ help: false })
            : person({ room: fix.room });
}
/** The room with its first locked door open. */
function unlocked(r) {
  const [first, ...rest] = r.shut ?? [];
  if (!first) return r;
  const { shut, ...gate } = first,
    all = [...exits(r), gate];
  return { ...r, shut: rest.length ? rest : undefined, exits: all, exit: all[0] };
}
const EFFORT = { unlock: 0.8, alarm: 1, teach: 1.2, check: 1.3, ladder: 1.5, move: 3 };
/** Every single change that helps this home: first those that stop leaving somebody behind, then the rest, best value first. Teaching a child or a grandparent to get out alone is only on the list for those who need help; whether they can is for the family to say. */
export function fixes(home) {
  const base = harm(home),
    all = [],
    helper = (r) => home.people.some((p) => !p.help && p.room === r.id),
    helped = (r) => home.people.some((p) => p.help && p.room === r.id);
  for (const r of home.rooms) {
    if (home.work) {
      if (r.shut?.length) all.push({ kind: 'unlock', room: r.id });
      if (!r.alarm && !r.check) all.push({ kind: 'alarm', room: r.id }, { kind: 'check', room: r.id });
      continue;
    }
    if (!r.alarm) all.push({ kind: 'alarm', room: r.id });
    if (look(r) && !r.ladder && r.floor > 1 && r.floor <= 3) all.push({ kind: 'ladder', room: r.id });
  }
  for (const p of home.work ? [] : home.people) {
    const own = room(home, p.room);
    if (p.help) all.push({ kind: 'teach', person: p.id, room: p.room });
    for (const r of home.rooms)
      if (
        r !== own &&
        ((r.sleep && (p.help ? helper(r) : helped(r))) ||
          (!own.window && r.window && (r.sleep || r.kind === 'living')))
      )
        all.push({ kind: 'move', person: p.id, room: r.id });
  }
  const behind = (h) =>
      h.rooms.reduce((n, r) => n + night(h, r.id).filter((p) => BEHIND.has(p.end)).length, 0),
    now = behind(home);
  return all
    .map((f) => {
      const next = mend(home, f),
        gain = base - harm(next);
      return { ...f, gain, value: gain / EFFORT[f.kind], saves: now - behind(next) };
    })
    .filter((f) => f.gain > 0)
    .sort((a, b) => (b.saves > 0) - (a.saves > 0) || b.value - a.value);
}
/** What the fire services ask of every home, whatever burns: alarms in each bedroom and on each floor, two ways out of each bedroom. */
export const missing = (home) =>
  home.work
    ? []
    : [
        ...home.rooms
          .filter((r) => home.people.some((p) => p.room === r.id))
          .flatMap((r) => [
            ...(r.alarm ? [] : [{ rule: 'alarm', room: r.id }]),
            ...(windowWorks(r) || r.exit ? [] : [{ rule: 'second way', room: r.id }]),
          ]),
        ...[...new Set(home.rooms.map((r) => r.floor))]
          .filter((f) => !home.rooms.some((r) => r.floor === f && r.alarm))
          .map((floor) => ({ rule: 'floor', floor })),
      ];
