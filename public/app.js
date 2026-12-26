import { home as sample } from './home.js';
import {
  night,
  lost,
  route,
  room,
  fixes,
  mend,
  deadly,
  windowWorks,
  wayOut,
  exits,
  look,
  panes,
  ENDS,
} from './core.js';
import {
  start,
  pull,
  commit,
  finish,
  edit,
  remove,
  spot,
  upright,
  out,
  falls,
  spare,
  across,
  facing,
  storey,
  spread,
  only,
  arrange,
  sheetOf,
  wall,
  KINDS,
  WORK,
  PLACES,
  STOREY,
  SIDES,
  MOST,
} from './build.js';
import {
  places,
  nearest,
  put as place,
  take as drop0,
  slide,
  shut,
  shift,
  inner as gaps,
  pierce,
  wallUp,
} from './move.js';
import { flaps, grips } from './flaps.js';
import { drawPlan, bedside, head, layout, landing } from './draw.js';
import {
  opening,
  asking,
  gained,
  closing,
  cap,
  num,
  crowd,
  gateOf,
  GATE,
  THING,
  where,
  ownWay,
} from './mend.js';
import { sound, choose, orders, outcome, clock, MEET, PLACE, GONE } from './drill.js';
import { sheet, W as WIDE, H as HIGH } from './sheet.js';
import { scene, M } from './scene.js';
import { flat } from './flat.js';
import { isPdf, pages } from './pages.js';
import { tracing } from './tracing.js';
import { floor, likely, settle as house, sheets } from './trace.js';

/**
 * The burning sheet needs WebGL 2. Where there is none, or the browser takes it away in the middle of things,
 * the same plan is shown flat, and every answer is the same. The flat plan has a canvas of its own under the first one,
 * which goes on feeling the finger.
 */
let table, under;
const cv = document.getElementById('sheet');
function flatly() {
  if (!under) {
    under = document.createElement('canvas');
    cv.before(under);
  }
  under.hidden = false;
  cv.style.opacity = 0;
  table = flat(under);
}
try {
  if (new URLSearchParams(location.search).has('flat')) throw Error('asked for the flat plan');
  const burning = scene(cv, {
    lost() {
      flatly();
      resized();
    },
    back() {
      cv.style.opacity = '';
      under.hidden = true;
      table = burning;
      resized();
    },
  });
  table = burning;
} catch {
  flatly();
}
/** Whichever of the two is on the screen now. */
const view = new Proxy({}, { get: (_, name) => table[name] }),
  $ = (id) => document.getElementById(id),
  still = matchMedia('(prefers-reduced-motion: reduce)').matches,
  art = document.createElement('canvas'),
  SAVE = 'on-paper.home',
  SAVED = (work) => (work ? 'on-paper.work' : SAVE);
const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
let mode = 'burn',
  home = sample,
  own = false,
  plan = null,
  fire = null,
  steps = [],
  left = new Set(),
  walk = [];
let held = null,
  sel = null,
  folds = new Map(),
  glow = new Map(),
  today = null,
  fix = null,
  done = [],
  skipped = [],
  carried = null,
  scorch = new Map(),
  char = new Set();
const paint = () =>
  view.print(
    art,
    ...drawPlan(
      art,
      home,
      Math.min(150, Math.max(64, Math.round((view.W * view.dpr) / (view.wide ? 22 : 13)))),
      { steps, left, away: carried?.hide },
    ),
  );

// ——— words on the table
let talk;
function words({ say, who = '', kinds = null, acts = [] }, now) {
  const put = () => {
    $('say').innerHTML = say;
    $('who').innerHTML = who;
    $('kinds').replaceChildren(
      ...(kinds ?? []).map((k) => (typeof k === 'string' ? lead(k) : key(k[0], k[2], k[1]))),
    );
    $('acts').replaceChildren(
      ...acts.map(([text, run, quiet]) => {
        const b = key(text, run);
        b.className = quiet ? 'quiet' : 'strip';
        return b;
      }),
    );
    document.querySelectorAll('#who button').forEach((b) => (b.onclick = () => TOGGLE[b.dataset.k]()));
    document.querySelector('main').classList.remove('off');
    fit();
    clear();
  };
  clearTimeout(talk);
  if (now || still) return put();
  document.querySelector('main').classList.add('off');
  talk = setTimeout(put, 240);
}
/** Long answers get smaller letters, so that the buttons under them stay on the screen and the plan keeps its place. */
function fit() {
  const main = document.querySelector('main'),
    most = view.wide ? innerHeight * 0.95 : innerHeight - 290;
  let k = 1;
  main.style.setProperty('--fit', k);
  const tall = () => $('told').offsetHeight + $('hand').offsetHeight + (view.wide ? innerWidth * 0.02 : 0);
  while (tall() > most && k > 0.62) main.style.setProperty('--fit', (k -= 0.04));
}
/** On a tall screen the plan lives between the words above and the buttons below: how much is left for it. */
let gap = [0, 1e4];
function clear() {
  const a = $('told'),
    b = $('hand'),
    m = a.parentElement.offsetTop;
  gap = [m + a.offsetTop + a.offsetHeight, b.offsetHeight ? m + b.offsetTop : innerHeight - 22];
}
const lead = (text) => {
  const p = document.createElement('span');
  p.textContent = text;
  return p;
};
const key = (text, run, on) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = text;
  b.onclick = run;
  if (on !== undefined) b.setAttribute('aria-pressed', !!on);
  return b;
};

// ——— burning
const rectOf = (r) => [r.x, r.y, r.x + r.w, r.y + r.h];
function pieces(id) {
  const gone = lost(home, id),
    rest = home.rooms.filter((r) => !gone.has(r.id)),
    out = [];
  for (const r of rest) {
    if (out.some((g) => g.ids.includes(r.id))) continue;
    const ids = rest.filter((x) => route(home, r.id, (y) => y === x.id, gone)).map((x) => x.id),
      R = ids.map((i) => rectOf(room(home, i))),
      k = [0, 1, 2, 3].map((i) => (i < 2 ? Math.min : Math.max)(...R.map((q) => q[i])));
    out.push({ ids, safe: ids.some((i) => room(home, i).exit), c: [(k[0] + k[2]) / 2, (k[1] + k[3]) / 2] });
  }
  return { gone, out };
}
const here0 = () => home;
/** Footprints from the bed to the way out. */
function trail(p, home = here0()) {
  const r0 = room(home, p.room),
    same = home.people.filter((q) => q.room === p.room),
    lane =
      (home.people.findIndex((q) => q.id === p.id) - (home.people.length - 1) / 2) *
      Math.min(0.2, 0.9 / home.people.length),
    legs = [[bedside(home, r0)]];
  let at = p.room;
  for (const d of p.path) {
    const next = d.a === at ? d.b : d.a,
      n = room(home, next);
    if (d.stairs) {
      legs.at(-1).push(landing(home, room(home, at)));
      legs.push([landing(home, n)]);
    } else {
      const k = (d.vert ? n.x + n.w / 2 > d.x : n.y + n.h / 2 > d.y) ? 0.6 : -0.6;
      legs
        .at(-1)
        .push(d.vert ? [d.x - k, d.y] : [d.x, d.y - k], [d.x, d.y], d.vert ? [d.x + k, d.y] : [d.x, d.y + k]);
    }
    at = next;
  }
  const e = room(home, p.via),
    gate = p.gate ?? look(e),
    shift = Math.max(-0.45, Math.min(0.45, lane));
  legs.at(-1).push(spot(e, gate.side, gate.at + shift, -0.8), spot(e, gate.side, gate.at + shift, 0.38));
  const feet = [];
  let carry = 0.5,
    side = 1;
  for (const [a, b] of legs.flatMap((pts) => pts.slice(1).map((q, i) => [pts[i], q]))) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (!L) continue;
    let s = carry;
    for (; s < L; s += 0.4) {
      feet.push({
        x: a[0] + ((b[0] - a[0]) * s) / L,
        y: a[1] + ((b[1] - a[1]) * s) / L,
        a: Math.atan2(b[1] - a[1], b[0] - a[0]),
        side,
      });
      side = -side;
    }
    carry = s - L;
  }
  return same.length ? feet : [];
}
function verdict(id) {
  const r = room(home, id),
    by = {},
    all = night(home, id);
  for (const p of all) (by[p.end] ??= []).push(p);
  const b = (l) => `<b>${l}</b>`,
    who = (l) =>
      home.work && l.length > 2
        ? { text: `whoever is in these ${num(l.length)} rooms`, many: false }
        : crowd(home, l),
    has = (l) => (who(l).many ? 'have' : 'has'),
    more = [];
  const main = by.alone
    ? `Nobody can get to ${b(who(by.alone).text)}.`
    : by.trapped
      ? `${b(cap(who(by.trapped).text))} ${has(by.trapped)} no way out.`
      : by.asleep
        ? home.work
          ? `Nothing warns ${b(who(by.asleep).text)}.`
          : `Nothing wakes ${b(who(by.asleep).text)}.`
        : by.wait
          ? `${b(cap(who(by.wait).text))} can only wait.`
          : by.fetch
            ? `Get ${b(who(by.fetch).text)} at the first beep.`
            : by.window
              ? `The only way out is ${b('the window')}.`
              : 'Everyone gets out.';
  const why = {
    room: 'there is no alarm in the room',
    home: 'there is no smoke alarm in this home',
    below: 'the only alarm is downstairs, and smoke goes up',
    deaf: 'no alarm is heard there, and nobody checks',
    none: 'there is no fire alarm, and nobody checks',
  }[all.find((p) => p.end === 'asleep' && p.why !== 'room')?.why ?? 'room'];
  if (home.work) {
    // who goes where, room by room
    if (by.trapped) {
      more.push('The fire is on the only way out, and there is no window to call from.');
      if (by.asleep) more.push(`Nothing warns the people here either: ${where(by.asleep)}.`);
    } else if (by.asleep) more.push(`${cap(why)}.`);
    if (by.wait) more.push(`Shut the door, call and wave: ${where(by.wait)}.`);
    const by0 = {};
    for (const p of by.door ?? []) (by0[gateOf(p)] ??= []).push(p);
    for (const k of Object.keys(GATE)) if (by0[k]) more.push(`${cap(GATE[k].slice(4))}: ${where(by0[k])}.`);
    if (by.window) more.push(`Window: ${where(by.window)}.`);
    if (!more.length) more.push('Whoever sees it calls out and runs. Try another room.');
    return { say: `${r.the} is on fire. ${main}`, who: more.map((t) => `<span>${t}</span>`).join('') };
  }
  if (by.asleep)
    more.push(by.alone || by.trapped ? `Nothing wakes ${who(by.asleep).text}: ${why}.` : `${cap(why)}.`);
  if (by.trapped)
    more.push(
      `${by.alone ? cap(who(by.trapped).text) + ' cannot get out either: t' : 'T'}here is one door and no window.`,
    );
  if (by.wait)
    more.push(
      `${by.alone || by.trapped || by.asleep ? cap(who(by.wait).text) + ' can only wait. ' : ''}Shut the door, seal the cracks with clothes, call, and wave from the ${home.rooms.some((q) => q.balcony) ? 'balcony or the window' : 'window'}.`,
    );
  if (by.window) more.push(`${cap(who(by.window).text)} can still climb out of the window.`);
  const doors = {},
    worse = by.alone || by.trapped || by.asleep || by.fetch || by.window || by.wait;
  for (const p of by.door ?? []) (doors[gateOf(p)] ??= []).push(p);
  for (const k of Object.keys(GATE))
    if (doors[k] && (worse || k !== 'front'))
      more.push(
        `${doors[k].length === all.length ? 'Everyone' : cap(who(doors[k]).text)} can ${{ escape: 'climb down', balcony: 'step off' }[k] ?? 'walk out by'} ${GATE[k]}.`,
      );
  if (by.run) more.push(`${cap(who(by.run).text)} must run at the first beep.`);
  if (!more.length) more.push('Shut that door on your way past. Try another room.');
  return { say: `${r.the} is on fire. ${main}`, who: more.join(' ') };
}
/** What the start offers: my home, my half-drawn home, or a first one. */
const saved = (work) => JSON.parse(localStorage.getItem(SAVED(work)) ?? 'null'),
  ready = (p) => p.rooms.length > 1 && mineIn(p) && !!p.asked && !across(p).length,
  /** The first button is a home, the second a place of work. */
  mineNow = () => {
    const p = saved();
    return !p
      ? ['Now draw my home', () => build()]
      : ready(p)
        ? ['Burn my home', () => mine(p)]
        : ['Finish drawing my home', () => build(p)];
  },
  shopNow = () => {
    const p = saved(true),
      of = p && PLACES[p.work].of;
    return !p
      ? ['Draw where I work', whichPlace, true]
      : ready(p)
        ? [`Burn my ${of}`, () => mine(p), true]
        : [`Finish drawing my ${of}`, () => build(p), true];
  };
/** The button for a plan somebody already has. */
const bringOne = (quiet) => ['Use my plan (photo or PDF)', () => pickFile(), quiet];
/** The list of changes outlives the page, until the home itself changes. */
const KEPT = 'on-paper.changed',
  keep = () =>
    today
      ? localStorage.setItem(KEPT, JSON.stringify({ own, home, today, done }))
      : localStorage.removeItem(KEPT),
  blocked = (k) => k.own && !!saved(k.home.work) && across(saved(k.home.work)).length > 0,
  kept = () =>
    localStorage.getItem(KEPT) && !blocked(JSON.parse(localStorage.getItem(KEPT)))
      ? [
          [
            'What we changed',
            () => {
              ({ own, home, today, done } = JSON.parse(localStorage.getItem(KEPT)));
              plan = own ? saved(home.work) : null;
              last();
            },
            true,
          ],
        ]
      : [];
const onto = () => (home.work ? 'Put it on the wall' : 'Put it on the fridge');
const after = () =>
  today
    ? [
        ['What we changed', last],
        ['As it is today', unmend, true],
      ]
    : own
      ? [
          ['What helps?', mending],
          [home.work ? 'Change the plan' : 'Change my home', () => build(plan), true],
        ]
      : [mineNow(), ['What would help them?', mending, true]];
export function burn(id, at) {
  const r = room(home, id);
  at ??= [r.x + r.w / 2, r.y + r.h / 2];
  const g = pieces(id),
    rects = [...g.gone].map((i) => room(home, i)),
    far =
      Math.max(
        ...rects.flatMap((q) =>
          [
            [q.x, q.y],
            [q.x + q.w, q.y],
            [q.x, q.y + q.h],
            [q.x + q.w, q.y + q.h],
          ].map(([x, y]) => Math.hypot(x - at[0], y - at[1])),
        ),
      ) + 2;
  steps = [];
  left = new Set();
  paint();
  const all = night(home, id),
    worst = ENDS.find((e) => all.some((p) => p.end === e));
  walk = all.filter((p) => p.path && (p.end === 'door' || p.end === 'window')).map((p) => trail(p));
  fire = {
    id,
    at,
    g,
    rects,
    far,
    long: 1.1 + far * 0.17,
    lost: new Set(all.filter((p) => p.end === worst).map((p) => p.id)),
    longest: Math.max(1, ...walk.map((w) => w.length)),
    shown: -1,
    t0: performance.now(),
  };
  const f = fire;
  setTimeout(() => fire === f && words({ ...verdict(id), acts: after() }), still ? 0 : fire.long * 620);
}
function whole() {
  fire = null;
  steps = [];
  left = new Set();
  paint();
  words(
    today
      ? { say: 'Now try to burn it.', who: 'Touch any room.', acts: after() }
      : !own
        ? {
            say: 'Burn your home down.<br>On paper.',
            who: 'Touch any room.',
            acts: [
              localStorage.getItem(SAVE) ? mineNow() : ['Draw my home', () => build(), true],
              bringOne(true),
              shopNow(),
              ...kept(),
            ],
          }
        : {
            say: 'Now burn it down.<br>On paper.',
            who: 'Touch the room where the fire starts.',
            acts: [
              ['Run a drill', practice, true],
              [home.work ? 'Put it on the wall' : 'Put it on the fridge', fridge, true],
              [home.work ? 'Change the plan' : 'Change my home', () => build(plan), true],
            ],
          },
  );
}

// ——— mending: rooms where a fire leaves somebody behind are scorched; what you carry in turns them white
function singe() {
  char = new Set(deadly(home));
}
function mending() {
  mode = 'mend';
  fire = null;
  steps = [];
  left = new Set();
  today = null;
  fix = null;
  carried = null;
  done = [];
  skipped = [];
  scorch.clear();
  singe();
  paint();
  keys();
  const o = opening(home);
  words({
    ...o,
    acts: [
      ...(o.go && fixes(home).length
        ? [[o.go, () => ask()]]
        : o.go
          ? [['And now?', last]]
          : [
              ['Run a drill', practice],
              [onto(), fridge, true],
            ]),
      ['Back', whole0, true],
    ],
  });
}
const whole0 = () => {
    mode = 'burn';
    fix = carried = null;
    whole();
    keys();
  },
  sameFix = (a, b) => a.kind === b.kind && a.room === b.room && a.person === b.person;
/** The next change, best value first, with a line about what the last one did. */
function ask(did = '') {
  fix = fixes(home).find((f) => !skipped.some((s) => sameFix(s, f))) ?? null;
  if (!fix) return last(did);
  const a = asking(home, fix),
    person = fix.kind === 'teach' || fix.kind === 'move';
  carried = {
    hide: person ? fix.person : null,
    svg: THING[person ? 'person' : ({ unlock: 'key', check: 'light' }[fix.kind] ?? fix.kind)],
    t0: performance.now() + 900,
    x: null,
  };
  $('thing').innerHTML = $('ghost').innerHTML = carried.svg;
  paint();
  keys();
  words({
    say: a.say,
    who: `${did ? `<i>${did}</i> ` : ''}${a.how}`,
    acts: [
      [
        a.not,
        () => {
          skipped.push(fix);
          ask();
        },
        true,
      ],
      [done.length ? 'That’s enough' : 'Back', done.length ? () => last() : whole0, true],
    ],
  });
}
/** Where the thing waits to be taken, and where it belongs. */
const aim = () => {
  const r = room(home, fix.room),
    w = (fix.kind === 'teach' && ownWay(r)) || look(r);
  if (fix.kind === 'unlock') return spot(r, r.shut[0].side, r.shut[0].at);
  if (fix.kind === 'alarm' || fix.kind === 'check') {
    const a = layout(home, r).alarm;
    return [r.x + a[0], r.y + a[1]];
  }
  if (fix.kind === 'move') return bedside(home, r);
  return w
    ? spot(r, w.side, w.at, fix.kind === 'teach' && ownWay(r) ? 0.3 : fix.kind === 'ladder' ? 0.1 : -0.5)
    : bedside(home, r);
};
const rest = () =>
  carried.hide
    ? view.screen(...head(home, carried.hide), 0.1)
    : view.wide
      ? [view.W * 0.4, view.H * 0.87]
      : [view.W / 2, view.H * 0.77];
function put() {
  const before = home,
    f = fix;
  carried = fix = null;
  today ??= before;
  home = mend(home, f);
  done.push(f);
  keep();
  steps = done
    .filter((d) => d.kind === 'teach' && ownWay(room(home, d.room)))
    .flatMap((d) =>
      trail({ id: d.person, room: d.room, path: [], via: d.room, gate: ownWay(room(home, d.room)) }),
    );
  singe();
  paint();
  ask(gained(home, f, before));
}
function last(did = '') {
  mode = 'mend';
  fire = null;
  fix = carried = null;
  singe();
  paint();
  keys();
  const c = closing(home, done);
  words({
    say: c.say,
    who: (did && !done.length ? [did] : c.todo).map((t) => `<span>${t}</span>`).join(''),
    acts: [
      ...(done.length
        ? [
            ['Run a drill', practice],
            [onto(), fridge, true],
            [
              'Try to burn it',
              () => {
                mode = 'burn';
                whole();
                keys();
              },
              true,
            ],
          ]
        : [
            ['Run a drill', practice],
            [onto(), fridge, true],
            ['Back', whole0, true],
          ]),
    ],
  });
}
function unmend() {
  home = today ?? home;
  today = null;
  done = [];
  steps = [];
  keep();
  whole0();
}
/** Out of any screen, back to the start. Nothing is lost: the home and the list of changes are kept. */
function front() {
  hush();
  putAway();
  own = false;
  today = plan = sel = held = null;
  done = [];
  skipped = [];
  home = sample;
  folds.clear();
  char.clear();
  scorch.clear();
  cv.style.cursor = '';
  whole0();
}
const atStart = () => mode === 'burn' && !own && !today && !fire,
  busy = () => drill?.phase === 'wait' || drill?.phase === 'ring';
let inside = false;
function door0() {
  const now = !atStart();
  if (now !== inside) {
    inside = now;
    if (now && !history.state?.in) history.pushState({ in: 1 }, '');
  }
  $('exit').hidden = !now || busy();
  document.body.dataset.exit = now && !busy() ? 'yes' : 'no';
}
const exit = () => {
  if (atStart() || busy()) return;
  front();
  if (history.state?.in) history.back();
};
$('exit').onclick = exit;
addEventListener('keydown', (e) => e.key === 'Escape' && exit());
addEventListener('popstate', () => {
  if (atStart()) return;
  if (busy()) history.pushState({ in: 1 }, '');
  else front();
});
function carry() {
  const el = $('thing'),
    gh = $('ghost'),
    ring = $('ring');
  const on = mode === 'mend' && fix && carried;
  for (const x of [el, gh, ring]) x.hidden = !on;
  if (!on) return;
  const now = performance.now(),
    a = rest(),
    b = view.screen(...aim(), 0.1),
    size = Math.max(
      carried.hide ? 46 : 74,
      Math.hypot(...[0, 1].map((i) => view.screen(1, 0)[i] - view.screen(0, 0)[i])) *
        (carried.hide ? 0.8 : 1.25),
    ),
    at = (x, [l, t], k = 1) => {
      x.style.width = x.style.height = size + 'px';
      x.style.transform = `translate(${l - size / 2}px, ${t - size / 2}px) scale(${k})`;
    };
  if (carried.fly) {
    const k = ease((now - carried.fly) / 460),
      p = [carried.x[0] + (b[0] - carried.x[0]) * k, carried.x[1] + (b[1] - carried.x[1]) * k];
    at(el, p, 1 + 0.25 * Math.sin(k * Math.PI));
    gh.style.opacity = ring.style.opacity = 0;
    if (k >= 1) put();
    return;
  }
  if (carried.id != null) {
    at(el, carried.x, 1.15);
    gh.style.opacity = 0;
  } else {
    if (carried.x) {
      carried.x = carried.x.map((v, i) => v + (a[i] - v) * 0.2);
      if (Math.hypot(carried.x[0] - a[0], carried.x[1] - a[1]) < 1) carried.x = null;
    }
    at(el, carried.x ?? a);
    const k = still ? 0 : ((now - carried.t0) % 3400) / 3400,
      g = ease(k / 0.5);
    gh.style.opacity = now > carried.t0 && k > 0 && k < 0.8 ? 0.55 * Math.min(1, k * 12, (0.8 - k) * 8) : 0;
    at(gh, [a[0] + (b[0] - a[0]) * g, a[1] + (b[1] - a[1]) * g]);
  }
  ring.style.opacity = 1;
  at(ring, b, (carried.hide ? 1 : 0.72) * (still ? 1 : 1 + 0.09 * Math.sin(now / 260)));
}
const fly = (from) => {
  carried.x = from ?? carried.x ?? rest();
  carried.id = null;
  carried.fly = performance.now() - (still ? 999 : 0);
};
$('thing').addEventListener('pointerdown', (e) => {
  if (!carried || carried.fly || e.button) return;
  e.preventDefault();
  $('thing').setPointerCapture(e.pointerId);
  carried.id = e.pointerId;
  carried.from = [e.clientX, e.clientY];
  carried.x = [e.clientX, e.clientY];
  carried.moved = false;
});
$('thing').addEventListener('pointermove', (e) => {
  if (carried?.id !== e.pointerId) return;
  carried.x = [e.clientX, e.clientY];
  if (Math.hypot(e.clientX - carried.from[0], e.clientY - carried.from[1]) > 8) carried.moved = true;
});
$('thing').addEventListener('pointerup', (e) => {
  if (carried?.id !== e.pointerId) return;
  const b = view.screen(...aim(), 0.1),
    p = view.pick(e.clientX, e.clientY);
  if (
    !carried.moved ||
    Math.hypot(e.clientX - b[0], e.clientY - b[1]) < 90 ||
    (roomAt(p, M)?.id === fix.room && fix.kind !== 'teach')
  )
    return fly([e.clientX, e.clientY]);
  carried.id = null;
  carried.t0 = performance.now() + 1200;
});
$('thing').addEventListener('pointercancel', (e) => {
  if (carried?.id === e.pointerId) carried.id = null;
});

// ——— the night drill: an alarm in the dark, a clock, and a sheet that is gone after two minutes
const LIVE = ['burn', 'mend', 'drill', 'sheet', 'trace'],
  DRILLS = 'on-paper.drills',
  PLACED = 'on-paper.meet',
  past = () => JSON.parse(localStorage.getItem(DRILLS) ?? '[]');
let drill = null,
  lock = null;
const play = (delay, length) => {
  const url = URL.createObjectURL(new Blob([sound(delay, length)], { type: 'audio/wav' })),
    a = new Audio(url);
  a.free = () => {
    a.over = true;
    unbanner();
    a.pause();
    a.removeAttribute('src');
    a.load();
    URL.revokeObjectURL(url);
  };
  return a;
};
function practice() {
  const id = choose(home, past().length);
  mode = 'drill';
  fire = fix = carried = null;
  steps = [];
  left = new Set();
  char.clear();
  const r = id && room(home, id),
    at = r && [r.x + r.w / 2, r.y + r.h / 2];
  drill = {
    phase: 'meet',
    id,
    at,
    meet: localStorage.getItem(PLACED),
    out: {},
    woken: [],
    far: r
      ? Math.max(
          ...home.rooms.flatMap((q) =>
            [
              [q.x, q.y],
              [q.x + q.w, q.y],
              [q.x, q.y + q.h],
              [q.x + q.w, q.y + q.h],
            ].map(([x, y]) => Math.hypot(x - at[0], y - at[1])),
          ),
        ) + 2.4
      : 0,
  };
  paint();
  keys();
  if (!id)
    return words({
      say: 'Not yet.',
      who: 'Wherever it burns, somebody is left behind. A drill would only practice that.',
      acts: [
        [
          'What helps?',
          () => {
            drill = null;
            mending();
          },
        ],
        ['Back', leave, true],
      ],
    });
  meet();
}
const hush = () => {
  drill?.audio?.free();
  drill?.try?.free();
  drill = null;
  lock?.release?.();
  lock = null;
  $('told').setAttribute('aria-live', 'polite');
};
function leave() {
  hush();
  if (today) last();
  else whole0();
}
function meet(now) {
  drill.phase = 'meet';
  words(
    {
      say: 'Where will you all meet?',
      who: 'Something that never moves, out in front, well away from the walls.',
      kinds: Object.entries(MEET).map(([k, t]) => [
        t,
        k === drill.meet,
        () => {
          drill.meet = k;
          localStorage.setItem(PLACED, k);
          meet(true);
        },
      ]),
      acts: [...(drill.meet ? [['We meet there', when]] : []), ['Back', leave, true]],
    },
    now,
  );
}
function when() {
  drill.phase = 'when';
  TOGGLE = {
    beep: () => {
      drill.try?.free();
      drill.try = play(0, 4);
      drill.try.play().catch(() => {});
    },
  };
  words({
    say: 'When should it ring?',
    who: `Tell everybody ${home.work ? 'today' : 'tonight'} that it is a drill. Leave this page open, the phone plugged in and loud. <button type="button" data-k="beep">Try the sound</button>`,
    kinds: [
      ['Now', 4],
      ['In a minute', 60],
      ['In 10 minutes', 600],
      ['In half an hour', 1800],
      ['In an hour', 3600],
    ].map(([t, s]) => [t, undefined, () => begin(s)]),
    acts: [['Back', () => meet(), true]],
  });
}
/** Must run inside the tap itself: browsers only let a page make a sound from a touch. From here on the file keeps the time, not the page. */
function begin(delay) {
  drill.try?.free();
  const d = drill,
    a = play(delay);
  Object.assign(d, { phase: 'wait', delay, audio: a, t0: Date.now(), mute: false });
  const again = () => {
    if (a.over || drill !== d || a.ended) return;
    const at = (Date.now() - d.t0) / 1e3;
    if (at < delay + 240) {
      a.currentTime = at;
      a.play().then(
        () => {
          d.mute = false;
          dark();
        },
        () => {
          d.mute = true;
          dark();
        },
      );
    }
  };
  a.play().catch(() => {
    d.mute = true;
    dark();
  });
  a.addEventListener('pause', () => setTimeout(again, 400));
  a.addEventListener('timeupdate', tick);
  d.again = again;
  a.addEventListener('playing', () => drill === d && banner());
  banner();
  awake();
  dark();
}
/** A locked phone shows every page that plays sound as a music player. So the player says what it is: when the alarm rings, and then what burns and where to meet. */
const session = window.MediaMetadata && navigator.mediaSession,
  HANDS = ['pause', 'play', 'stop'];
function cover(hot) {
  const c = document.createElement('canvas'),
    g = c.getContext('2d'),
    k = 400 / Math.max(art.width, art.height);
  c.width = c.height = 512;
  g.fillStyle = hot ? '#ff7a1a' : '#1420a8';
  g.fillRect(0, 0, 512, 512);
  g.translate(256, 256);
  g.rotate(-0.07);
  g.shadowColor = '#0008';
  g.shadowBlur = 26;
  g.shadowOffsetY = 14;
  g.drawImage(art, (-art.width * k) / 2, (-art.height * k) / 2, art.width * k, art.height * k);
  return c.toDataURL('image/png');
}
function banner() {
  if (!session || !drill?.audio || drill.audio.over) return;
  const d = drill,
    rings = d.phase === 'ring',
    at = new Date(d.t0 + d.delay * 1e3).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
    long = rings ? GONE : d.delay,
    now = rings ? (Date.now() - d.bell) / 1e3 : d.audio.currentTime;
  if (d.shown !== d.phase) {
    d.shown = d.phase;
    session.metadata = new MediaMetadata({
      title: rings ? `${room(home, d.id).the} is burning` : `The alarm rings at ${at}`,
      artist: rings ? `Everyone to the ${MEET[d.meet].toLowerCase()}` : 'Fire drill. Leave this playing',
      artwork: [{ src: cover(rings), sizes: '512x512', type: 'image/png' }],
    });
    // Pause cannot spoil the wait. Once it rings, pause means quiet: the clock runs on.
    for (const h of HANDS)
      try {
        session.setActionHandler(h, () => {
          if (drill !== d) return;
          if (d.phase === 'ring') {
            d.audio.muted = h !== 'play';
            called();
          }
          if (d.audio.paused) d.again();
        });
      } catch {
        /* this browser has no such button */
      }
  }
  try {
    session.setPositionState({ duration: long, position: Math.max(0, Math.min(long, now)), playbackRate: 1 });
  } catch {
    /* no bar here */
  }
}
function unbanner() {
  if (!session) return;
  session.metadata = null;
  for (const h of HANDS)
    try {
      session.setActionHandler(h, null);
    } catch {
      /* never had it */
    }
  try {
    session.setPositionState();
  } catch {
    /* no bar here */
  }
}
const awake = () => {
  if (drill?.audio && !document.hidden)
    navigator.wakeLock?.request('screen').then(
      (l) => {
        if (drill?.audio) lock = l;
        else l.release();
      },
      () => {},
    );
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !drill?.audio) return;
  awake();
  tick();
  if (drill.audio.paused) drill.again();
});
const waitFor = () => {
  const s = drill.delay - (drill.audio.paused ? (Date.now() - drill.t0) / 1e3 : drill.audio.currentTime),
    m = Math.ceil(s / 60);
  return [s, s > 50 ? `It rings in ${m === 1 ? 'a minute' : m + ' minutes'}.` : 'It rings any moment.'];
};
function dark() {
  if (drill?.phase !== 'wait') return;
  drill.told = waitFor()[1];
  words(
    {
      say: drill.told,
      who: drill.mute
        ? '<i>The sound was stopped.</i> Another app took it, or the page may not play.'
        : matchMedia('(pointer: coarse)').matches
          ? `${home.work ? 'Go on working' : 'Good night'}. On the lock screen it looks like a music player: leave it playing.`
          : `${home.work ? 'Go on working' : 'Good night'}.`,
      acts: [...(drill.mute ? [['Turn it back on', () => drill.again()]] : []), ['Call it off', leave, true]],
    },
    true,
  );
}
/** Runs from the picture, from a slow clock and from the sound itself, so that a sleeping page still catches the first beep. */
function tick() {
  if (!drill?.audio) return;
  if (drill.phase === 'wait') {
    const [s, t] = waitFor();
    if (s <= 0) return ring(Date.now() + s * 1e3);
    if (t !== drill.told) dark();
  } else if (drill.phase === 'ring') {
    const t = clock((Date.now() - drill.bell) / 1e3);
    if ($('say').textContent !== t) $('say').textContent = t;
  }
}
setInterval(tick, 500);
const people = (f) => home.people.map((p) => [p.tag ?? p.name, p]).map(([n, p]) => f(n, p));
function ring(bell) {
  Object.assign(drill, { phase: 'ring', bell });
  $('told').setAttribute('aria-live', 'off');
  banner();
  called();
}
function called() {
  const o = drill.out;
  words(
    {
      say: clock((Date.now() - drill.bell) / 1e3),
      who: `${orders(home, drill.id, drill.meet)} ${home.work ? 'Touch each room when everybody from it is there.' : 'Touch each name as they arrive.'}`,
      kinds: people((n, p) => [
        o[p.id] == null ? cap(n) : `${cap(n)} ${clock(o[p.id])}`,
        o[p.id] != null,
        () => {
          if (o[p.id] == null) o[p.id] = (Date.now() - drill.bell) / 1e3;
          else delete o[p.id];
          drill.last = p.id;
          feet();
          if (home.people.every((q) => o[q.id] != null)) here();
          else called();
        },
      ]),
      acts: [
        [
          drill.audio.muted ? 'Sound on' : 'Sound off',
          () => {
            drill.audio.muted = !drill.audio.muted;
            called();
          },
          true,
        ],
        ['Call it off', leave, true],
      ],
    },
    true,
  );
}
const feet = () => {
  steps = night(home, drill.id)
    .filter((p) => drill.out[p.id] != null && p.path)
    .flatMap((p) => trail(p));
  paint();
};
function here(now) {
  drill.phase = 'woken';
  drill.audio.muted = true;
  $('told').setAttribute('aria-live', 'polite');
  const w = drill.woken;
  words(
    {
      say: home.work ? 'Who had to be told?' : 'Who had to be woken up?',
      who: home.work ? 'Touch the rooms where nobody noticed the alarm.' : 'Touch the names.',
      kinds: people((n, p) => [
        cap(n),
        w.includes(p.id),
        () => {
          drill.woken = w.includes(p.id) ? w.filter((x) => x !== p.id) : [...w, p.id];
          here(true);
        },
      ]),
      acts: [
        [w.length ? 'That’s all' : 'Nobody', told],
        [
          'Someone is missing',
          () => {
            delete drill.out[drill.last];
            drill.phase = 'ring';
            drill.audio.muted = false;
            feet();
            $('told').setAttribute('aria-live', 'off');
            called();
          },
          true,
        ],
      ],
    },
    now,
  );
}
function told() {
  const all = past(),
    o = outcome(home, drill.out, all.at(-1)?.total, drill.woken);
  drill.phase = 'over';
  drill.audio.free();
  lock?.release?.();
  lock = null;
  localStorage.setItem(
    DRILLS,
    JSON.stringify([...all, { at: Date.now(), total: Math.round(o.total), woken: drill.woken.length }]),
  );
  words({
    say: o.say,
    who: o.who,
    acts: [
      ['Next drill', practice],
      [onto(), fridge, true],
      ['Done', leave, true],
    ],
  });
}
/** How far the sheet has burned: everything, two minutes after the first beep. */
const eaten = () => {
  if (!drill?.bell) return 0;
  const t = drill.phase === 'ring' ? (Date.now() - drill.bell) / 1e3 : Math.max(...Object.values(drill.out));
  return (view.flat ? 1.05 : 0.35) + drill.far * Math.min(1, t / GONE) ** 1.25;
};
const yard = () => {
  const r = home.rooms.find((q) => exits(q).some((e) => !e.back)),
    e = exits(r).find((q) => !q.back);
  return spot(r, e.side, e.at, 1.95);
};
function sign() {
  const el = $('place'),
    on = mode === 'drill' && drill?.meet && drill.id;
  if (el.hidden === !on && el.dataset.k === (on ? drill.meet : '')) {
    if (!on) return;
  } else {
    el.hidden = !on;
    el.dataset.k = on ? drill.meet : '';
    if (!on) return;
    el.innerHTML = PLACE[drill.meet];
  }
  const u = Math.hypot(...[0, 1].map((i) => view.screen(1, 0)[i] - view.screen(0, 0)[i])),
    w = Math.max(54, u * 1.7),
    [x, y] = view.screen(...yard(), 0.1);
  el.style.width = w + 'px';
  el.style.height = w * 1.2 + 'px';
  el.style.transform = `translate(${x - w / 2}px, ${y - w * 0.6}px) rotate(-3deg)`;
}

// ——— the sheet for the fridge
let page = null;
/** Two ways out of every room somebody is in. The page may lay the floors out in another way than the table does. */
const ways = (home) => {
  const beds = home.people.filter((p, i) => home.people.findIndex((q) => q.room === p.room) === i),
    walked = [],
    /** Where somebody else's steps already are, no more are drawn. */
    fresh = (f) => !walked.some((q) => Math.hypot(q.x - f.x, q.y - f.y) < 0.24),
    gates = home.rooms.flatMap((r) => exits(r).map((gate) => ({ via: r.id, gate })));
  return beds.flatMap((p) => {
    const r = room(home, p.room),
      // the nearest door, and the way to go when that one is cut off
      first = wayOut(home, p.room),
      to = (g) => g && { ...g, path: route(home, p.room, (x) => x === g.via).path },
      others = gates
        .filter((g) => first && g.gate !== first.gate)
        .map(to)
        .sort((a, b) => a.path.length - b.path.length),
      second = windowWorks(r) ? { via: r.id, path: [], gate: look(r) } : others[0],
      // at work many people take the same way: one line of steps to the nearest door is enough
      shown = home.work ? [first ?? second] : [first, second];
    return shown.filter(Boolean).flatMap((w) => {
      const own = trail({ ...p, ...w }, home).filter(fresh);
      walked.push(...own);
      return own;
    });
  });
};
async function fridge() {
  hush();
  mode = 'sheet';
  fire = fix = carried = null;
  steps = [];
  char.clear();
  keys();
  const mine0 = (page = {}),
    need = home.work
      ? home.rooms.filter((r) => r.check).map((r) => r.name)
      : (today ?? home).people.filter((p) => p.help).map((p) => room(home, p.room).name),
    flat = arrange(home, { asp: 1.9 }),
    made = await sheet(flat, {
      steps: ways(flat),
      todo: closing(home, done).todo,
      meet: localStorage.getItem(PLACED),
      drills: past(),
      asleep: [...new Set(need)],
    }),
    blob = await new Promise((ok) => made.cv.toBlob(ok, 'image/png'));
  if (page !== mine0 || mode !== 'sheet') return;
  const file = new File([blob], 'on-paper.png', { type: 'image/png' }),
    el = $('page');
  if (el.src) URL.revokeObjectURL(el.src);
  el.src = URL.createObjectURL(blob);
  el.alt = made.say;
  await el.decode().catch(() => {});
  if (page !== mine0 || mode !== 'sheet') return;
  Object.assign(page, made, { shown: true });
  const send = navigator.canShare?.({ files: [file] })
    ? ['Send it', () => navigator.share({ files: [file] }).catch(() => {}), true]
    : [
        'Save it',
        () => {
          const a = document.createElement('a');
          a.href = el.src;
          a.download = 'on-paper.png';
          a.click();
        },
        true,
      ];
  words({
    say: 'Now put it on real paper.',
    who: home.work
      ? 'By the door everybody uses. It does not replace the evacuation plan the law may ask of you.'
      : 'Where everybody walks past. The empty lines are for a pen.',
    acts: [['Print it', () => print()], send, ['Back', () => (today ? last() : whole0()), true]],
  });
}
/** Lays the sheet on the table: beside the words, or between them and the buttons. */
function lay() {
  const el = $('page'),
    on = mode === 'sheet' && !!page?.shown;
  if (el.hidden === on) el.hidden = !on;
  if (!on) return;
  const wide = view.wide,
    a = wide ? view.H * 0.06 : gap[0] + 18,
    b = wide ? view.H * 0.94 : gap[1] - 20,
    h = Math.max(120, Math.min(b - a, ((wide ? view.W * 0.46 : view.W - 56) * HIGH) / WIDE)),
    w = (h * WIDE) / HIGH;
  el.style.width = w + 'px';
  el.style.height = h + 'px';
  el.style.transform = `translate(${(wide ? view.W * 0.66 : view.W / 2) - w / 2}px, ${(a + b) / 2 - h / 2}px)`;
}

// ——— building: rooms unfold out of rooms, then four short questions
const OWN = ['ours', 'mine'],
  ROOMS = ['hall', 'living', 'kitchen', 'bath', 'flight', 'other'],
  SLEEPERS = ['mine', 'ours', 'kid', 'elder', 'adult'],
  ELSE = ['store', 'galley', 'rest', 'office', 'meet', 'staff', 'way', 'flight', 'space'],
  kindOf = (k) => KINDS[k] ?? WORK[k],
  mineIn = (p) => !!p.work || p.rooms.some((r) => OWN.includes(r.kind));
/** `fresh`: the chosen room was only just unfolded. `bed`: the page is asking where you sleep. `begun`: this drawing already replaced the saved one. */
let fresh = false,
  bed = false,
  begun = false,
  /** `cur`: which way out is being moved. `level`: which floor is being drawn. `up`: where new stairs lead. */
  cur = 'front',
  level = 0,
  up = 1,
  TOGGLE = {};

function store() {
  if (!begun && plan.rooms.length < 2) return;
  begun = true;
  localStorage.setItem(SAVED(plan.work), JSON.stringify(plan));
  if (kept().length && JSON.parse(localStorage.getItem(KEPT)).own) localStorage.removeItem(KEPT);
}
function build(from) {
  mode = 'build';
  fire = null;
  own = true;
  today = fix = carried = null;
  done = [];
  char.clear();
  scorch.clear();
  steps = [];
  left = new Set();
  plan = from ?? start();
  // an empty sheet replaces the saved home only once a second room is on it
  begun = (from?.rooms.length ?? 0) > 1;
  sel = held = null;
  fresh = bed = false;
  level = 0;
  folds.clear();
  redraw();
  prompt();
  keys();
}
/** The first question about a place of work: it decides which rooms are likely. */
function whichPlace() {
  build(start('shop'));
  mode = 'floor';
  words({
    say: 'What kind of place is it?',
    who: 'Where people work, nobody sleeps. The question is who gets told, and whether the back door opens.',
    kinds: Object.entries(PLACES).map(([k, p]) => [p.name, undefined, () => build(start(k))]),
    acts: [['Back', front, true]],
  });
  keys();
}
/** The home as it looks right now, with the room under the finger already on it. */
function redraw() {
  home = finish(held?.made ? commit(plan, held.made) : plan);
  paint();
}
/** One change to the drawing: saved, drawn, and the next words. */
function change(next, now, note) {
  plan = spread(next);
  if (!plan.rooms.some((r) => sheetOf(r) === level)) level = 0;
  store();
  redraw();
  prompt(now, note);
  keys();
}

/** The floors as words to touch, where the screen is too small to draw them all at once. */
const floors = () =>
  crowded()
    ? [0, 1, 2, -1]
        .filter((k) => plan.rooms.some((r) => sheetOf(r) === k))
        .map((k) => [
          STOREY[k] ?? 'Entrance floor',
          k === level,
          () => {
            level = k;
            if (mode === 'build') {
              sel = null;
              fresh = false;
            }
            again();
            keys();
          },
        ])
    : [];
/** The button to the next question. Where the floors are shown one at a time, it goes through all of them first. */
let seen = new Set();
function onward(text, next) {
  seen.add(level);
  const rest =
    crowded() && [0, 1, 2, -1].find((k) => !seen.has(k) && plan.rooms.some((r) => sheetOf(r) === k));
  if (!Number.isInteger(rest)) return [text, next];
  return [
    `Now ${(STOREY[rest] ?? 'the entrance floor').toLowerCase()}`,
    () => {
      level = rest;
      again();
      keys();
    },
  ];
}
/** A question about every floor starts at the front door. */
function ask0(m) {
  mode = m;
  sel = null;
  level = 0;
  seen = new Set();
}
/** The words of this screen once more, after something on the plan has changed. */
const again = (note) =>
  ({
    build: prompt,
    doors: doorWords,
    ways: wayWords,
    windows: askWindows,
    put: putWords,
    alarms: alarmWords,
    stairs: stairWords,
    steps: stepWords,
    trace: traceWords,
  })[mode]?.(true, note);

/** What to say while rooms are being unfolded. `note` answers a move that could not work. */
function prompt(now, note = '') {
  const r = sel && plan.rooms.find((q) => q.id === sel),
    hey = note && `<i>${note}</i> `,
    wall = across(plan);
  if (wall.length) {
    const next = wall.reduce(remove, plan),
      n = plan.rooms.length - next.rooms.length,
      f = plan.front,
      better = nearest(plan, places(plan, 'front'), spot(room(plan, f.room), f.side, f.at)),
      clearing = [
        'Clear the way',
        () => {
          sel = null;
          fresh = bed = false;
          change(next);
        },
        !!better,
      ];
    return words(
      {
        say: 'Your front door has to lead outside.',
        who: `A room stands right in front of it. ${better ? 'The door can go to another wall, or the room can go.' : n === 1 ? '' : `Clearing the way also takes the rooms you only reach through it, ${n} in all.`}`,
        acts: [
          ...(better
            ? [['Move the door', () => (change(place(plan, 'front', better)), askWays('build'))]]
            : []),
          clearing,
          ['Start over', () => build(start(plan.work)), true],
        ],
      },
      now,
    );
  }
  if (!bed && unsure()) return askOpen(r, now, hey);
  if (bed)
    return r
      ? askWho(r, now)
      : words(
          {
            say: 'Where do you sleep?',
            who: `${hey}Touch that room. If it is not here yet, unfold it first.`,
            acts: [
              [
                'Back',
                () => {
                  bed = false;
                  prompt();
                },
                true,
              ],
            ],
          },
          now,
        );
  if (r) return fresh || plan.rooms.length < 2 ? nameIt(r, now) : amend(r, now, hey);
  const r0 = plan.rooms[0];
  if (plan.rooms.length < 2)
    return words(
      {
        say: `Start at ${plan.work ? 'the' : 'your'} front door.`,
        who: `${hey}This is the ${kindOf(r0.kind).name.toLowerCase()} behind it, seen from above. Touch a paper flap where the next room is, and it unfolds. Or bring a plan you already have.`,
        acts: [
          bringOne(),
          [
            plan.work ? 'Change this room' : 'This isn’t a hall',
            () => {
              sel = plan.front.room;
              prompt();
            },
            true,
          ],
          ...(!begun && saved(plan.work)
            ? [[plan.work ? 'Bring my plan back' : 'Bring my home back', () => build(saved(plan.work)), true]]
            : []),
        ],
      },
      now,
    );
  const slept = mineIn(plan),
    n = plan.rooms.length,
    tip =
      n >= MOST
        ? 'This sheet holds no more rooms.'
        : plan.rooms.at(-1).kind === 'stairs'
          ? 'What unfolds from the stairs is one floor up.'
          : slept
            ? plan.work
              ? 'Add every room people go into, the restroom and the storeroom too. To change a room, touch it.'
              : 'Add every room where somebody sleeps, and the way to it. To change a room, touch it.'
            : n === 2
              ? 'Touch a flap where the next room is, or pull it out for a bigger one. Sizes can be rough.'
              : 'Go on until you reach the room where you sleep.';
  words(
    {
      say:
        n >= MOST
          ? plan.work
            ? 'That’s a big place.'
            : 'That’s a big home.'
          : slept
            ? 'Any more rooms?'
            : n === 2
              ? 'What comes next?'
              : 'And the next room?',
      who: hey + tip,
      kinds: floors(),
      acts: [
        slept
          ? [plan.work ? 'That’s the whole place' : 'That’s my home', askDoors]
          : [
              'That’s all the rooms',
              () => {
                bed = true;
                prompt();
              },
              true,
            ],
        ...(bare() ? [['Use a plan of this floor', pickFile, true]] : []),
        ...(climbs().length ? [['Another floor', askStairs, true]] : []),
        ['Start over', () => build(start(plan.work)), true],
      ],
    },
    now,
  );
}
/** The names a room can have: what it is, or who sleeps in it. */
function names(r) {
  // a name that is only a guess is still free
  const taken = OWN.find((k) => plan.rooms.some((q) => q.kind === k && q !== r && !q.guess)),
    pick = (k) => {
      sel = null;
      fresh = false;
      const next = likely(
          edit(plan, r.id, {
            kind: k,
            // windows that were put in by hand or seen on a picture stay, and a room that has none on the picture gets none
            window: (r.window && !!r.glass) || (r.seen ? r.window : undefined),
            asked: true,
            guess: undefined,
          }),
        ),
        // stairs that lead nowhere yet lead up
        high = k === 'flight' && !next.doors.some((d) => d.stairs && [d.a, d.b].includes(r.id));
      raise((high && storey(next, r.id, 1)) || next);
    };
  if (plan.work)
    return [...new Set([...PLACES[plan.work].rooms, ...ELSE])].map((k) => [
      WORK[k].name,
      k === r.kind,
      () => pick(k),
    ]);
  return [
    ...(r.kind === 'stairs' ? ROOMS.toSpliced(4, 1, 'stairs') : ROOMS).map((k) => [
      KINDS[k].name,
      k === r.kind,
      () => pick(k),
    ]),
    'Or who sleeps here?',
    ...SLEEPERS.filter((k) => !OWN.includes(k) || !taken).map((k) => [
      KINDS[k].who,
      k === r.kind,
      () => pick(k),
    ]),
  ];
}
/** Takes in a home that may have one more floor, and turns to that floor. */
function raise(next) {
  const more = next.rooms.length > plan.rooms.length && next.rooms.at(-1);
  if (!more) return change(next);
  level = sheetOf(more);
  fallen = { id: more.id, t0: performance.now() };
  change(next, false, `${STOREY[level]} is a sheet of its own. Go on with its rooms, or use a plan of that floor.`);
}
let fallen = null,
  glide = null;
/** Which ways stairs could still lead: 1 up, -1 down. */
const climbs = () =>
  plan.rooms.length >= MOST
    ? []
    : [1, -1].filter((d) =>
        plan.rooms.some(
          (r) => STOREY[sheetOf(r) + d] && !plan.rooms.some((q) => sheetOf(q) === sheetOf(r) + d),
        ),
      );
function askStairs() {
  mode = 'stairs';
  sel = null;
  if (!climbs().includes(up)) up = climbs()[0];
  stairWords();
  keys();
}
function stairWords(now, note = '') {
  words(
    {
      say: 'Where do the stairs start?',
      who: `${note && `<i>${note}</i> `}Touch the room they stand in. The other floor gets a sheet of its own.`,
      kinds: [
        ...climbs().map((d) => [
          d > 0 ? 'They go up' : 'They go down',
          d === up,
          () => {
            up = d;
            stairWords(true);
          },
        ]),
        ...(crowded() ? ['Now showing', ...floors()] : []),
      ],
      acts: [['Back', () => resume(), true]],
    },
    now,
  );
}
/** Back to unfolding rooms, on the same floor. */
function resume(note) {
  const was = level;
  mode = 'build';
  sel = null;
  fresh = false;
  level = was;
  prompt(false, note);
  keys();
}
function stairsAt(r) {
  const next = storey(plan, r.id, up);
  if (!next) return stairWords(true, `There is already a floor ${up > 0 ? 'above' : 'below'} that room.`);
  mode = 'build';
  raise(next);
}
const settle = () => {
  sel = null;
  fresh = false;
  change(plan);
};
const takeAway = (r) => {
  const n = falls(plan, r.id) - 1;
  return [
    n ? `Remove it and ${n === 1 ? 'the room' : `the ${n} rooms`} behind it` : 'Remove it',
    () => {
      sel = null;
      fresh = false;
      change(remove(plan, r.id));
    },
    true,
  ];
};
function nameIt(r, now) {
  const first = r.id === plan.front.room,
    blank = r.kind === 'other' || r.kind === 'space';
  words(
    {
      say: first ? 'What is this room?' : blank ? 'What room is this?' : `Is this ${kindOf(r.kind).ask}?`,
      who: first
        ? 'The one right behind your front door.'
        : blank
          ? 'Touch what it is.'
          : 'If not, touch what it is.',
      kinds: names(r),
      acts: first
        ? [['Back', settle, true]]
        : [
            [blank ? 'Just a room' : 'Yes', () => change(edit(plan, r.id, { asked: true }), settle())],
            takeAway(r),
          ],
    },
    now,
  );
}
/** Another name for a room that is there already. */
function rename(r) {
  words({
    say: 'What is this room?',
    who: r.id === plan.front.room ? 'The one right behind your front door.' : 'Touch what it is.',
    kinds: names(r),
    acts: [['Back', () => prompt(), true]],
  });
}
/** A room touched later: everything about it can be changed. */
function amend(r, now, hey = '') {
  const h = finish(plan).rooms.find((q) => q.id === r.id),
    first = r.id === plan.front.room,
    inner = plan.doors.filter((d) => !d.stairs),
    link = inner.find((d) => d.b === r.id) ?? inner.find((d) => d.a === r.id),
    { rooms: near } = only(plan, sheetOf(r)),
    wide = SIDES.some((s) => facing(near, r, s).some(([a, b]) => b - a >= 1)),
    word = (k, t) => `<button type="button" data-k="${k}">${t}</button>`;
  TOGGLE = {
    door: () =>
      change({ ...plan, doors: plan.doors.map((d) => (d === link ? { ...d, open: !d.open } : d)) }, true),
    window: () => change(edit(plan, r.id, { window: !h.window }), true),
    front: () => askWays('build'),
  };
  const n = panes(h).length,
    has = [
      first
        ? word('front', 'your front door')
        : link && word('door', link.open ? 'an open doorway' : 'a door'),
      wide && word('window', n > 1 ? `${num(n)} windows that open` : n ? 'a window that opens' : 'no window'),
    ].filter(Boolean);
  words(
    {
      say: `${h.name}.`,
      who: `${hey || 'Pull a wall to make it bigger or smaller.'}${has.length ? ` It has ${has.join(' and ')}: touch the words to change that.` : ''}`,
      acts: [
        ['Done', settle],
        ...(spots('door', r.id).length ? [['Add a door', () => askPut('door', r.id), true]] : []),
        ...(spots('window', r.id).length ? [['Add a window', () => askPut('window', r.id), true]] : []),
        ['Rename it', () => rename(r), true],
        ...(first ? [] : [takeAway(r)]),
      ],
    },
    now,
  );
}
/** One more door or window for a room. `what` it is, `room` it is for, and the one that was put in or touched last: a door by its number in `doors` or `backs`, a window by its number in the room. */
let adding = null;
const MANY = 4;
/** The stretches of wall that can take it. A door in an outer wall is one more way out. */
const spots = (what, id) =>
  what === 'window'
    ? places(plan, 'window', id)
    : [
        ...gaps(plan, id),
        ...((plan.backs?.length ?? 0) < MANY ? places(plan, 'back').filter((q) => q.room === id) : []),
      ];
function askPut(what, id) {
  mode = 'put';
  sel = id;
  adding = { what, room: id };
  putWords();
  keys();
}
function putWords(now, note = '') {
  const { what, room: id, door, back, pane } = adding,
    d = plan.doors[door],
    b = plan.backs?.[back],
    chosen = d ?? b ?? pane !== undefined,
    more = spots(what, id).length > 0,
    hey = note && `<i>${note}</i> `,
    low = (q) => q.the.replace(/^The|^That|^Your/, (m) => m.toLowerCase()),
    name = (q) => low(finish(plan).rooms.find((r) => r.id === q)),
    set = (list, i, v) => () =>
      revise({ ...plan, [list]: plan[list].map((q, k) => (k === i ? { ...q, ...v } : q)) }),
    away = () => {
      if (d && shut(plan, d).length)
        return putWords(true, `That is the only way into ${name(shut(plan, d)[0])}.`);
      adding = { what, room: id };
      revise(
        d
          ? { ...plan, doors: plan.doors.filter((q) => q !== d) }
          : b
            ? drop0(plan, back)
            : wallUp(plan, id, pane),
      );
    };
  words(
    {
      say: d
        ? `A door to ${name(d.a === id ? d.b : d.a)}.`
        : b
          ? `${cap(GATE[b.type].replace(/^the /, 'a '))} from ${name(id)}.`
          : chosen
            ? `A window in ${name(id)}.`
            : `Where is the ${what}?`,
      who: chosen
        ? `${hey}Pull it along the wall to where it is.${more ? ' For one more, touch a dashed wall.' : ''}`
        : `${hey}Touch a dashed wall.${what === 'door' ? ' In an outer wall it is one more way out.' : ''}`,
      kinds: d
        ? [
            ['With a door', !d.open, set('doors', door, { open: false })],
            ['Just an opening', !!d.open, set('doors', door, { open: true })],
          ]
        : b
          ? [
              ['door', 'A back door'],
              ['escape', 'A fire escape'],
              ['balcony', 'A balcony'],
            ].map(([k, t]) => [t, b.type === k, set('backs', back, { type: k })])
          : null,
      acts: [
        [
          chosen ? 'Done' : 'Back',
          () => {
            mode = 'build';
            sel = id;
            fresh = false;
            prompt();
            keys();
          },
          !chosen,
        ],
        ...(chosen ? [['Take it away', away, true]] : []),
      ],
    },
    now,
  );
}
/** Puts it where the wall was touched. A touch on the room next door means the wall between the two. */
function putAt(p) {
  const { what, room: id } = adding,
    list = spots(what, id),
    over = roomAt(p),
    next = over && over.id !== id ? list.filter((q) => [q.a, q.b].includes(over.id)) : [],
    to = nearest(plan, next.length ? next : list, p);
  if (!to || (!next.length && to.far > (over ? reach(over) : 2.4)))
    return putWords(true, list.length ? '' : 'No other wall has space for it.');
  putIn(to);
}
function putIn(to) {
  const { what, room: id } = adding;
  if (what === 'window') {
    adding = { what, room: id, pane: panes(room(home, id)).length };
    return revise(place(plan, 'window', to));
  }
  adding = to.b
    ? { what, room: id, door: plan.doors.length }
    : { what, room: id, back: plan.backs?.length ?? 0 };
  revise(to.b ? pierce(plan, to) : place(plan, 'back', to));
}
/** How far from a wall, inside a room, a touch still means the wall and not the room. */
const reach = (r) => Math.min(0.9, Math.min(r.w, r.h) * 0.24);
function askWho(r, now) {
  const as = (k) => () => {
    bed = false;
    sel = null;
    change(edit(plan, r.id, { kind: k, window: r.seen ? r.window : undefined, asked: true }));
    askDoors();
  };
  words(
    {
      say: 'Who sleeps there?',
      kinds: OWN.toReversed().map((k) => [KINDS[k].who, undefined, as(k)]),
      acts: [
        [
          'Back',
          () => {
            sel = null;
            prompt();
          },
          true,
        ],
      ],
    },
    now,
  );
}

// ——— a plan that exists already: its picture is laid on the table, and paper falls on every room of it
/** Where the picture's rooms go: the home without them, and the sheet they belong to. `pickedOne`: the next touch chooses a floor. */
let base = null,
  pickedOne = false,
  heard = '';
/** A document of several pages: they are spread out on the table, and a touch says which ones show a floor, the one with the front door first. */
let leaves = null,
  picked = [],
  // which of them is being read, and what those before it gave: the papers as they lay there, and the floors made of them
  turn = 0,
  earlier = [],
  coming = 0;
/** The place on the screen for the picture, and for the pages. */
const ground = () =>
    view.wide
      ? { x: view.W * 0.375, y: view.H * 0.11, w: view.W * 0.59, h: view.H * 0.82 }
      : { x: 16, y: gap[0] + 16, w: view.W - 32, h: Math.max(150, gap[1] - gap[0] - 34) },
  /** How wide a page may be for all of them to be in sight, as long as something can be made out on it. */
  leafWide = (w, h) => {
    const n = leaves?.count ?? 1,
      least = view.wide ? 150 : 96;
    let best = least;
    for (let cols = 1; cols <= n; cols++) {
      const rows = Math.ceil(n / cols);
      best = Math.max(best, Math.min((w - 24) / cols - 26, ((h - 34) / rows - 46) * 0.707));
    }
    return Math.floor(Math.min(best, w - 40));
  };
const tracer = tracing({
    canvas: $('photo'),
    room: ground,
    changed: (what) => {
      if (what === 'small' && heard === 'part') return;
      heard = what;
      if (mode !== 'trace') return;
      traceWords(what !== 'read', what === 'bare' ? 'I see no walls around that spot.' : '');
      keys();
    },
  }),
  /** The floor on the table is still empty: one room, and nothing hangs on it but the stairs that lead here. */
  bare = () =>
    mode === 'build' &&
    only(plan, level).rooms.length === 1 &&
    (level
      ? plan.doors.filter((d) => [d.a, d.b].includes(only(plan, level).rooms[0].id)).length === 1
      : plan.rooms.length === 1);
const file = document.createElement('input');
file.type = 'file';
file.accept = 'image/*,application/pdf,.pdf';
file.onchange = () => {
  bring(file.files[0]);
  file.value = '';
};
const pickFile = () => file.click();
/** Takes in a picture or a PDF, wherever it comes from: the button, a file dropped on the page, or the clipboard. */
async function bring(image) {
  if (!image) return;
  if (!atStart() || !saved()) return onTable(image);
  words({
    say: 'You already drew a home.',
    who: 'The new plan takes its place.',
    acts: [
      ['Use the new plan', () => onTable(image)],
      ['Keep my home', front, true],
    ],
  });
}
async function onTable(image) {
  if (mode !== 'trace') {
    const first = atStart();
    if (LIVE.includes(mode) || !plan) build(start());
    if (!bare()) return;
    base = level ? { plan, sheet: level } : { work: plan.work, sheet: 0, from: plan, first };
  }
  putAway();
  mode = 'trace';
  sel = null;
  pickedOne = false;
  heard = 'open';
  traceWords();
  keys();
  const me = coming;
  let doc = null;
  try {
    if (await isPdf(image).catch(() => false)) doc = await pages(image);
  } catch (e) {
    if (me === coming) refuse(e.why);
    return;
  }
  if (me !== coming) return doc?.close();
  leaves = doc;
  if (doc?.count > 1) return spreadOut();
  read(doc ? doc.page(1) : image);
}
async function read(from) {
  const me = coming;
  if (!(await tracer.open(from)) && me === coming) refuse();
}
/** `why` a file cannot be used. */
function refuse(why = 'fail') {
  heard = why;
  traceWords();
}
/** Clears the table: the picture, the papers and the document they came from. */
function putAway() {
  coming++;
  tracer.close();
  leaves?.close();
  leaves = null;
  picked = [];
  earlier = [];
  turn = 0;
  leafs.replaceChildren();
}
const leafs = $('pages');
/** All the pages next to each other. They are drawn as they come into sight. */
function spreadOut() {
  tracer.close();
  turn = 0;
  earlier = [];
  heard = 'pages';
  traceWords();
  if (leafs.childElementCount) return;
  const doc = leaves,
    sight = new IntersectionObserver(
      (list) =>
        list.forEach(({ isIntersecting: on, target }) => {
          if (!on) return;
          sight.unobserve(target);
          queue = queue.then(() => leaves === doc && show(target)).catch(() => {});
        }),
      { root: leafs, rootMargin: '300px' },
    );
  let queue = Promise.resolve();
  async function show(leaf) {
    const c = await doc.page(+leaf.dataset.n).picture(480);
    leaf.style.aspectRatio = c.width / c.height;
    leaf.prepend(c);
  }
  for (let n = 1; n <= doc.count; n++) {
    const leaf = document.createElement('button');
    leaf.type = 'button';
    leaf.dataset.n = n;
    leaf.ariaLabel = `Page ${n}`;
    leaf.ariaPressed = false;
    leaf.style.setProperty('--lean', `${((n * 7) % 5) * 0.7 - 1.4}deg`);
    leaf.append(document.createElement('span'));
    leaf.onclick = () => {
      // a floor that is put on top of a home is one page
      if (picked.includes(n)) picked = picked.filter((q) => q !== n);
      else picked = base.sheet || picked.length > 3 ? [n] : [...picked, n];
      traceWords(true);
      mark();
    };
    leafs.append(leaf);
    sight.observe(leaf);
  }
  mark();
}
/** Which pages were touched, and what they are taken for. */
function mark() {
  for (const leaf of leafs.children) {
    const i = picked.indexOf(+leaf.dataset.n);
    leaf.ariaPressed = i >= 0;
    leaf.lastChild.textContent = i < 0 || picked.length < 2 ? '' : i ? 'Another floor' : 'Front door';
  }
}
/** Reads the next of the pages that were touched. */
function readLeaf() {
  heard = 'open';
  tracer.close();
  traceWords();
  keys();
  read(leaves.page(picked[turn]));
}
/** One step back: to the page before, to all the pages, or off the table. */
function backward() {
  if (turn) {
    tracer.lay(earlier[--turn].lay);
    earlier.length = turn;
    heard = 'papers';
    traceWords();
    return keys();
  }
  if (leaves?.count > 1) return spreadOut();
  untrace();
}
const nearly = () => mode === 'trace' || (mode === 'build' && bare()) || atStart();
for (const type of ['dragover', 'drop'])
  addEventListener(type, (e) => {
    if (!e.dataTransfer?.types.includes('Files')) return;
    e.preventDefault();
    if (type === 'drop' && nearly()) bring(e.dataTransfer.files[0]);
  });
addEventListener('paste', (e) => {
  const image = [...(e.clipboardData?.files ?? [])][0];
  if (image && nearly()) bring(image);
});
/** Off the picture, to where the drawing was before, or to the start if there was none. */
function untrace() {
  if (base.first) return exit();
  putAway();
  mode = 'build';
  pickedOne = false;
  plan = base.plan ?? base.from;
  level = base.sheet;
  redraw();
  resume();
}
/** What to say when a file cannot be used. */
const REFUSED = {
  fail: ['I can’t open that file.', 'A photo of the plan will do, a screenshot, or a PDF.'],
  broken: ['I can’t open that PDF.', 'It seems to be damaged. A photo of the plan will do, or a screenshot.'],
  locked: ['That PDF asks for a password.', 'Open it yourself, take a screenshot of the plan, and bring that.'],
  away: ['I can’t open a PDF right now.', 'Your connection is gone. A photo of the plan will do, or a screenshot.'],
};
function traceWords(now, note = '') {
  const back = ['Back', backward, true],
    hey = note && `<i>${note}</i> `;
  if (REFUSED[heard])
    return words({
      say: REFUSED[heard][0],
      who: REFUSED[heard][1],
      acts: [['Choose another file', pickFile], ['Back', untrace, true]],
    });
  if (heard === 'pages')
    return words(
      {
        say: base.sheet ? 'Which page shows this floor?' : 'Which page has your plan?',
        who: base.sheet
          ? 'Touch it.'
          : 'Touch it. If every floor has a page of its own, touch them all, the one with your front door first.',
        acts: [
          ...(picked.length
            ? [[picked.length > 1 ? 'These are my floors' : base.sheet ? 'This is the floor' : 'This is my plan', readLeaf]]
            : []),
          ['Another file', pickFile, true],
          ['Back', untrace, true],
        ],
      },
      now,
    );
  if (heard === 'part')
    return words(
      {
        say: 'Where is the plan?',
        who: 'Draw a frame around it, from corner to corner.',
        acts: [
          [
            'Back',
            () => {
              tracer.frame(false);
              heard = 'papers';
              traceWords();
            },
            true,
          ],
        ],
      },
      now,
    );
  if (!tracer.ready)
    return words(
      {
        say: turn ? 'Reading the next floor.' : 'Reading your plan.',
        who: `The ${leaves ? 'document' : 'picture'} stays with you. It is not sent anywhere.`,
        acts: [back],
      },
      now,
    );
  const n = tracer.count();
  words(
    {
      say: n > 1 ? 'Is there paper on every room?' : 'Lay paper on every room.',
      who:
        hey +
        (note
          ? 'Draw a frame around the room, from corner to corner.'
          : n > 1
            ? 'The hallway too. Touch a bare room to cover it, or draw a frame around it. Touch a paper to take it off, pull its edge to fix its size.'
            : 'I cannot make out the walls here. Touch a room, or draw a frame around it from corner to corner.'),
      acts: [
        ...(n > 1 ? [['Yes, every room', covered]] : []),
        [
          'Show where the plan is',
          () => {
            tracer.frame(true);
            heard = 'part';
            traceWords();
          },
          true,
        ],
        turn ? ['Leave this page out', () => landed([]), true] : [leaves ? 'Another file' : 'Another picture', pickFile, true],
        back,
      ],
    },
    now,
  );
}
/** Every room has its paper. Rooms that do not touch are on two floors, or there is a room missing between them. */
function covered() {
  const all = sheets(tracer.seen),
    big = all.filter((l) => l.length > 2),
    // the first page has the front door; about the others nobody has said yet which floor they are
    one = () => (turn ? whichFloor([all[0]]) : landed([[all[0], base.sheet]]));
  if (all.length < 2) return one();
  const main = new Set(all[0].map((r) => r.of)),
    apart = () => {
      tracer.pick(null, (p) => !main.has(p.of));
      words({
        say: 'Something is missing.',
        who: 'The pale rooms touch no other room. What lies between them, the hallway? Cover it too.',
        acts: [
          [
            'Show me',
            () => {
              tracer.pick(null);
              heard = 'papers';
              traceWords();
            },
          ],
          ['Leave the pale ones out', one, true],
        ],
      });
    };
  if (big.length < 2) return apart();
  words({
    say: big.length > 2 ? 'Are these separate floors?' : 'Are these two floors?',
    who: 'There is bare paper between these rooms.',
    acts: [
      ['Yes, separate floors', () => whichFloor(big)],
      ['No, it is one floor', apart, true],
    ],
  });
}
/** Several floors in one picture: the first touch says which one the front door is on, the next ones where the others are. */
function whichFloor(list, done = []) {
  const left = list.filter((l) => !done.some(([q]) => q === l)),
    pale = (on) => (p) => !on.some((l) => l.some((r) => r.of === p.of)),
    first = base.sheet === 0;
  if (!left.length) return landed(done);
  if (!done.length && !turn) {
    pickedOne = true;
    tracer.pick((p) => {
      pickedOne = false;
      const l = list.find((q) => q.some((r) => r.of === p.of));
      if (!l) return;
      const next = [[l, base.sheet]];
      // onto a home that is there already comes one floor at a time
      if (first) whichFloor(list, next);
      else landed(next);
    });
    keys();
    return words({
      say: first ? 'Which floor has your front door?' : 'Which floor is this?',
      who: 'Touch it.',
      acts: [['Back', () => (tracer.pick(null), (pickedOne = false), traceWords(), keys()), true]],
    });
  }
  const taken = [...earlier.flatMap((k) => k.floors), ...done].map(([, k]) => k),
    // the floor in between may be on a page that is still to come
    free = [1, 2, -1].filter((k) => !taken.includes(k) && (k !== 2 || taken.includes(1) || turn < picked.length - 1));
  if (!free.length) return landed(done);
  tracer.pick(null, pale([left[0]]));
  words({
    say: 'And this floor?',
    who: 'Where is it, seen from your front door?',
    kinds: free.map((k) => [STOREY[k], undefined, () => whichFloor(list, [...done, [left[0], k]])]),
    acts: [['Leave it out', () => whichFloor(list.filter((l) => l !== left[0]), done), true]],
  });
}
/** The papers become rooms. */
function landed(list) {
  const here = list.map(([rooms, sheet]) => [floor(tracer.seen, rooms), sheet]);
  tracer.pick(null);
  if (turn < picked.length - 1) {
    earlier[turn++] = { floors: here, lay: tracer.keep() };
    return readLeaf();
  }
  // from the front door up, then down
  const all = [...earlier.flatMap((k) => k.floors), ...here].sort(([, a], [, b]) => (a < 0 ? 9 : a) - (b < 0 ? 9 : b));
  if (!all.some(([, k]) => k === 1)) for (const f of all) if (f[1] === 2) f[1] = 1;
  let next = base.plan ?? null;
  for (const [seen, sheet] of all) {
    const under = sheet && next && only(next, sheet > 0 ? sheet - 1 : 0).rooms,
      foot = under && (base.plan ? undefined : (under.find((r) => r.kind === 'hall' || r.kind === 'way') ?? under[0]).id),
      more = house(next, seen, { work: base.work, sheet, below: foot });
    if (more) next = more;
  }
  if (!next || next === base.plan) {
    heard = 'papers';
    return traceWords(false, 'These rooms leave no place for a front door.');
  }
  mode = 'build';
  sel = null;
  fresh = bed = false;
  level = base.sheet;
  change(next);
}
function retrace() {
  mode = 'trace';
  heard = 'papers';
  tracer.again();
  traceWords();
  keys();
}
function trace0(now) {
  const el = $('photo'),
    on = mode === 'trace';
  if (el.hidden === on) {
    el.hidden = !on;
    tracer.again();
  }
  leafs.hidden = !on || heard !== 'pages';
  if (!leafs.hidden) {
    const { x, y, w, h } = ground();
    // a little wider than its place, so that the frame of a page at the edge is whole
    leafs.style.cssText = `left:${x - 16}px;top:${y - 8}px;width:${w + 32}px;height:${h + 8}px;--wide:${leafWide(w, h)}px`;
  }
  if (on) tracer.draw(now, still);
}
/** What a picture does not tell: where the front door is, which rooms the stairs join, what the rooms are. */
const joint = () => plan.doors.find((d) => d.stairs && d.guess),
  unsure = () => !!plan && (plan.front.guess || !!joint() || plan.rooms.some((r) => r.guess));
function askOpen(r, now, hey) {
  if (plan.front.guess) {
    askWays('trace');
    return;
  }
  if (joint()) {
    mode = 'steps';
    sel = null;
    level = sheetOf(room(plan, joint().b));
    return stepWords(now);
  }
  // from the front door inward, as one would walk through the home
  const seen = new Set([plan.front.room]);
  for (const id of seen)
    for (const d of plan.doors) if (d.a === id || d.b === id) seen.add(d.a === id ? d.b : d.a);
  if (r && !r.guess) return amend(r, now, hey);
  askName(r ?? room(plan, [...seen].find((id) => room(plan, id).guess) ?? plan.rooms.find((q) => q.guess).id), now);
}
function askName(r, now) {
  const n = plan.rooms.filter((q) => q.guess).length,
    blank = r.kind === 'other' || r.kind === 'space',
    sure = (ids) => () => {
      sel = null;
      fresh = false;
      change(
        likely({
          ...plan,
          rooms: plan.rooms.map((q) => (ids.includes(q.id) ? { ...q, guess: undefined, asked: true } : q)),
        }),
      );
    };
  sel = r.id;
  fresh = true;
  level = sheetOf(r);
  words(
    {
      say: blank ? 'What room is this?' : `Is this ${kindOf(r.kind).ask}?`,
      who: `${blank ? 'Touch what it is.' : 'If not, touch what it is.'}${n > 1 ? ` ${cap(num(n - 1))} more after this one.` : ''}`,
      kinds: names(r),
      acts: [
        [blank ? 'Just a room' : 'Yes', sure([r.id])],
        ...(n > 1 ? [['All the names are right', sure(plan.rooms.map((q) => q.id)), true]] : []),
        ...(r.id === plan.front.room ? [] : [takeAway(r)]),
      ],
    },
    now,
  );
}
/** Which room the stairs stand in, on each of the two floors. */
function stepWords(now) {
  words(
    {
      say: 'Where are the stairs?',
      who: 'Touch the room they start in, and the room they end in.',
      kinds: floors(),
      acts: [
        [
          'That’s right',
          () => {
            const d = joint();
            mode = 'build';
            change({ ...plan, doors: plan.doors.map((q) => (q === d ? { ...q, guess: undefined } : q)) });
          },
        ],
      ],
    },
    now,
  );
}
function stepAt(id) {
  const d = joint(),
    here = (q) => sheetOf(room(plan, q)) === sheetOf(room(plan, id)),
    end = here(d.a) ? 'a' : here(d.b) ? 'b' : null;
  if (end) revise({ ...plan, doors: plan.doors.map((q) => (q === d ? { ...q, [end]: id } : q)) });
}

/** The questions after the rooms. Each one is answered on the plan itself, and most of them are right already. */
function askDoors() {
  if (!inside0().length) return askWays('build');
  ask0('doors');
  doorWords();
  keys();
}
/** The doors between rooms: those that are there, and those that could be. */
const inside0 = () => [
  ...plan.doors.filter((d) => !d.stairs).map((door) => ({ what: 'door', door, on: true })),
  ...spare(plan).map((door) => ({ what: 'door', door, on: false })),
];
function doorWords(now, note = '') {
  const more = spare(plan).length > 0;
  words(
    {
      say: 'Are the doors right?',
      who: `${note && `<i>${note}</i> `}Touch ${more ? 'a dashed door or any inner wall' : 'an inner wall'} to add one, and a framed door to take it out. Pull a door to move it.`,
      kinds: floors(),
      acts: [onward('That’s right', () => askWays('doors')), ['Back', () => resume(), true]],
    },
    now,
  );
}
function toggleDoor({ door, on }) {
  const cut = on ? shut(plan, door) : [];
  if (cut.length)
    return doorWords(
      true,
      `That is the only way into ${finish(plan)
        .rooms.find((r) => r.id === cut[0])
        .the.replace(/^The|^That|^Your/, (m) => m.toLowerCase())}.`,
    );
  revise({ ...plan, doors: on ? plan.doors.filter((d) => d !== door) : [...plan.doors, door] });
}
/** A change to the drawing that leaves the question on the screen. */
function revise(next, note) {
  plan = spread(next);
  store();
  redraw();
  again(note);
  keys();
}
/** Every way out of the home. `from` is the screen to go back to. */
let origin = 'doors';
function askWays(from) {
  origin = from;
  mode = 'ways';
  sel = null;
  cur = 'front';
  level = sheetOf(room(plan, plan.front.room));
  wayWords();
  keys();
}
function wayWords(now, note = '') {
  const n = plan.backs?.length ?? 0,
    b = cur === 'front' ? null : plan.backs[cur],
    hey = note && `<i>${note}</i> `,
    add = (type) => () => addWay(type);
  if (origin === 'trace')
    return words(
      {
        say: `Is this ${plan.work ? 'the' : 'your'} front door?`,
        who: `${hey}If it is somewhere else, touch that wall, or pull the door there.`,
        kinds: crowded() ? floors() : null,
        acts: [
          [
            'Yes, that’s it',
            () => {
              origin = mode = 'build';
              change(likely({ ...plan, front: { ...plan.front, guess: undefined } }));
            },
          ],
          ...(tracer.ready ? [['Back to the picture', retrace, true]] : []),
        ],
      },
      now,
    );
  TOGGLE = {
    shut: () =>
      revise({ ...plan, backs: plan.backs.map((q, i) => (i === cur ? { ...q, shut: !q.shut } : q)) }),
  };
  words(
    {
      say: b ? `Where is ${GATE[b.type]}?` : n ? 'Any other way out?' : 'Is there another way out?',
      who: b
        ? `${hey}Pull it to its place, or touch the wall where it is.${plan.work ? ` While people are inside it is <button type="button" data-k="shut">${b.shut ? 'sometimes locked or blocked' : 'never locked or blocked'}</button>.` : ''}`
        : `${hey}Pull your front door to the wall where it really is. Then add every other way out.`,
      kinds: [
        ...(n < MANY
          ? [
              ['A back door', undefined, add('door')],
              ['A fire escape', undefined, add('escape')],
              ['A balcony', undefined, add('balcony')],
            ]
          : []),
        ...(crowded() ? ['Now showing', ...floors()] : []),
      ],
      acts: [
        origin === 'build'
          ? ['Done', () => resume()]
          : [n ? 'That’s every way out' : 'No, only the front door', () => askWindows()],
        ...(b
          ? [
              [
                'Take it away',
                () => {
                  const next = drop0(plan, cur);
                  cur = 'front';
                  revise(next);
                },
                true,
              ],
            ]
          : []),
        ...(origin === 'build' ? [] : [['Back', () => (inside0().length ? askDoors() : resume()), true]]),
      ],
    },
    now,
  );
}
/** A new way out appears at the likeliest wall: on the floor that is shown, far from the front door. */
function addWay(type) {
  const f = plan.front,
    from = spot(room(plan, f.room), f.side, f.at),
    all = places(plan, 'back').map((q) => ({ ...q, at: (q.lo + q.hi) / 2 })),
    here = all.filter((q) => sheetOf(room(plan, q.room)) === level),
    far = (q) => Math.hypot(...spot(room(plan, q.room), q.side, q.at).map((v, i) => v - from[i])),
    best = (here.length ? here : all).sort((a, b) => far(b) - far(a))[0];
  if (!best) return wayWords(true, 'No outer wall has space for it.');
  cur = plan.backs?.length ?? 0;
  level = sheetOf(room(plan, best.room));
  revise(place(plan, 'back', best, undefined, type));
}
/** The wall that was touched takes the way out that is being moved. */
function moveWay(p) {
  const which = cur === 'front' ? undefined : cur,
    to = nearest(plan, places(plan, cur === 'front' ? 'front' : 'back', which), p);
  if (to && to.far < 2.4) return revise(place(plan, cur === 'front' ? 'front' : 'back', to, which));
  wayWords(true, 'It can stand wherever the wall is dashed.');
}
function askWindows(now, note = '') {
  if (mode !== 'windows') {
    ask0('windows');
    keys();
  }
  words(
    {
      say: 'Which rooms have a window that opens?',
      who: `${note && `<i>${note}</i> `}Touch a room to add its window or take it away. Touch an outer wall for one more. Pull a window to move it.`,
      kinds: floors(),
      acts: [onward('That’s right', alarms), ['Back', () => askWays('doors'), true]],
    },
    now,
  );
}
function toggleWindow(id) {
  const has = (p) => !!finish(p).rooms.find((q) => q.id === id).window,
    was = has(plan),
    next = edit(plan, id, { window: !was });
  if (!was && !has(next)) return askWindows(true, 'That room has no wall to the street.');
  revise(next);
}
/** A touch on a wall between two rooms puts a door there; a touch on an outer wall, a window. */
function doorAt(p) {
  const over = roomAt(p),
    to =
      over &&
      nearest(
        plan,
        gaps(plan).filter((q) => [q.a, q.b].includes(over.id)),
        p,
      );
  if (to && to.far <= reach(over)) revise(pierce(plan, to));
}
function windowAt(p) {
  const r = roomAt(p, 1);
  if (!r) return;
  const to = nearest(plan, places(plan, 'window', r.id), p);
  if (to && to.far <= (roomAt(p) ? reach(r) : 1.2)) return revise(place(plan, 'window', to));
  toggleWindow(r.id);
}
function alarms() {
  ask0('alarms');
  alarmWords();
  keys();
}
function alarmWords(now) {
  words(
    {
      say: plan.work ? 'Where is the fire alarm heard?' : 'Which rooms have a smoke alarm?',
      who: plan.work
        ? 'Touch every room where nobody could miss it, with the door shut and the machines running.'
        : 'Touch each one. Not sure it works? Leave it out.',
      kinds: floors(),
      acts: [
        onward(
          plan.rooms.some((q) => q.alarm)
            ? 'That’s all of them'
            : plan.work
              ? 'There is no alarm'
              : 'There are none',
          high,
        ),
        ['Back', () => askWindows(), true],
      ],
    },
    now,
  );
}
const toggleAlarm = (id) => revise(edit(plan, id, { alarm: !room(plan, id).alarm }));
function high() {
  mode = 'floor';
  keys();
  words({
    say: 'How high is your front door?',
    who: 'The last question. It decides who can use a window or a balcony.',
    kinds: [
      ['Street level', 1],
      ['One floor up', 2],
      ['Two floors up', 3],
      ['Higher', 4],
    ].map(([t, n]) => [
      t,
      plan.asked ? plan.base === n : false,
      () => {
        plan = { ...plan, base: n, asked: true };
        store();
        mine();
      },
    ]),
    acts: [['Back', alarms, true]],
  });
}
function mine(p) {
  plan = p ?? plan ?? saved();
  const drawn = finish(plan),
    before = mode;
  home = arrange(drawn, {
    asp: view.wide ? (view.W * 0.56) / (view.H * 0.86) : view.W / (view.H * 0.42),
    gap: 2.4,
    gain: 1.12,
  });
  // the floors slide from where they were drawn to where they fit best
  glide = LIVE.includes(before) || home === drawn ? null : { t0: performance.now(), drawn };
  mode = 'burn';
  own = true;
  today = fix = carried = null;
  done = [];
  char.clear();
  scorch.clear();
  sel = held = null;
  folds.clear();
  whole();
  keys();
}

// ——— the finger
const roomAt = (p, pad = 0) => {
  let best = null,
    near = pad + 1e-6;
  for (const r of crowded() ? home.rooms.filter((q) => sheetOf(q) === level) : home.rooms) {
    const d = Math.max(r.x - p[0], p[0] - r.x - r.w, r.y - p[1], p[1] - r.y - r.h);
    if (d <= near) {
      near = d;
      best = r;
    }
  }
  return best;
};
const inner = (r, p) => [
  Math.max(r.x + 0.1, Math.min(r.x + r.w - 0.1, p[0])),
  Math.max(r.y + 0.1, Math.min(r.y + r.h - 0.1, p[1])),
];
/** Turns later positions of this finger into places on the plan as the camera saw it when the finger came down, so that the camera may move meanwhile. */
function ruler({ clientX: X, clientY: Y }) {
  const o = view.pick(X, Y),
    x = view.pick(X + 60, Y),
    y = view.pick(X, Y + 60);
  return {
    o,
    at: (e) => o.map((v, i) => v + ((x[i] - v) * (e.clientX - X) + (y[i] - v) * (e.clientY - Y)) / 60),
  };
}
/** A flap was touched: its room starts to unfold under the finger. Letting go leaves it, pulling on sets its size. */
function take(flap, e) {
  if (mode !== 'build' || held) return;
  cv.setPointerCapture(e.pointerId);
  held = {
    from: flap.room,
    p0: spot(room(plan, flap.room), flap.side, flap.at, -0.3),
    at: [e.clientX, e.clientY],
    made: flap.made,
    flap,
    grip: ruler(e),
    id: e.pointerId,
  };
  folds.set('r' + plan.next, { a: 2.7, v: 0, to: 0.5 });
  redraw();
}
/** Something on the plan was touched that can be moved: a wall, a door, a window, a way out. */
function grab(item, e) {
  if (held) return;
  if (mode === 'ways' && item.what === 'way' && item.which !== cur) {
    cur = item.which;
    wayWords(true);
  }
  cv.setPointerCapture(e.pointerId);
  const W = item.what === 'wall' && wall(item.r, item.side);
  held = {
    tool: item,
    base: plan,
    grip: ruler(e),
    at: [e.clientX, e.clientY],
    id: e.pointerId,
    /** Where it stands now; the finger moves it by as much as it moves itself. */
    from: W ? W.at : item.what === 'door' ? [item.door.x, item.door.y] : spot(item.r, item.side, item.at),
    list:
      item.what === 'way'
        ? places(
            plan,
            item.which === 'front' ? 'front' : 'back',
            item.which === 'front' ? undefined : item.which,
          )
        : item.what === 'window'
          ? places(plan, 'window', item.room, item.i)
          : null,
  };
}
/** The home with that thing moved as far as the finger has gone. */
function pushed({ tool, base, grip, from, list }, e) {
  const d = grip.at(e).map((v, i) => v - grip.o[i]);
  if (tool.what === 'wall') return shift(base, tool.room, tool.side, from + d[upright(tool.side) ? 0 : 1]);
  const p = from.map((v, i) => v + d[i]);
  if (tool.what === 'door')
    return { ...base, doors: base.doors.map((q) => (q === tool.door ? slide(base, q, p) : q)) };
  const to = nearest(base, list, p);
  if (!to) return base;
  if (tool.what === 'window') return place(base, 'window', to, tool.i);
  return place(
    base,
    tool.which === 'front' ? 'front' : 'back',
    to,
    tool.which === 'front' ? undefined : tool.which,
  );
}
/** The door or window that was touched is the one the words are about. */
function pickUp({ what, door, which, i }) {
  const { what: kind, room: id } = adding;
  adding = {
    what: kind,
    room: id,
    ...(what === 'door'
      ? { door: plan.doors.indexOf(door) }
      : what === 'way'
        ? { back: which }
        : { pane: i }),
  };
  revise(plan);
}
/** A touch that did not turn into a pull. */
function tap(tool) {
  if (mode === 'put') pickUp(tool);
  else if (tool.what === 'door') toggleDoor(tool);
  else if (tool.what === 'window')
    panes(room(home, tool.room)).length > 1
      ? revise(wallUp(plan, tool.room, tool.i))
      : toggleWindow(tool.room);
  else again(tool.what === 'wall' ? 'This handle moves the wall: pull it.' : '');
}
/** A stretch of wall where something can go, and the windows of a room, as things on the plan. */
const rail = (q) => ({ what: 'rail', ...q, r: room(plan, q.room), lo: q.lo - 0.55, hi: q.hi + 0.55 }),
  frames = (h, r) => panes(h).map((w, i) => ({ what: 'window', room: h.id, r, i, ...w }));
/** What this screen lets you take hold of. The same list until something changes, so that it is not drawn anew all the time. */
let gear = [];
function tools() {
  const one = crowded(),
    key = [plan, mode, mode === 'build' && !fresh ? sel : null, cur, one ? level : null, adding];
  if (gear.key?.every((v, i) => v === key[i])) return gear.items;
  const at = (id) => room(plan, id);
  let items = null;
  if (mode === 'build' && sel && !fresh && plan.rooms.length > 1)
    items = grips(plan, at(sel)).map((g) => ({ ...g, r: at(sel) }));
  else if (mode === 'doors') items = inside0();
  else if (mode === 'windows') items = finish(plan).rooms.flatMap((r) => frames(r, at(r.id)));
  else if (mode === 'put') {
    const { what, room: id, door, back, pane } = adding;
    items = spots(what, id).map(rail);
    if (what === 'window')
      items.push(...frames(room(finish(plan), id), at(id)).map((f) => ({ ...f, now: f.i === pane })));
    else
      items.push(
        ...plan.doors
          .map((d, i) => ({ what: 'door', door: d, on: true, now: i === door }))
          .filter(({ door: d }) => !d.stairs && [d.a, d.b].includes(id)),
        ...(plan.backs ?? [])
          .map((e, i) => ({ what: 'way', which: i, r: at(e.room), ...e, on: i === back }))
          .filter((e) => e.room === id),
      );
  } else if (mode === 'ways') {
    const which = cur === 'front' ? undefined : cur;
    items = [
      ...places(plan, cur === 'front' ? 'front' : 'back', which).map(rail),
      ...[['front', plan.front], ...(plan.backs ?? []).map((b, i) => [i, b])].map(([k, e]) => ({
        what: 'way',
        which: k,
        r: at(e.room),
        ...e,
        on: k === cur,
      })),
    ];
  }
  if (one && items) {
    const here = (id) => sheetOf(at(id)) === level;
    items = items.filter((i) => here(i.room ?? i.door.a));
  }
  gear = { key, items };
  return items;
}
const tabs = flaps(view, { take, grab });
/** The flap whose room would lie under this point of the bare table. */
const flapNear = (p) =>
  tabs.list
    .filter((f) => f.made)
    .filter(({ made: { rect: q } }) => p[0] > q.x && p[0] < q.x + q.w && p[1] > q.y && p[1] < q.y + q.h)
    .map((f) => [Math.hypot(...spot(room(plan, f.room), f.side, f.at, 1).map((v, i) => v - p[i])), f])
    .filter(([d]) => d < 2.4)
    .sort((a, b) => a[0] - b[0])[0]?.[1];
cv.addEventListener('pointerdown', (e) => {
  if (e.button) return;
  const p = view.pick(e.clientX, e.clientY);
  if (mode === 'burn') {
    hold(e);
    const r = roomAt(p, M);
    if (r) {
      burn(r.id, inner(r, p));
      spent = [e.clientX, e.clientY];
      setTimeout(() => spent && (match.style.opacity = 0), 650);
    } else if (fire) whole();
    if (e.pointerType !== 'mouse') setTimeout(() => (match.style.opacity = 0), 700);
    return;
  }
  if (mode === 'drill' || mode === 'sheet' || mode === 'trace') return;
  if (mode === 'mend') {
    if (fix && !carried.fly && roomAt(p, M)?.id === fix.room) fly();
    return;
  }
  const r = roomAt(p, mode === 'build' ? M : 1);
  if (mode === 'alarms') return r && toggleAlarm(r.id);
  if (mode === 'windows') return windowAt(p);
  if (mode === 'doors') return doorAt(p);
  if (mode === 'put') return putAt(p);
  if (mode === 'stairs') return r && stairsAt(r);
  if (mode === 'steps') return r && stepAt(r.id);
  if (mode === 'ways') return moveWay(p);
  if (mode !== 'build' || held) return;
  if (!r) {
    const near = flapNear(p);
    return near ? take(near, e) : tabs.nudge();
  }
  cv.setPointerCapture(e.pointerId);
  held = { from: r.id, p0: inner(r, p), at: [e.clientX, e.clientY], made: null, id: e.pointerId };
  cv.style.cursor = 'grabbing';
});
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
cv.addEventListener('pointermove', (e) => {
  if (mode === 'burn') return hold(e);
  if (!held || held.id !== e.pointerId) return;
  if (Math.hypot(e.clientX - held.at[0], e.clientY - held.at[1]) > 8) held.moved = true;
  if (!held.moved) return;
  if (held.tool) {
    const next = pushed(held, e);
    if (same(next, plan)) return;
    plan = next;
    return redraw();
  }
  held.last = held.flap ? held.grip.at(e) : view.pick(e.clientX, e.clientY);
  const m = unfolded(held);
  if (same(m, held.made)) return;
  const id = 'r' + plan.next;
  if (m?.type !== 'room' || m.side !== held.made?.side) folds.delete(id);
  if (m?.type === 'room' && !folds.has(id)) folds.set(id, { a: 2.7, v: 0, to: 0.5 });
  held.made = m;
  redraw();
});
/** What the finger has pulled out so far. The paper runs ahead of the finger, or a screen would be too narrow for a big room. */
function unfolded({ from, p0, last, flap, grip, made }) {
  const ahead = view.wide ? 1.3 : 1.6,
    over = plan.rooms.find(
      (r) => last[0] > r.x && last[0] < r.x + r.w && last[1] > r.y && last[1] < r.y + r.h,
    );
  if (over?.id === from) return null;
  if (flap) {
    const end = spot(room(plan, from), flap.side, flap.at, 3),
      m = pull(
        plan,
        from,
        p0,
        end.map((v, i) => v + (last[i] - grip.o[i]) * ahead),
      );
    return m?.type === 'room' && m.side === flap.side ? m : (made ?? flap.made);
  }
  return pull(plan, from, p0, over ? last : p0.map((v, i) => v + (last[i] - v) * ahead));
}
/** Why a pull made nothing. */
function refusal(h) {
  const r = room(plan, h.from),
    f = plan.front,
    p = h.last;
  if (plan.rooms.length >= MOST) return 'This sheet holds no more rooms.';
  if (p[0] > r.x && p[0] < r.x + r.w && p[1] > r.y && p[1] < r.y + r.h) return 'Pull out past the wall.';
  return (p[1] - spot(room(plan, f.room), f.side, f.at)[1]) * out(f.side) > 0 && Math.abs(p[0] - f.at) < 2.4
    ? 'The way to your front door stays clear.'
    : 'There is no space for a room there.';
}
function drop(e, keep) {
  if (!held || held.id !== e.pointerId) return;
  const h = held;
  held = null;
  cv.style.cursor = '';
  if (h.tool) {
    if (!keep) plan = h.base;
    if (keep && h.moved) return mode === 'build' ? change(plan, true) : revise(plan);
    redraw();
    return keep && !h.moved ? tap(h.tool) : undefined;
  }
  if (keep && h.made) {
    const id = 'r' + plan.next,
      isRoom = h.made.type === 'room';
    if (isRoom) {
      folds.get(id).to = 0;
      bed = false;
    }
    sel = isRoom ? id : null;
    fresh = isRoom;
    return change(commit(plan, h.made), false, isRoom ? '' : 'Now there is a door.');
  }
  redraw();
  if (!keep) return;
  if (!h.moved) {
    sel = h.from;
    fresh = false;
    level = sheetOf(room(plan, sel));
    return prompt();
  }
  tabs.nudge();
  if (!sel) prompt(true, refusal(h));
}
cv.addEventListener('pointerup', (e) => drop(e, true));
cv.addEventListener('pointercancel', (e) => drop(e, false));

// ——— the match in your hand
const match = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
match.id = 'match';
match.setAttribute('viewBox', '-30 -60 200 200');
match.innerHTML =
  '<g transform="rotate(-42)"><rect x="-4.5" y="4" width="9" height="128" rx="3" fill="#f2c987"/><rect x="-4.5" y="4" width="4" height="128" rx="2" fill="#fbe3b4"/><rect x="-4.5" y="4" width="9" height="26" fill="#3b2117" opacity=".72"/><ellipse cy="4" rx="7.5" ry="10" fill="#2a1410"/></g><path id="fl" fill="#ff7a1a"/><path id="fi" fill="#ffe08a"/>';
document.body.append(match);
const flame = (k, s, w) => {
  const x = Math.sin(k * 7) * 3 * s + w;
  return `M0 ${8 * s}C${-15 * s} ${4 * s} ${-13 * s} ${-14 * s} ${x * 0.4} ${-24 * s}C${x} ${-34 * s} ${x * 1.4} ${-42 * s} ${x * 1.8} ${-50 * s}C${8 * s + x} ${-36 * s} ${17 * s} ${-14 * s} ${13 * s} 0C${10 * s} ${7 * s} ${5 * s} ${9 * s} 0 ${8 * s}Z`;
};
let lean = 0,
  lastX = 0,
  spent = null;
function hold(e) {
  if (spent) {
    if (e.type === 'pointermove' && Math.hypot(e.clientX - spent[0], e.clientY - spent[1]) < 40) return;
    spent = null;
  }
  lean = Math.max(-16, Math.min(16, lean + (lastX - e.clientX) * 0.5));
  lastX = e.clientX;
  match.style.opacity = 1;
  match.style.transform = `translate(${e.clientX - 30}px, ${e.clientY - 60}px)`;
}
cv.addEventListener('pointerleave', () => (match.style.opacity = 0));

// ——— every frame
/** The home, and in a drill the meeting place outside it too. */
function around() {
  if (mode !== 'drill' || !drill?.meet || !drill.id) return home;
  const [x, y] = yard(),
    g = 0.85,
    a = Math.min(home.x, x - g),
    b = Math.min(home.y, y - g);
  return { x: a, y: b, w: Math.max(home.x + home.w, x + g) - a, h: Math.max(home.y + home.h, y + g) - b };
}
/** While rooms are being unfolded: the home with its flaps and the front door's name around it. On a small screen only one floor at a time. */
function bench(one = crowded()) {
  // a way out at the side needs space for its name
  const aside = mode !== 'floor' && [plan.front, ...(plan.backs ?? [])].some((e) => upright(e.side)),
    pad =
      mode === 'build'
        ? aside
          ? 1.7
          : 1.15
        : mode === 'ways' || mode === 'put'
          ? aside
            ? 2.1
            : 1.5
          : 0.35,
    q = one ? bounds(only(plan, level).rooms) : home,
    w = Math.max(q.w + 2 * pad, view.wide ? 9.5 : 7.2),
    h = Math.max(q.h + 2 * pad + 0.5, 6.4);
  return { x: q.x + q.w / 2 - w / 2, y: q.y + (q.h + 0.5) / 2 - h / 2, w, h };
}
const bounds = (rooms) => {
  const x = Math.min(...rooms.map((r) => r.x)),
    y = Math.min(...rooms.map((r) => r.y));
  return {
    x,
    y,
    w: Math.max(...rooms.map((r) => r.x + r.w)) - x,
    h: Math.max(...rooms.map((r) => r.y + r.h)) - y,
  };
};
/** Several floors, and too little space to draw them all big enough for a finger. */
function crowded() {
  if (LIVE.includes(mode) || !plan?.rooms.some((r) => sheetOf(r) !== 0)) return false;
  const q = bounds(plan.rooms);
  return (
    Math.min(
      (view.W * (view.wide ? 0.56 : 1)) / (q.w + 2.3),
      (view.H * (view.wide ? 0.86 : 0.4)) / (q.h + 2.8),
    ) < 27
  );
}
/** Where the camera wants to be: the whole home, beside the words on a wide screen, between the words and the buttons on a tall one. */
function framing() {
  const wide = view.wide,
    asp = view.W / view.H,
    making = !LIVE.includes(mode),
    h = making ? bench() : around(),
    fit = Math.max(
      wide ? (h.w + 0.9) / ((h.w > 14.5 ? 1.04 : 1.11) * asp) : (h.w + (making ? 0.5 : 1.4)) / (1.86 * asp),
      (h.h + (wide ? (making ? 1.6 : 3.2) : 2.6)) / (wide ? 1.68 : 1.1),
    );
  if (wide) return [h.x + h.w / 2, h.y + h.h / 2, fit, 0.352, 0.035];
  const top = gap[0] + 14,
    end = Math.max(
      top + 170,
      (carried && !carried.hide ? Math.min(gap[1], view.H * 0.77 - 44) : gap[1]) - 14,
    ),
    tall = (d) => ((((h.h + 2 * M) * 0.97) / d) * view.H) / 2,
    far = Math.max(fit, ((h.h + 2 * M) * 0.97 * view.H) / 2 / (end - top)),
    half = tall(far) / 2,
    mid = Math.max(top + half, Math.min(end - half, view.H * 0.53));
  return [h.x + h.w / 2, h.y + h.h / 2, far, 0, 1 - (2 * mid) / view.H];
}
/** The names of the ways out, on the table in front of them. Touch one to move it. */
const tags = new Map(),
  hits = (a, b) => a[0] < b[2] - 3 && b[0] < a[2] - 3 && a[1] < b[3] - 3 && b[1] < a[3] - 3,
  /** A room and the paper around it, as four points on the screen. */
  onScreen = (r) =>
    [
      [r.x - M, r.y - M],
      [r.x + r.w + M, r.y - M],
      [r.x + r.w + M, r.y + r.h + M],
      [r.x - M, r.y + r.h + M],
    ].map(([x, y]) => view.screen(x, y)),
  /** Does a box touch this paper? */
  covers = (q, [l, t, r, b]) => {
    const inside = ([x, y]) =>
      q.every(([ax, ay], i) => {
        const [bx, by] = q[(i + 1) % 4];
        return (bx - ax) * (y - ay) - (by - ay) * (x - ax) > 0;
      });
    return (
      [l, (l + r) / 2, r].some((x) => [t, (t + b) / 2, b].some((y) => inside([x, y]))) ||
      q.some(([x, y]) => x > l && x < r && y > t && y < b)
    );
  };
function doormat() {
  const on = !LIVE.includes(mode) && plan && !across(plan).length && !(mode === 'build' && sel && !fresh),
    all = on
      ? [['front', plan.front], ...(plan.backs ?? []).map((b, i) => [i, b])].filter(
          ([, e]) => !crowded() || sheetOf(room(plan, e.room)) === level,
        )
      : [];
  for (const [k, el] of tags)
    if (!all.some(([q]) => q === k)) {
      el.remove();
      tags.delete(k);
    }
  if (!all.length) return;
  // on these screens a mat lies in front of a way out, and its name behind the mat
  const mats = mode === 'ways' || (mode === 'put' && adding.what === 'door'),
    papers = plan.rooms.filter((r) => !crowded() || sheetOf(r) === level).map(onScreen),
    taken = [];
  for (const [k, e] of all) {
    let el = tags.get(k);
    if (!el) {
      el = key('', () => {
        if (mode !== 'build' && mode !== 'ways') return;
        const from = mode === 'ways' ? origin : 'build';
        if (mode === 'build') askWays(from);
        cur = k;
        wayWords(true);
      });
      el.className = 'way';
      if (k === 'front') el.id = 'way';
      el.tabIndex = -1;
      el.setAttribute('aria-hidden', 'true');
      $('ways').append(el);
      tags.set(k, el);
    }
    const text = cap(GATE[k === 'front' ? k : e.type].replace('the ', '')),
      r = room(plan, e.room),
      far = M + (mats ? 0.85 : 0.08),
      [x, y] = view.screen(...spot(r, e.side, e.at, far)),
      [ax, ay] = view.screen(...spot(r, e.side, e.at, M + 0.4)),
      one = view.screen(1, 0)[0] - view.screen(0, 0)[0];
    if (el.textContent !== text) el.textContent = text;
    el.disabled = mode !== 'build' && mode !== 'ways';
    el.classList.toggle('here', mode === 'ways' && k === cur);
    // the first place that is free: in front of the door, then to its sides; in one line, then in two
    let best = null;
    for (const tight of upright(e.side) ? [true, false] : [false, true]) {
      el.classList.toggle('tight', tight);
      const w = el.offsetWidth,
        h = el.offsetHeight,
        beside = one * (mats ? 0.95 : 0.2) + 8,
        // where the paper ends, this far along the wall
        edge = (d) => view.screen(...spot(r, e.side, e.at + d / one, M + 0.06))[0],
        tries = {
          top: [
            [x - w / 2, y - h - 6],
            [ax + beside, ay - h],
            [ax - beside - w, ay - h],
          ],
          bottom: [
            [x - w / 2, y + 6],
            [ax + beside, ay],
            [ax - beside - w, ay],
          ],
          left: [
            [x - w - 6, y - h / 2],
            [Math.min(edge(beside), edge(beside + h)) - w - 3, ay + beside],
            [Math.min(edge(-beside), edge(-beside - h)) - w - 3, ay - beside - h],
          ],
          right: [
            [x + 6, y - h / 2],
            [Math.max(edge(beside), edge(beside + h)) + 3, ay + beside],
            [Math.max(edge(-beside), edge(-beside - h)) + 3, ay - beside - h],
          ],
        }[e.side];
      for (const [i, [l, t]] of tries.entries()) {
        const box = [l, t, l + w, t + h],
          off = Math.max(0, 8 - l) + Math.max(0, l + w + 8 - view.W),
          cost =
            off * 3 +
            (papers.some((q) => covers(q, box)) ? 60 : 0) +
            (taken.some((q) => hits(box, q)) ? 60 : 0) +
            i +
            (tight ? 4 : 0);
        if (!best || cost < best.cost - 0.5) best = { cost, l, t, tight, box };
      }
      if (best.cost < 4) break;
    }
    el.classList.toggle('tight', best.tight);
    // on a question about something else a name never covers the plan
    el.style.visibility = best.cost > 50 && mode !== 'build' && mode !== 'ways' ? 'hidden' : '';
    taken.push(best.box);
    el.style.transform = `translate(${Math.max(8, Math.min(view.W - 8 - (best.box[2] - best.box[0]), best.l))}px, ${best.t}px)`;
  }
}
const across0 = () => !LIVE.includes(mode) && !!plan && across(plan).length > 0;
let was = 0,
  eye = null;
/** One bad frame must not be the last one. */
function run(now) {
  requestAnimationFrame(run);
  frame(now);
}
function frame(now) {
  if (drill?.phase === 'wait' && now - was < 400 && now - was > 0 && Date.now() - drill.t0 > 2500) return;
  // a page opened behind another one may have no size yet
  if (!view.W || !view.H) {
    if (!innerWidth || !innerHeight) return;
    resized();
  }
  const dt = Math.min(0.05, (now - was) / 1e3);
  was = now;
  if (!held || held.flap) eye = framing();
  document.querySelector('main').classList.toggle('dim', !!held?.made && !held.flap);
  eye ??= framing();
  view.look(eye, still ? 1 : 1 - Math.exp(-dt * 7));
  document.body.dataset.mode = mode;
  if (document.body.dataset.look !== (home.work ? 'work' : 'home')) {
    document.body.dataset.look = home.work ? 'work' : 'home';
    view.tone(home.work);
  }
  document.body.dataset.phase = drill?.phase ?? '';
  tick();
  sign();
  lay();
  trace0(now);
  door0();
  doormat();
  tabs.draw({
    plan,
    mode: across0() || (mode === 'build' && unsure()) ? 'none' : mode,
    items: LIVE.includes(mode) || !plan ? null : tools(),
    level: crowded() ? level : null,
    held: !!held?.made,
    current: sel,
    now,
    still,
  });
  for (const [id, f] of folds) {
    if (still) f.a = f.to;
    else {
      f.v += ((f.to - f.a) * 150 - f.v * 17) * dt;
      f.a += f.v * dt;
    }
    if (!f.to && Math.abs(f.a) < 0.004 && Math.abs(f.v) < 0.02) folds.delete(id);
  }
  const t = fire ? (still ? 99 : (now - fire.t0) / 1e3) : 0,
    front = fire ? 0.01 + ease(t / fire.long) ** 0.8 * fire.far : mode === 'drill' ? eaten() : 0,
    heat =
      mode === 'drill'
        ? drill?.phase === 'ring'
          ? 0.8
          : 0
        : fire
          ? Math.min(1, t * 3) * (1 - 0.86 * ease((t - fire.long * 0.8) / 2.6))
          : 0,
    fall = fire ? 1 - (1 - ease((t - fire.long * 0.82) / 1.5)) ** 2 : 0;
  if (fire) {
    const k =
      t > fire.long * 0.62 ? Math.min(fire.longest, Math.max(0, Math.floor((t - fire.long * 0.9) * 15))) : -1;
    if (k !== fire.shown) {
      fire.shown = k;
      if (k >= 0) left = fire.lost;
      steps = walk.flatMap((w) => w.slice(0, Math.max(0, k)));
      paint();
    }
    if (t < fire.long * 1.1 && !still)
      for (let i = 0; i < 3; i++) {
        const a = Math.random() * 6.28,
          q = [fire.at[0] + Math.cos(a) * front * 0.9, fire.at[1] + Math.sin(a) * front * 0.9];
        if (fire.rects.some((r) => q[0] > r.x && q[0] < r.x + r.w && q[1] > r.y && q[1] < r.y + r.h))
          view.spark(...q);
      }
  }
  const mid = [home.x + home.w / 2, home.y + home.h / 2];
  let rim = 0;
  const sheets = (
    mode === 'sheet' || mode === 'trace' ? [] : crowded() ? home.rooms.filter((r) => sheetOf(r) === level) : home.rooms
  ).map((r) => {
    const s = { rect: rectOf(r) };
    if (front && !fire)
      s.fire =
        !view.flat || Math.hypot(r.x + r.w / 2 - drill.at[0], r.y + r.h / 2 - drill.at[1]) < front - 0.3;
    const k = fire ? fire.g.out.findIndex((g) => g.ids.includes(r.id)) : -1;
    if (fire) {
      s.piece = k + 1;
      s.fire = fire.g.gone.has(r.id);
    }
    if (k >= 0 && !fire.g.out[k].safe) {
      const c = fire.g.out[k].c,
        dx = c[0] - mid[0],
        dy = mid[1] - c[1],
        L = Math.hypot(dx, dy) || 1;
      s.away = fall;
      s.dim = fall * 0.74;
      s.pivot = c;
      s.off = [
        (dx / L) * (view.wide ? 0.75 : 0.1) * fall,
        (dy / L) * (view.wide ? 0.62 : 0.9) * fall,
        -2 * fall,
      ];
      s.spin = [
        -0.1 * fall * Math.sign(dy || 1),
        0.12 * fall * Math.sign(dx || 1),
        (k % 2 ? 1 : -1) * 0.075 * fall,
      ];
    }
    if (mode === 'mend' || scorch.size) {
      const want = mode === 'mend' && char.has(r.id) ? 1 : 0,
        g = scorch.get(r.id) ?? 0;
      s.scorch = Math.abs(want - g) < 0.004 ? want : g + (want - g) * (still ? 1 : 1 - Math.exp(-dt * 2.6));
      scorch.set(r.id, s.scorch);
    }
    if (!LIVE.includes(mode)) {
      const want =
          mode === 'alarms'
            ? r.alarm
              ? 0
              : 0.42
            : mode === 'windows'
              ? r.window
                ? 0
                : 0.42
              : ['floor', 'doors', 'ways', 'stairs'].includes(mode)
                ? 0
                : mode === 'steps'
                  ? joint().a === r.id || joint().b === r.id
                    ? 0
                    : 0.42
                : sel && !held
                  ? r.id === sel
                    ? 0
                    : 0.3
                  : 0,
        g = glow.get(r.id) ?? 0,
        v = g + (want - g) * (still ? 1 : 1 - Math.exp(-dt * 12));
      glow.set(r.id, v);
      s.dim = v;
      rim = Math.max(rim, v);
    }
    if (fallen?.id === r.id) {
      // another floor lands on the table
      const k = still ? 1 : ease((now - fallen.t0 - 200) / 620);
      s.off = [0, 0, 2.6 * (1 - k)];
      s.spin = [0, 0, 0.16 * (1 - k)];
      s.pivot = [r.x + r.w / 2, r.y + r.h / 2];
      if (k >= 1) fallen = null;
    }
    if (glide) {
      const k = still ? 1 : ease((now - glide.t0) / 700),
        q = room(glide.drawn, r.id);
      s.off = [(q.x - r.x) * (1 - k), (r.y - q.y) * (1 - k), 0];
      if (k >= 1) glide = null;
    }
    const f = folds.get(r.id);
    if (f && r.from) {
      s.fold = f.a;
      const away = { top: [0, -1], right: [1, 0], bottom: [0, 1], left: [-1, 0] }[r.side],
        back = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' }[r.side];
      s.hinge = [...spot(r, back, 0), ...away];
    }
    return s;
  });
  if (!LIVE.includes(mode)) for (const s of sheets) s.edge = rim;
  carry();
  view.render(sheets, { front, heat, origin: fire?.at ?? drill?.at ?? undefined, time: (now / 1e3) % 1e3 });
  lean *= 0.9;
  const k = now / 1e3;
  match.querySelector('#fl').setAttribute('d', flame(k, 1.25, lean));
  match.querySelector('#fi').setAttribute('d', flame(k + 0.4, 0.66, lean * 0.5));
}
/** The same by keyboard and screen reader. */
function keys() {
  const box = $('keys'),
    add = (text, run) => box.append(key(text, run));
  box.replaceChildren();
  if (mode === 'drill' || mode === 'sheet' || mode === 'floor') return;
  if (mode === 'trace') {
    tracer.papers().forEach((p, i) => add(`${pickedOne ? 'Choose' : 'Take away'} paper ${i + 1}, ${p.where}`, p.choose));
    return;
  }
  if (mode === 'mend') {
    if (fix) add(`Do it: ${asking(home, fix).say}`, () => fly());
    return;
  }
  if (mode === 'burn') {
    for (const r of home.rooms) add(`Set fire to: ${r.name}`, () => burn(r.id));
    return;
  }
  const rooms = finish(plan).rooms,
    name = (id) => rooms.find((r) => r.id === id).name;
  if (mode === 'doors') {
    for (const d of inside0())
      add(`${d.on ? 'Take out' : 'Add'} the door between ${name(d.door.a)} and ${name(d.door.b)}`, () =>
        toggleDoor(d),
      );
    return;
  }
  if (mode === 'ways') {
    const front0 = cur === 'front',
      which = front0 ? undefined : cur,
      what = GATE[front0 ? 'front' : plan.backs[cur].type];
    (plan.backs ?? []).forEach((b, i) =>
      add(`Choose ${GATE[b.type]} of ${name(b.room)}`, () => {
        cur = i;
        revise(plan);
      }),
    );
    for (const q of places(plan, front0 ? 'front' : 'back', which))
      add(`Put ${what} in the ${q.side} wall of ${name(q.room)}`, () =>
        revise(place(plan, front0 ? 'front' : 'back', { ...q, at: (q.lo + q.hi) / 2 }, which)),
      );
    return;
  }
  if (mode === 'put') {
    for (const q of spots(adding.what, adding.room))
      add(
        `Put the ${adding.what} in the ${q.b ? `wall to ${name(q.a === adding.room ? q.b : q.a)}` : `outer wall, ${q.side}`}`,
        () => putIn({ ...q, at: (q.lo + q.hi) / 2 }),
      );
    return;
  }
  if (mode === 'steps') {
    for (const r of rooms) add(`Stairs in: ${r.name}`, () => stepAt(r.id));
    return;
  }
  if (mode === 'stairs') {
    for (const r of rooms) add(`Stairs in: ${r.name}`, () => stairsAt(r));
    return;
  }
  for (const r of rooms) {
    if (mode !== 'build') {
      add(`${mode === 'alarms' ? 'Smoke alarm' : 'Window'}: ${r.name}`, () =>
        (mode === 'alarms' ? toggleAlarm : toggleWindow)(r.id),
      );
      if (mode === 'windows' && r.window)
        for (const q of places(plan, 'window', r.id).filter((w) => w.side !== r.window.side))
          add(`Move the window of ${r.name} to the ${q.side} wall`, () =>
            revise(place(plan, 'window', { ...q, at: (q.lo + q.hi) / 2 }, 0)),
          );
      continue;
    }
    if (r.id === sel && !fresh) {
      for (const s of SIDES)
        for (const [text, by] of [
          ['out', 1],
          ['in', -1],
        ])
          add(`Move the ${s} wall of ${r.name} ${text}`, () =>
            change(shift(plan, r.id, s, wall(r, s).at + out(s) * by), true),
          );
      for (const what of ['door', 'window'])
        if (spots(what, r.id).length) add(`Add a ${what} to ${r.name}`, () => askPut(what, r.id));
      continue;
    }
    add(`Choose: ${r.name}`, () => {
      sel = r.id;
      fresh = false;
      redraw();
      prompt();
      keys();
    });
    for (const s of SIDES) {
      const c = [r.x + r.w / 2, r.y + r.h / 2],
        V = upright(s),
        L = (V ? r.w : r.h) / 2 + 3,
        m = pull(plan, r.id, c, [c[0] + (V ? out(s) * L : 0), c[1] + (V ? 0 : out(s) * L)]);
      if (!m) continue;
      add(`${m.type === 'room' ? 'New room' : 'New door'}, ${s} of ${r.name}`, () => {
        const id = 'r' + plan.next,
          isRoom = m.type === 'room';
        if (isRoom) {
          folds.set(id, { a: 2.7, v: 0, to: 0 });
          bed = false;
        }
        sel = isRoom ? id : null;
        fresh = isRoom;
        change(commit(plan, m));
      });
    }
  }
}

function resized() {
  view.resize();
  view.tone(home.work);
  fit();
  clear();
  view.look(framing());
  paint();
}
addEventListener('resize', resized);
// the plan is a picture, so its letters have to be here before it is drawn; a slow or missing font holds nobody up
const letters = document.fonts?.load('800 20px "Nunito Sans"').catch(() => {}) ?? Promise.resolve();
let late = false;
Promise.race([
  letters,
  new Promise((r) =>
    setTimeout(() => {
      late = true;
      r();
    }, 2500),
  ),
]).then(() => {
  if (late) letters.then(() => paint());
  view.resize();
  view.look(framing());
  whole();
  keys();
  requestAnimationFrame(run);
  sessionStorage.removeItem('on-paper.again');
  window.paper = {
    burn,
    build,
    mine,
    get drill() {
      return drill;
    },
    get page() {
      return page;
    },
    get home() {
      return home;
    },
    get plan() {
      return plan;
    },
    at: (x, y) => view.screen(x, y),
    bring,
    get tracer() {
      return tracer;
    },
    /** For the checks: where on the screen each thing can be touched. */
    items: () =>
      tabs.list
        .filter((f) => f.what && f.what !== 'rail')
        .map((f) => ({
          what: f.what,
          room: f.room,
          side: f.side,
          on: f.on,
          which: f.which,
          at: f.door
            ? view.screen(f.door.x, f.door.y)
            : view.screen(...spot(f.r, f.side, f.at, f.what === 'way' ? M + 0.35 : 0)),
        })),
    flaps: () =>
      tabs.list.map((f) => ({
        room: f.room,
        side: f.side,
        on: f.on,
        at: f.door
          ? view.screen(f.door.x, f.door.y)
          : view.screen(...spot(room(plan, f.room), f.side, f.at, M + 0.3)),
      })),
    hold: (x, y) => hold({ clientX: x, clientY: y }),
    fix: () => fix && { ...fix, from: rest(), to: view.screen(...aim(), 0.1) },
    state: () => ({
      mode,
      sel,
      level,
      cur,
      left: mode === 'mend' ? char.size : undefined,
      fire: fire?.id,
      say: $('say').textContent,
      who: $('who').textContent,
    }),
  };
});
