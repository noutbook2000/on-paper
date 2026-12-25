// The words of the mending screen, and the things you carry onto the plan.
import { deadly, night, room, windowWorks, missing, look, exits } from './core.js';
export const list = (l) => (l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l.at(-1)),
  cap = (s) => s[0].toUpperCase() + s.slice(1);
/** Several people as one phrase, and whether it takes "are" or "is". At work nobody has a name: it is whoever is in those rooms. */
export function crowd(home, ps) {
  if (home.work) {
    const at = ps.map((p) => p.name.replace('whoever is ', ''));
    return {
      text: `whoever is ${at.length < 2 ? at.join('') : at.slice(0, -1).join(', ') + ' or ' + at.at(-1)}`,
      many: false,
    };
  }
  const names = ps.map((p) => (p.name === 'You' ? 'you' : p.name));
  return { text: list(names), many: names.length > 1 || names[0] === 'you' };
}
/** What a way out is called. */
export const GATE = {
  front: 'the front door',
  door: 'the back door',
  escape: 'the fire escape',
  balcony: 'the balcony',
};
export const gateOf = (p) => p.gate?.back ?? 'front';
/** The rooms people are in, as a short list for a place of work: "kitchen, storeroom". */
export const where = (ps) => ps.map((p) => p.tag.toLowerCase()).join(', ');
/** The way out of a room that somebody can take without crossing another room. */
export const ownWay = (r) => (windowWorks(r) ? look(r) : exits(r)[0]);
const low = (the) => the.replace(/^(The|Your|That) /, (m) => m.toLowerCase()),
  who = (home, id) => {
    const n = home.people.find((p) => p.id === id).name;
    return n === 'You' ? 'you' : n;
  },
  NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'],
  num = (n) => NUM[n] ?? String(n);
export { num };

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
      who: `${bad === 1 ? 'It is' : 'They are'} scorched here. One change at a time makes the paper ${home.work ? 'blue' : 'white'} again.`,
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
        who: home.work
          ? 'Keep it that way: test the alarm, keep every way out clear and unlocked, practice at least once a year.'
          : 'Keep it that way: test the alarms every month, sleep with the doors shut, practice twice a year.',
      };
}
/** One change, said as something to do. `not` is what a family may answer. */
export function asking(home, f) {
  const r = room(home, f.room),
    at = low(r.the),
    p = f.person && who(home, f.person);
  if (f.kind === 'unlock')
    return {
      say: `Keep the locked door in ${at} open while people are inside.`,
      how: 'Unlocked, and nothing in front of it. Carry the key to it.',
      not: 'We can’t',
    };
  if (f.kind === 'check')
    return {
      say: `Make checking ${at} somebody’s job.`,
      how: 'On every shift one person looks in on the way out. Carry the flashlight there.',
      not: 'Skip this',
    };
  if (f.kind === 'alarm' && home.work)
    return {
      say: `Make the fire alarm heard in ${at}.`,
      how: 'Carry it to the dashed circle.',
      not: 'Skip this',
    };
  if (f.kind === 'alarm')
    return { say: `Hang a smoke alarm in ${at}.`, how: 'Carry it to the dashed circle.', not: 'Skip this' };
  if (f.kind === 'ladder')
    return {
      say: r.balcony
        ? `Keep an escape ladder on the balcony of ${at}.`
        : `Keep an escape ladder at the window of ${at}.`,
      how: `Carry it to the ${r.balcony ? 'balcony' : 'window'}.`,
      not: 'We can’t',
    };
  if (f.kind === 'teach' && !windowWorks(r) && exits(r).length) {
    const way = GATE[exits(r)[0].back ?? 'front'];
    return {
      say: `Practice ${way} with ${p}.`,
      how: `Lead ${p} to ${way}. For real: open it, go out, and go to the meeting place.`,
      not: `${cap(p)} can’t`,
    };
  }
  if (f.kind === 'teach')
    return windowWorks(r)
      ? {
          say: `Practice the window with ${p}.`,
          how: `Lead ${p} to the window. For real: open it, push out the screen, climb down.`,
          not: `${cap(p)} can’t`,
        }
      : {
          say: `Practice being alone with ${p}.`,
          how: `${look(r) ? `Lead them to the ${r.balcony ? 'balcony' : 'window'}: shut the door behind them, wave and shout.` : 'Wake up, feel the door, go.'}`,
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
    f.kind === 'unlock'
      ? 'Now that door is a way out.'
      : f.kind === 'check'
        ? `Now somebody looks into ${low(r.the)}.`
        : f.kind === 'alarm' && home.work
          ? `Now the alarm is heard in ${low(r.the)}.`
          : f.kind === 'alarm'
            ? silent
              ? 'Now something wakes this home.'
              : `Now something wakes ${here.length ? list(here) : 'everyone'}.`
            : f.kind === 'ladder'
              ? `Now that ${r.balcony ? 'balcony' : 'window'} is a way out.`
              : f.kind === 'teach'
                ? ownWay(r)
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
  const places = (k) => list(of(k).map((f) => low(room(home, f.room).the)));
  if (home.work) {
    if (of('unlock').length)
      todo.push(`Keep the door in ${places('unlock')} unlocked and clear while anyone is inside.`);
    if (rooms.length) todo.push(`Make the fire alarm heard in ${list(rooms)}.`);
    if (of('check').length) todo.push(`Decide on every shift who checks ${places('check')}.`);
  } else if (rooms.length)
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
  if (stuck.size && home.work)
    todo.push(
      `There is one way out of ${list([...stuck].map((id) => low(room(home, id).the)))}. Ask your fire department what it needs.`,
    );
  else if (stuck.size)
    todo.push(
      `Nobody should sleep in ${list([...stuck].map((id) => low(room(home, id).the)))}: it has one way out and no window.`,
    );
  const waits = home.rooms.some((r) => night(home, r.id).some((p) => p.end === 'wait'));
  if (waits && !n)
    todo.push(
      `Where the way out is cut off: shut the door, seal the cracks with clothes, call, and wave from the ${home.rooms.some((r) => r.balcony) ? 'balcony or the window' : 'window'}.`,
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

const cutout = (d) =>
  `<svg viewBox="0 0 100 100">${[
    ['#1a2ad0', 20],
    ['#fff', 9],
  ]
    .map(
      ([c, w]) =>
        `<g fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${d}</g>`,
    )
    .join('')}</svg>`;
/** The thing in your hand. */
export const THING = {
  alarm:
    '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="47" fill="#c4cff5"/><circle cx="50" cy="48" r="46" fill="#fff"/><circle cx="50" cy="48" r="33" fill="none" stroke="#c4cff5" stroke-width="3"/><circle cx="50" cy="48" r="24" fill="none" stroke="#1a2ad0" stroke-width="5" stroke-dasharray="9 6.1"/><circle cx="50" cy="48" r="10" fill="#1a2ad0"/></svg>',
  ladder:
    '<svg viewBox="0 0 100 100"><g fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"><path d="M30 14V95M70 14V95M30 14c0-12-15-12-15 0M70 14c0-12 15-12 15 0"/><path d="M30 34H70M30 52H70M30 70H70M30 88H70"/></g></svg>',
  // paper cut-outs with an ink outline: they have to show on a white table and on a blue sheet
  key: cutout('<circle cx="27" cy="50" r="16"/><path d="M44 50H90M75 50V66M89 50V62"/>'),
  light: cutout('<path d="M10 40H34L46 30V70L34 60H10ZM56 38 66 32M58 50H72M56 62 66 68"/>'),
  person:
    '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="#eef3ff"/><circle cx="50" cy="50" r="33" fill="#ff7a1a"/></svg>',
};
