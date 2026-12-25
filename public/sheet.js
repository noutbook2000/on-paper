// The sheet for the fridge: the plan with both ways out of every bedroom, what to do, and lines to fill in by hand. One picture, so that every printer and every phone gets the same page.
import { drawPlan } from './draw.js';
import { deadly, room, windowWorks } from './core.js';
import { list, cap } from './mend.js';
import { MEET, PLACE, spoken } from './drill.js';
export const W = 2000,
  H = 2829;
const PAD = 125,
  INK = '#1a2ad0',
  FACE = '"Nunito Sans", "Avenir Next", sans-serif';
const plain = (s) => s.replace(/<[^>]+>/g, ''),
  low = (the) => the.replace(/^(The|Your|That) /, (m) => m.toLowerCase());
const font = (c, size, weight = 560) => (c.font = `${weight} ${size}px ${FACE}`);
function wrap(c, text, w) {
  const out = [''];
  for (const word of text.split(' ')) {
    const next = out.at(-1) ? `${out.at(-1)} ${word}` : word;
    if (c.measureText(next).width > w && out.at(-1)) out.push(word);
    else out[out.length - 1] = next;
  }
  return out;
}
/** One column. `ink` false only measures. Items: { head }, { text, box }, { fill } with a line to write on. */
function column(c, items, x, y, w, s, ink) {
  for (const [i, it] of items.entries()) {
    if (it.head) {
      font(c, s * 1.55, 880);
      y += (i ? s * 0.95 : 0) + s * 1.3;
      if (ink) c.fillText(it.head, x, y);
      y += s * 0.5;
      continue;
    }
    font(c, s, 560);
    const pad = it.box ? s * 1.5 : 0,
      lines = wrap(c, it.text ?? it.fill, it.fill ? w * 0.62 : w - pad);
    if (it.box && ink) {
      c.lineWidth = s * 0.09;
      c.strokeRect(x + s * 0.05, y + s * 0.22, s * 0.82, s * 0.82);
    }
    for (const l of lines) {
      y += s * 1.24;
      if (ink) c.fillText(l, x + pad, y - s * 0.28);
    }
    if (it.fill && ink) {
      const a = x + c.measureText(lines.at(-1)).width + s * 0.4;
      c.lineWidth = s * 0.07;
      c.beginPath();
      c.moveTo(a, y - s * 0.22);
      c.lineTo(x + w, y - s * 0.22);
      c.stroke();
    }
    y += s * (it.fill ? 0.5 : 0.34);
  }
  return y;
}
const picture = (svg) =>
  new Promise((ok) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => ok(null);
    i.src =
      'data:image/svg+xml;utf8,' +
      encodeURIComponent(
        svg
          .replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="500" height="600" ')
          .replace(/<path d="M3 5[^>]+>/, ''),
      );
  });

/** `steps`: footprints of both ways out. `asleep`: rooms whose sleepers somebody has to wake. */
export async function sheet(home, { steps = [], todo = [], meet = null, drills = [], asleep = [] }) {
  const cv = document.createElement('canvas'),
    c = cv.getContext('2d');
  cv.width = W;
  cv.height = H;
  c.fillStyle = '#fff';
  c.fillRect(0, 0, W, H);
  c.fillStyle = c.strokeStyle = INK;
  c.lineCap = 'butt';
  const bad = deadly(home).map((id) => low(room(home, id).the)),
    left = [
      { head: 'Before it rings' },
      ...(bad.length ? [`A fire in ${list(bad)} still leaves someone behind. Find a way first.`] : [])
        .concat(
          todo.map(plain),
          'Test every alarm once a month.',
          home.work
            ? 'Keep every way out clear and unlocked while anyone is inside.'
            : 'Sleep with the doors shut.',
        )
        .map((text) => ({ text, box: true })),
    ];
  const beds = [...new Set(home.people.map((p) => p.room))].map((id) => room(home, id)),
    climb = beds.filter(windowWorks).length,
    glass = beds.filter((r) => r.window).length,
    hot =
      climb === beds.length
        ? ' and use the window'
        : climb
          ? '. Use the window if yours is low or has a ladder, or wave from it'
          : glass
            ? ' and wave from the window'
            : '';
  const right = [
    { head: 'On the way out' },
    { text: `Feel the door. If it is hot, leave it shut${hot}.` },
    ...(home.work ? [{ text: 'Take visitors with you. Leave everything else.' }] : []),
    { text: 'Shut every door behind you.' },
    { text: 'Get out and stay out. Call from outside.' },
    { fill: 'Number to call' },
    ...(asleep.length
      ? [{ head: home.work ? 'Who checks' : 'Who wakes whom' }, ...asleep.map((n) => ({ fill: n }))]
      : []),
  ];
  // the words above
  font(c, 214, 880);
  try {
    c.letterSpacing = '-9px';
  } catch {
    /* older browser */
  }
  c.fillText('When it rings,', PAD - 10, 300);
  c.fillText('get out.', PAD - 10, 492);
  try {
    c.letterSpacing = '0px';
  } catch {
    /* older browser */
  }
  font(c, 74, 740);
  const say = meet ? `Everybody meets at the ${MEET[meet].toLowerCase()}.` : 'Everybody meets at';
  c.fillText(say, PAD, 622);
  if (!meet) {
    const a = PAD + c.measureText(say).width + 30;
    c.lineWidth = 5;
    c.beginPath();
    c.moveTo(a, 628);
    c.lineTo(W - PAD, 628);
    c.stroke();
  }
  const sign = meet && (await picture(PLACE[meet]));
  if (sign) c.drawImage(sign, W - PAD - 300, 150, 330, 396);
  // the words below take what they need, the plan takes the rest
  const gapX = 110,
    half = (W - 2 * PAD - gapX) / 2,
    foot = H - 330;
  let s = 52,
    need;
  for (; s > 30; s -= 1) {
    need = Math.max(column(c, left, 0, 0, half, s), column(c, right, 0, 0, half, s));
    if (need < foot - 700 - 900) break;
  }
  const top = foot - need - 10,
    box = [PAD, 690, W - 2 * PAD, top - 690 - 50],
    art = document.createElement('canvas'),
    k0 = Math.min(box[2] / (home.w + 1), box[3] / (home.h + 1));
  drawPlan(art, home, k0, { steps, paper: '#fff' });
  const k = Math.min(box[2] / art.width, box[3] / art.height),
    w = art.width * k,
    h = art.height * k;
  c.drawImage(art, box[0] + (box[2] - w) / 2, box[1] + (box[3] - h) / 2, w, h);
  const end = Math.max(
    column(c, left, PAD, top, half, s, true),
    column(c, right, PAD + half + gapX, top, half, s, true),
  );
  // drills: the last two that were run here, then room for the next ones
  font(c, 62, 880);
  c.fillText(
    home.work ? 'Drills, at least once a year' : 'Drills, twice a year, once at night',
    PAD,
    foot + 110,
  );
  if (home.work) {
    font(c, 34, 560);
    c.fillText('This page does not replace the evacuation plan the law may ask of you.', PAD, H - 34);
  }
  const cell = (W - 2 * PAD - 3 * 60) / 4,
    ran = drills.slice(-2);
  for (let i = 0; i < 4; i++) {
    const x = PAD + i * (cell + 60),
      d = ran[i];
    if (d) {
      font(c, 44, 880);
      c.fillText(spoken(d.total), x, foot + 185, cell);
      font(c, 38, 560);
      c.fillText(
        new Date(d.at).toLocaleDateString('en', { day: 'numeric', month: 'long', year: 'numeric' }),
        x,
        foot + 236,
        cell,
      );
    } else {
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(x, foot + 195);
      c.lineTo(x + cell, foot + 195);
      c.stroke();
      font(c, 34, 560);
      c.fillText('day and time', x, foot + 236);
    }
  }
  return {
    cv,
    size: s,
    end,
    foot,
    plan: [w, h],
    say: `When it rings, get out. ${say} ${left
      .concat(right)
      .map((i) => (i.head ?? i.text ?? i.fill).replace(/\.$/, ''))
      .join('. ')}`,
  };
}
