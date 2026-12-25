// A home is rooms joined by doors. A fire takes one room off the plan. Everything else follows: who can still reach the way out, and who can still reach the people who need help.
// Rooms joined without a door (`open`) burn together. Worst case on purpose: a burning room counts as impassable from the first second.

/** Rooms lost when `fire` burns: the room itself and everything open to it. */
export function lost(home, fire) {
  const out = new Set([fire]),
    queue = [fire];
  while (queue.length) {
    const r = queue.pop();
    for (const d of home.doors)
      if (d.open) {
        const n = d.a === r ? d.b : d.b === r ? d.a : null;
        if (n && !out.has(n)) {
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
export const room = (home, id) => home.rooms.find((r) => r.id === id);
/** A window counts as a second way out on the ground floor, or on the next two floors with an escape ladder. */
export const windowWorks = (r) => !!r.window && (r.floor <= 1 || (r.floor <= 3 && !!r.ladder));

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
    const door = route(home, p.room, (r) => room(home, r).exit, gone);
    if (door) return { ...p, end: 'door', path: door.path, via: door.room };
    const win = route(home, p.room, (r) => windowWorks(room(home, r)), gone);
    if (win) return { ...p, end: 'window', path: win.path, via: win.room };
    return { ...p, end: route(home, p.room, (r) => !!room(home, r).window, gone) ? 'wait' : 'trapped' };
  });
}
// Being awake is a step toward getting out, so that two changes that only work together are still found one after the other.
const HARM = { asleep: 104, alone: 102, trapped: 100, wait: 12 };
export const harm = (home) =>
  home.rooms.reduce((sum, r) => sum + night(home, r.id).reduce((s, p) => s + (HARM[p.end] || 0), 0), 0);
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
      : fix.kind === 'teach'
        ? person({ help: false })
        : person({ room: fix.room });
}
const EFFORT = { alarm: 1, teach: 1.2, ladder: 1.5, move: 3 };
/** Every single change that helps this home: first those that stop leaving somebody behind, then the rest, best value first. Teaching a child or a grandparent to get out alone is only on the list for those who need help; whether they can is for the family to say. */
export function fixes(home) {
  const base = harm(home),
    all = [],
    helper = (r) => home.people.some((p) => !p.help && p.room === r.id),
    helped = (r) => home.people.some((p) => p.help && p.room === r.id);
  for (const r of home.rooms) {
    if (!r.alarm) all.push({ kind: 'alarm', room: r.id });
    if (r.window && !r.ladder && r.floor > 1 && r.floor <= 3) all.push({ kind: 'ladder', room: r.id });
  }
  for (const p of home.people) {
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
export const missing = (home) => [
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
