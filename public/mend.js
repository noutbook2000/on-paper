// The words of the mending screen, and the things you carry onto the plan.
import { deadly, night, room, windowWorks, missing } from './core.js';
export const list = (l) => (l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l.at(-1)),
  cap = (s) => s[0].toUpperCase() + s.slice(1);
const low = (the) => the.replace(/^(The|Your|That) /, (m) => m.toLowerCase()),
  who = (home, id) => {
    const n = home.people.find((p) => p.id === id).name;
    return n === 'You' ? 'you' : n;
  },
  NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'],
  num = (n) => NUM[n] ?? String(n);

export function opening(home) {
  const bad = deadly(home).length,
    all = home.rooms.length,
    waits = home.rooms.some((r) => night(home, r.id).some((p) => p.end === 'wait'));
  if (bad)
    return {
      say:
        bad === all
          ? `A fire in <b>any room</b> leaves someone behind.`
          : `A fire in <b>${num(bad)} of these ${num(all)} rooms</b> leaves someone behind.`,
      who: `${bad === 1 ? 'It is' : 'They are'} scorched here. One change at a time makes the paper white again.`,
      go: 'Make the first change',
    };
  return waits
    ? {
        say: 'Nobody is left behind. But somebody can only wait.',
        who: 'Behind a shut door, at a window, for the fire crew.',
        go: 'Make the first change',
      }
    : {
        say: 'Wherever it burns, everyone has a way out.',
        who: 'Keep it that way: test the alarms every month, sleep with the doors shut, practice twice a year.',
      };
}
/** One change, said as something to do. `not` is what a family may answer. */
export function asking(home, f) {
  const r = room(home, f.room),
    at = low(r.the),
    p = f.person && who(home, f.person);
  if (f.kind === 'alarm')
    return { say: `Hang a smoke alarm in ${at}.`, how: 'Carry it to the dashed circle.', not: 'Skip this' };
  if (f.kind === 'ladder')
    return {
      say: `Keep an escape ladder at the window of ${at}.`,
      how: 'Carry it to the window.',
      not: 'We can’t',
    };
  if (f.kind === 'teach')
    return windowWorks(r)
      ? {
          say: `Practice the window with ${p}.`,
          how: `Lead ${p} to the window. For real: open it, push out the screen, climb down.`,
          not: `${cap(p)} can’t`,
        }
      : {
          say: `Practice being alone with ${p}.`,
          how: `${r.window ? 'Lead them to the window: shut the door, open the window, wave and shout.' : 'Wake up, feel the door, go.'}`,
          not: `${cap(p)} can’t`,
        };
  return {
    say: p === 'you' ? `Sleep in ${at}.` : `Let ${p} sleep in ${at}.`,
    how: p === 'you' ? 'Carry yourself over.' : 'Carry them over.',
    not: 'We can’t',
  };
}
/** What that change did, in one line. */
export function gained(home, f, before) {
  const p = f.person && who(home, f.person),
    r = room(home, f.room),
    here = home.people.filter((q) => q.room === f.room).map((q) => (q.name === 'You' ? 'you' : q.name)),
    n = deadly(home).length,
    m = deadly(before).length,
    silent = !before.rooms.some((q) => q.alarm);
  const did =
    f.kind === 'alarm'
      ? silent
        ? 'Now something wakes this home.'
        : `Now something wakes ${here.length ? list(here) : 'everyone'}.`
      : f.kind === 'ladder'
        ? 'Now that window is a way out.'
        : f.kind === 'teach'
          ? windowWorks(r)
            ? `Now ${p} can get out without you.`
            : `Now ${p} knows what to do alone.`
          : p === 'you'
            ? 'Now you are where you are needed.'
            : `Now ${p} has a second way out.`;
  return `${did} ${n ? `${cap(num(n))} scorched room${n > 1 ? 's' : ''} left.` : m ? 'No scorched rooms left.' : ''}`.trim();
}
export function closing(home, done) {
  const n = deadly(home).length,
    rooms = done.filter((f) => f.kind === 'alarm').map((f) => low(room(home, f.room).the)),
    of = (k) => done.filter((f) => f.kind === k),
    todo = [];
  if (rooms.length)
    todo.push(
      `${rooms.length > 1 ? `Hang ${num(rooms.length)} smoke alarms` : 'Hang a smoke alarm'} in ${list(rooms)}. Buy the kind that all ring together.`,
    );
  if (of('ladder').length)
    todo.push(`Keep an escape ladder in ${list(of('ladder').map((f) => low(room(home, f.room).the)))}.`);
  if (of('teach').length)
    todo.push(
      `Practice with ${list(of('teach').map((f) => who(home, f.person)))}, by day first, then at night.`,
    );
  for (const f of of('move'))
    todo.push(
      `${cap(who(home, f.person))} ${who(home, f.person) === 'you' ? 'sleep' : 'sleeps'} in ${low(room(home, f.room).the)}.`,
    );
  const bare = missing(home).filter((m) => m.rule === 'floor').length;
  if (bare) todo.push('Give every floor an alarm of its own.');
  const stuck = new Set(
    home.rooms.flatMap((r) =>
      night(home, r.id)
        .filter((p) => p.end === 'trapped')
        .map((p) => p.room),
    ),
  );
  if (stuck.size)
    todo.push(
      `Nobody should sleep in ${list([...stuck].map((id) => low(room(home, id).the)))}: it has one way out and no window.`,
    );
  const waits = home.rooms.some((r) => night(home, r.id).some((p) => p.end === 'wait'));
  if (waits && !n)
    todo.push(
      'Where the door is cut off: shut it, seal the cracks with clothes, call, and wave from the window.',
    );
  return {
    say: n
      ? `${cap(num(n))} room${n > 1 ? 's are' : ' is'} still scorched.`
      : done.length
        ? waits
          ? 'Now nobody is left behind.'
          : 'Now everyone has a way out.<br>On paper.'
        : waits
          ? 'Nothing you can carry in would change this.'
          : 'Everyone has a way out.',
    todo,
  };
}

/** The thing in your hand. */
export const THING = {
  alarm:
    '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="47" fill="#c4cff5"/><circle cx="50" cy="48" r="46" fill="#fff"/><circle cx="50" cy="48" r="33" fill="none" stroke="#c4cff5" stroke-width="3"/><circle cx="50" cy="48" r="24" fill="none" stroke="#1a2ad0" stroke-width="5" stroke-dasharray="9 6.1"/><circle cx="50" cy="48" r="10" fill="#1a2ad0"/></svg>',
  ladder:
    '<svg viewBox="0 0 100 100"><g fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"><path d="M30 14V95M70 14V95M30 14c0-12-15-12-15 0M70 14c0-12 15-12 15 0"/><path d="M30 34H70M30 52H70M30 70H70M30 88H70"/></g></svg>',
  person:
    '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="#eef3ff"/><circle cx="50" cy="50" r="33" fill="#ff7a1a"/></svg>',
};
