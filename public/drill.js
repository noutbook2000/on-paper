// The night drill: the sound, which room "burns", and the words. No clocks and no page in here.
import { night, deadly, room, BEHIND } from './core.js';
import { list, cap, crowd, where, GATE, gateOf } from './mend.js';

export const RATE = 8000,
  GONE = 120; // after two minutes the sheet is gone: fire services give one to two minutes after the alarm
/** One sound file: `delay` seconds of silence, then a smoke alarm (three half-second beeps, a pause, again).
 *  The silence is inside the file on purpose. A sleeping phone stops the page's clocks, but it plays a sound to the end. */
export function sound(delay, length = 240) {
  const n = Math.round((delay + length) * RATE),
    out = new Uint8Array(44 + n).fill(128),
    v = new DataView(out.buffer),
    text = (at, s) => [...s].forEach((c, i) => (out[at + i] = c.charCodeAt(0)));
  text(0, 'RIFF');
  v.setUint32(4, 36 + n, true);
  text(8, 'WAVEfmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, RATE, true);
  v.setUint32(28, RATE, true);
  v.setUint16(32, 1, true);
  v.setUint16(34, 8, true);
  text(36, 'data');
  v.setUint32(40, n, true);
  const from = 44 + Math.round(delay * RATE),
    cycle = 4 * RATE,
    half = RATE / 2,
    soft = RATE / 200;
  for (let i = 0; from + i < out.length; i++) {
    const at = i % cycle,
      beep = Math.floor(at / RATE),
      k = at % RATE;
    if (beep < 3 && k < half)
      out[from + i] =
        128 +
        Math.round(
          126 * Math.min(1, k / soft, (half - k) / soft) * Math.sin((2 * Math.PI * 3100 * i) / RATE),
        );
  }
  return out;
}

/** The room that "burns" in drill number `n`: never one that leaves somebody behind. The first drill is an easy one, then in every other drill somebody has to go another way than the front door. */
export function choose(home, n = 0) {
  const bad = new Set(deadly(home)),
    ok = home.rooms
      .filter((r) => !bad.has(r.id))
      .map((r) => ({ id: r.id, ends: night(home, r.id).map((p) => (p.gate?.back ? 'other' : p.end)) }));
  if (!ok.length || !home.people.length) return null;
  const easy = ok.filter((r) => r.ends.every((e) => e === 'door')),
    hard = ok
      .filter((r) => !easy.includes(r))
      .sort((a, b) => a.ends.includes('wait') - b.ends.includes('wait')),
    from = n % 2 ? (hard.length ? hard : easy) : easy.length ? easy : hard;
  return from[(n >> 1) % from.length].id;
}
export const MEET = { lamp: 'Street lamp', tree: 'Big tree', box: 'Mailbox', door: 'Neighbor’s door' };
const at = {
    lamp: 'at the street lamp',
    tree: 'at the big tree',
    box: 'at the mailbox',
    door: 'at the neighbor’s door',
  },
  you = (p) => (p.tag ? `the ${p.tag.toLowerCase()}` : p.name === 'You' ? 'you' : p.name);
/** Who goes where, short enough to read while a siren rings. Nobody climbs in a drill. */
export function orders(home, fire, meet) {
  const by = {},
    who = (l) => cap(crowd(home, l).text);
  for (const p of night(home, fire))
    (by[p.end === 'door' ? (gateOf(p) === 'escape' ? 'climb' : gateOf(p)) : p.end] ??= []).push(p);
  const all = home.people.length,
    out = [];
  if (home.work) {
    // short lines: which rooms go where
    const line = (t, l) => l && out.push(`${t}: ${where(l)}.`);
    if (by.run) out.push(`${cap(where(by.run))}: it starts with you, run and call out.`);
    line('Front door', by.front);
    line('Back door', by.door);
    line('Balcony', by.balcony);
    line('To the fire escape, but don’t climb', by.climb);
    line('To the window, but don’t climb', by.window);
    line('Shut the door and wave', by.wait);
    return `<i>${room(home, fire).the} is burning.</i> ${out.join(' ')} Meet ${at[meet]}.`;
  }
  if (by.run) out.push(`${who(by.run)}: it starts in your room, run.`);
  if (by.fetch) out.push(`Fetch ${crowd(home, by.fetch).text} first.`);
  for (const k of ['front', 'door', 'balcony'])
    if (by[k])
      out.push(
        by[k].length === all
          ? `Everyone out by ${GATE[k]}.`
          : `${who(by[k])}: ${GATE[k].replace('the ', '')}.`,
      );
  if (by.climb) out.push(`${who(by.climb)}: go to the fire escape, don’t climb, then walk around.`);
  if (by.window) out.push(`${who(by.window)}: touch the window, don’t climb, then walk around.`);
  if (by.wait)
    out.push(
      `${who(by.wait)}: shut the door and wave from the ${home.rooms.some((r) => r.balcony) ? 'balcony or window' : 'window'}.`,
    );
  return `<i>${room(home, fire).the} is burning.</i> ${out.join(' ')} Meet ${at[meet]}.`;
}
export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const spoken = (s) => {
  s = Math.round(s);
  const m = Math.floor(s / 60),
    r = s % 60,
    u = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  return [m && u(m, 'minute'), (r || !m) && u(r, 'second')].filter(Boolean).join(' ');
};
/** `out`: seconds per person; `before`: the last drill's total; `woken`: who had to be woken. */
export function outcome(home, out, before, woken = []) {
  const total = Math.max(...Object.values(out)),
    last = home.people.filter((p) => out[p.id] >= total - 0.5),
    slow = total > GONE,
    more = [];
  if (last.length < home.people.length)
    more.push(
      `${cap(list(last.map(you)))} ${last.length > 1 || last[0].name === 'You' ? 'were' : 'was'} last.`,
    );
  more.push(
    slow
      ? 'Too slow: a fire leaves one or two minutes after the alarm.'
      : total > 60
        ? 'A fire leaves one or two minutes after the alarm. Try for one.'
        : 'Inside the one or two minutes a fire leaves you.',
  );
  if (before != null)
    more.push(
      Math.round(before) === Math.round(total)
        ? 'The same as last time.'
        : `${spoken(Math.abs(before - total))} ${total < before ? 'faster' : 'slower'} than last time.`,
    );
  const deep = home.people.filter((p) => woken.includes(p.id)).map(you);
  if (deep.length && home.work) more.push(`<i>Decide now who checks ${list(deep)}.</i>`);
  else if (deep.length)
    more.push(
      `<i>Decide now who wakes ${list(deep)}.</i> Alarms with a low tone (520 Hz) wake heavy sleepers better.`,
    );
  const long = spoken(total).replace(/(\d) /g, '$1\u00a0');
  return {
    say: `Everyone out in ${slow ? `<b>${long}</b>. The paper is gone.` : `${long}.`}`,
    who: more.map((t) => `<span>${t}</span>`).join(''),
    total,
  };
}

const ink =
    'fill="none" stroke="var(--line, #1a2ad0)" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"',
  scrap = (d) =>
    `<svg viewBox="0 0 100 120"><path d="M3 5 96 2 98 116 5 118Z" fill="var(--scrap, #eef3ff)"/><g ${ink}>${d}</g></svg>`;
/** The meeting place, drawn on a scrap of the same paper. */
export const PLACE = {
  lamp: scrap(
    '<path d="M36 106V36c0-24 34-24 34-4M24 106H48"/><path d="M58 34H82L77 46H63Z"/><path d="M62 56 54 72M70 58V76M78 56 86 72" opacity=".5"/>',
  ),
  tree: scrap(
    '<path d="M50 104V62M50 80 62 70M34 104H66"/><path d="M50 14c14 0 22 9 21 19 9 4 10 20-1 25-6 6-34 6-40 0-11-5-10-21-1-25-1-10 7-19 21-19Z"/>',
  ),
  box: scrap(
    '<path d="M50 104V66M38 104H62M22 66V44c0-16 24-16 24 0V66ZM34 32H66c14 0 14 10 14 14V66H46M80 40V24H70"/>',
  ),
  door: scrap(
    '<path d="M28 104V18H72V104M18 104H82"/><circle cx="62" cy="62" r="2.5" fill="var(--line, #1a2ad0)"/><path d="M40 32H60V48H40Z"/>',
  ),
};
