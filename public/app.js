import { home as sample } from './home.js';
import { night, lost, route, room, fixes, mend, deadly, windowWorks, ENDS } from './core.js';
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
  KINDS,
  SIDES,
  MOST,
} from './build.js';
import { flaps } from './flaps.js';
import { drawPlan, bedside, head, layout } from './draw.js';
import { opening, asking, gained, closing, list, cap, THING } from './mend.js';
import { sound, choose, orders, outcome, clock, MEET, PLACE, GONE } from './drill.js';
import { sheet, W as WIDE, H as HIGH } from './sheet.js';
import { scene, M } from './scene.js';
import { flat } from './flat.js';

/** The burning sheet needs WebGL 2. Where there is none the same plan is shown flat, and every answer is the same. */
function table() {
  if (!new URLSearchParams(location.search).has('flat'))
    try {
      return scene(document.getElementById('sheet'));
    } catch {
      const old = document.getElementById('sheet'),
        fresh = old.cloneNode();
      old.replaceWith(fresh);
    }
  return flat(document.getElementById('sheet'));
}
const view = table(),
  $ = (id) => document.getElementById(id),
  cv = $('sheet'),
  still = matchMedia('(prefers-reduced-motion: reduce)').matches,
  art = document.createElement('canvas'),
  SAVE = 'on-paper.home';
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
    clear();
  };
  clearTimeout(talk);
  if (now || still) return put();
  document.querySelector('main').classList.add('off');
  talk = setTimeout(put, 240);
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
/** Footprints from the bed to the way out. */
function trail(p) {
  const r0 = room(home, p.room),
    same = home.people.filter((q) => q.room === p.room),
    lane = (home.people.findIndex((q) => q.id === p.id) - (home.people.length - 1) / 2) * 0.2,
    pts = [bedside(home, r0)];
  let at = p.room;
  for (const d of p.path) {
    const next = d.a === at ? d.b : d.a,
      n = room(home, next),
      k = (d.vert ? n.x + n.w / 2 > d.x : n.y + n.h / 2 > d.y) ? 0.6 : -0.6;
    pts.push(d.vert ? [d.x - k, d.y] : [d.x, d.y - k], [d.x, d.y], d.vert ? [d.x + k, d.y] : [d.x, d.y + k]);
    at = next;
  }
  const e = room(home, p.via),
    gate = p.end === 'door' ? e.exit : e.window,
    shift = Math.max(-0.45, Math.min(0.45, lane));
  pts.push(spot(e, gate.side, gate.at + shift, -0.8), spot(e, gate.side, gate.at + shift, 0.38));
  const feet = [];
  let carry = 0.5,
    side = 1;
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]],
      L = Math.hypot(b[0] - a[0], b[1] - a[1]);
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
    by = {};
  const all = night(home, id);
  for (const p of all) (by[p.end] ??= []).push(p.name === 'You' ? 'you' : p.name);
  const b = (l) => `<b>${l}</b>`,
    more = [];
  const main = by.alone
    ? `Nobody can get to ${b(list(by.alone))}.`
    : by.trapped
      ? `${b(cap(list(by.trapped)))} ${by.trapped.length > 1 || by.trapped[0] === 'you' ? 'have' : 'has'} no way out.`
      : by.asleep
        ? `Nothing wakes ${b(list(by.asleep))}.`
        : by.wait
          ? `${b(cap(list(by.wait)))} can only wait.`
          : by.fetch
            ? `Get ${b(list(by.fetch))} at the first beep.`
            : by.window
              ? `The only way out is ${b('the window')}.`
              : 'Everyone gets out.';
  const why = {
    room: 'there is no alarm in the room',
    home: 'there is no smoke alarm in this home',
    below: 'the only alarm is downstairs, and smoke goes up',
  }[all.find((p) => p.end === 'asleep' && p.why !== 'room')?.why ?? 'room'];
  if (by.asleep)
    more.push(by.alone || by.trapped ? `Nothing wakes ${list(by.asleep)}: ${why}.` : `${cap(why)}.`);
  if (by.trapped)
    more.push(
      `${by.alone ? cap(list(by.trapped)) + ' cannot get out either: t' : 'T'}here is one door and no window.`,
    );
  if (by.wait)
    more.push(
      `${by.alone || by.trapped || by.asleep ? cap(list(by.wait)) + ' can only wait. ' : ''}Shut the door, seal the cracks with clothes, call, and wave from the window.`,
    );
  if (by.window) more.push(`${cap(list(by.window))} can still climb out of the window.`);
  if (by.door && (by.alone || by.trapped || by.asleep || by.fetch || by.window || by.wait))
    more.push(`${cap(list(by.door))} can walk out by the front door.`);
  if (by.run) more.push(`${cap(list(by.run))} must run at the first beep.`);
  if (!more.length) more.push('Shut that door on your way past. Try another room.');
  return { say: `${r.the} is on fire. ${main}`, who: more.join(' ') };
}
/** What the start offers: my home, my half-drawn home, or a first one. */
const saved = () => JSON.parse(localStorage.getItem(SAVE) ?? 'null'),
  ready = (p) => p.rooms.length > 1 && mineIn(p) && !!p.asked && !across(p).length,
  mineNow = () => {
    const p = saved();
    return !p
      ? ['Now draw my home', () => build()]
      : ready(p)
        ? ['Burn my home', mine]
        : ['Finish drawing my home', () => build(p)];
  };
/** The list of changes outlives the page, until the home itself changes. */
const KEPT = 'on-paper.changed',
  keep = () =>
    today
      ? localStorage.setItem(KEPT, JSON.stringify({ own, home, today, done }))
      : localStorage.removeItem(KEPT),
  kept = () =>
    localStorage.getItem(KEPT) &&
    !(saved() && JSON.parse(localStorage.getItem(KEPT)).own && across(saved()).length)
      ? [
          [
            'What we changed',
            () => {
              ({ own, home, today, done } = JSON.parse(localStorage.getItem(KEPT)));
              plan = own ? saved() : null;
              last();
            },
            true,
          ],
        ]
      : [];
const after = () =>
  today
    ? [
        ['What we changed', last],
        ['As it is today', unmend, true],
      ]
    : own
      ? [
          ['What helps?', mending],
          ['Change my home', () => build(plan), true],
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
  walk = all.filter((p) => p.path && (p.end === 'door' || p.end === 'window')).map(trail);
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
            acts: [localStorage.getItem(SAVE) ? mineNow() : ['Draw my home', () => build(), true], ...kept()],
          }
        : {
            say: 'Now burn it down.<br>On paper.',
            who: 'Touch the room where the fire starts.',
            acts: [
              ['Run a drill', practice, true],
              ['Put it on the fridge', fridge, true],
              ['Change my home', () => build(plan), true],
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
              ['Put it on the fridge', fridge, true],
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
    svg: THING[person ? 'person' : fix.kind],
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
    w = r.window;
  if (fix.kind === 'alarm') {
    const a = layout(home, r).alarm;
    return [r.x + a[0], r.y + a[1]];
  }
  if (fix.kind === 'move') return bedside(home, r);
  return w
    ? spot(r, w.side, w.at, fix.kind === 'teach' && windowWorks(r) ? 0.3 : fix.kind === 'ladder' ? 0.1 : -0.5)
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
    .filter((d) => d.kind === 'teach' && windowWorks(room(home, d.room)))
    .flatMap((d) => trail({ id: d.person, room: d.room, path: [], via: d.room, end: 'window' }));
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
            ['Put it on the fridge', fridge, true],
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
            ['Put it on the fridge', fridge, true],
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
const LIVE = ['burn', 'mend', 'drill', 'sheet'],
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
    who: 'Tell everybody tonight that it is a drill. Leave this page open, the phone plugged in and loud. <button type="button" data-k="beep">Try the sound</button>',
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
          ? 'Good night. On the lock screen it looks like a music player: leave it playing.'
          : 'Good night.',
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
const people = (f) => home.people.map((p) => [p.name, p]).map(([n, p]) => f(n, p));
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
      who: `${orders(home, drill.id, drill.meet)} Touch each name as they arrive.`,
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
    .flatMap(trail);
  paint();
};
function here(now) {
  drill.phase = 'woken';
  drill.audio.muted = true;
  $('told').setAttribute('aria-live', 'polite');
  const w = drill.woken;
  words(
    {
      say: 'Who had to be woken up?',
      who: 'Touch the names.',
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
      ['Put it on the fridge', fridge, true],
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
const door = () => home.rooms.find((r) => r.exit),
  yard = () => {
    const r = door();
    return spot(r, r.exit.side, r.exit.at, 1.95);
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
const ways = () => {
  const beds = home.people.filter((p, i) => home.people.findIndex((q) => q.room === p.room) === i);
  return beds.flatMap((p) => {
    const door = route(home, p.room, (r) => room(home, r).exit),
      win = windowWorks(room(home, p.room));
    return [
      ...(door ? trail({ ...p, end: 'door', path: door.path, via: door.room }) : []),
      ...(win ? trail({ ...p, end: 'window', path: [], via: p.room }) : []),
    ];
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
    need = (today ?? home).people.filter((p) => p.help).map((p) => room(home, p.room).name),
    made = await sheet(home, {
      steps: ways(),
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
    who: 'Where everybody walks past. The empty lines are for a pen.',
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
  ROOMS = ['hall', 'living', 'kitchen', 'bath', 'stairs', 'other'],
  SLEEPERS = ['mine', 'ours', 'kid', 'elder', 'adult'],
  mineIn = (p) => p.rooms.some((r) => OWN.includes(r.kind));
/** `fresh`: the chosen room was only just unfolded. `bed`: the page is asking where you sleep. `begun`: this drawing already replaced the saved one. */
let fresh = false,
  bed = false,
  begun = false,
  doors = null,
  TOGGLE = {};

function store() {
  if (!begun && plan.rooms.length < 2) return;
  begun = true;
  localStorage.setItem(SAVE, JSON.stringify(plan));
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
  begun = !!from;
  sel = held = null;
  fresh = bed = false;
  folds.clear();
  redraw();
  prompt();
  keys();
}
/** The home as it looks right now, with the room under the finger already on it. */
function redraw() {
  home = finish(held?.made ? commit(plan, held.made) : plan);
  paint();
}
/** One change to the drawing: saved, drawn, and the next words. */
function change(next, now, note) {
  plan = next;
  store();
  redraw();
  prompt(now, note);
  keys();
}

/** What to say while rooms are being unfolded. `note` answers a move that could not work. */
function prompt(now, note = '') {
  const r = sel && plan.rooms.find((q) => q.id === sel),
    hey = note && `<i>${note}</i> `,
    wall = across(plan);
  if (wall.length) {
    const next = wall.reduce(remove, plan),
      n = plan.rooms.length - next.rooms.length;
    return words(
      {
        say: 'Your front door has to lead outside.',
        who:
          n === 1
            ? 'A room stands right in front of it.'
            : `A room stands right in front of it. Clearing the way also takes the rooms you only reach through it, ${n} in all.`,
        acts: [
          [
            'Clear the way',
            () => {
              sel = null;
              fresh = bed = false;
              change(next);
            },
          ],
          ['Start over', () => build(), true],
        ],
      },
      now,
    );
  }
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
  if (r) return fresh || plan.rooms.length < 2 ? nameIt(r, now) : amend(r, now);
  if (plan.rooms.length < 2)
    return words(
      {
        say: 'Start at your front door.',
        who: `${hey}This is the hall behind it, seen from above. Touch a paper flap where the next room is, and it unfolds.`,
        acts: [
          [
            'This isn’t a hall',
            () => {
              sel = plan.front.room;
              prompt();
            },
            true,
          ],
          ...(!begun && saved() ? [['Bring my home back', () => build(saved()), true]] : []),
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
            ? 'Add every room where somebody sleeps, and the way to it. To change a room, touch it.'
            : n === 2
              ? 'Touch a flap where the next room is, or pull it out for a bigger one. Sizes can be rough.'
              : 'Go on until you reach the room where you sleep.';
  words(
    {
      say:
        n >= MOST
          ? 'That’s a big home.'
          : slept
            ? 'Any more rooms?'
            : n === 2
              ? 'What comes next?'
              : 'And the next room?',
      who: hey + tip,
      acts: [
        slept
          ? ['That’s my home', askDoors]
          : [
              'That’s all the rooms',
              () => {
                bed = true;
                prompt();
              },
              true,
            ],
        ['Start over', () => build(), true],
      ],
    },
    now,
  );
}
/** The names a room can have: what it is, or who sleeps in it. */
function names(r) {
  const taken = OWN.find((k) => plan.rooms.some((q) => q.kind === k && q !== r)),
    pick = (k) => {
      sel = null;
      fresh = false;
      change(edit(plan, r.id, { kind: k, window: undefined, asked: true }));
    };
  return [
    ...ROOMS.map((k) => [KINDS[k].name, k === r.kind, () => pick(k)]),
    'Or who sleeps here?',
    ...SLEEPERS.filter((k) => !OWN.includes(k) || !taken).map((k) => [
      KINDS[k].who,
      k === r.kind,
      () => pick(k),
    ]),
  ];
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
  const first = r.id === plan.front.room;
  words(
    {
      say: first
        ? 'What is this room?'
        : r.kind === 'other'
          ? 'What room is this?'
          : `Is this ${KINDS[r.kind].ask}?`,
      who: first
        ? 'The one right behind your front door.'
        : r.kind === 'other'
          ? 'Touch what it is.'
          : 'If not, touch what it is.',
      kinds: names(r),
      acts: first
        ? [['Back', settle, true]]
        : [
            [
              r.kind === 'other' ? 'Just a room' : 'Yes',
              () => change(edit(plan, r.id, { asked: true }), settle()),
            ],
            takeAway(r),
          ],
    },
    now,
  );
}
/** A room touched later: everything about it can be changed. */
function amend(r, now) {
  const h = finish(plan).rooms.find((q) => q.id === r.id),
    first = r.id === plan.front.room,
    link = plan.doors.find((d) => d.b === r.id) ?? plan.doors.find((d) => d.a === r.id),
    wide = SIDES.some((s) => facing(plan.rooms, r, s).some(([a, b]) => b - a >= 1)),
    word = (k, t) => `<button type="button" data-k="${k}">${t}</button>`;
  TOGGLE = {
    door: () =>
      change({ ...plan, doors: plan.doors.map((d) => (d === link ? { ...d, open: !d.open } : d)) }, true),
    window: () => change(edit(plan, r.id, { window: !h.window }), true),
  };
  words(
    {
      say: `${h.name}.`,
      who: `It has ${first ? 'your front door' : word('door', link?.open ? 'an open doorway' : 'a door')}${wide ? ' and ' + word('window', h.window ? 'a window that opens' : 'no window') : ''}${first && !wide ? '.' : ': touch the words to change them.'}`,
      kinds: names(r),
      acts: [['Done', settle], ...(first ? [] : [takeAway(r)])],
    },
    now,
  );
}
function askWho(r, now) {
  const as = (k) => () => {
    bed = false;
    sel = null;
    change(edit(plan, r.id, { kind: k, window: undefined, asked: true }));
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

/** The questions after the rooms. Each one is answered by touching the plan, and most of them are right already. */
function askDoors() {
  doors = spare(plan).map((door) => ({ door, on: false }));
  if (!doors.length) return askWindows();
  mode = 'doors';
  sel = null;
  doorWords();
  keys();
}
function doorWords(now) {
  words(
    {
      say: 'Is a door missing?',
      who: 'Touch a dashed door to add it.',
      acts: [
        [doors.some((d) => d.on) ? 'That’s every door' : 'No, that’s all of them', askWindows],
        ['Back', () => build(plan), true],
      ],
    },
    now,
  );
}
function toggleDoor(item) {
  item.on = !item.on;
  plan = { ...plan, doors: item.on ? [...plan.doors, item.door] : plan.doors.filter((d) => d !== item.door) };
  store();
  redraw();
  doorWords(true);
}
function askWindows(now, note = '') {
  if (mode !== 'windows') {
    mode = 'windows';
    sel = null;
    keys();
  }
  words(
    {
      say: 'Which rooms have a window that opens?',
      who: `${note && `<i>${note}</i> `}Touch a room to add its window or take it away.`,
      acts: [
        ['That’s right', alarms],
        ['Back', () => (spare(plan).length ? askDoors() : build(plan)), true],
      ],
    },
    now,
  );
}
function toggleWindow(id) {
  const has = (p) => !!finish(p).rooms.find((q) => q.id === id).window,
    was = has(plan),
    next = edit(plan, id, { window: !was });
  if (!was && !has(next)) return askWindows(true, 'That room has no wall to the street.');
  plan = next;
  store();
  redraw();
  askWindows(true);
}
function alarms() {
  mode = 'alarms';
  sel = null;
  alarmWords();
  keys();
}
function alarmWords(now) {
  words(
    {
      say: 'Which rooms have a smoke alarm?',
      who: 'Touch each one. Not sure it works? Leave it out.',
      acts: [
        [plan.rooms.some((q) => q.alarm) ? 'That’s all of them' : 'There are none', high],
        ['Back', () => askWindows(), true],
      ],
    },
    now,
  );
}
function toggleAlarm(id) {
  plan = edit(plan, id, { alarm: !plan.rooms.find((q) => q.id === id).alarm });
  store();
  redraw();
  alarmWords(true);
}
function high() {
  mode = 'floor';
  keys();
  words({
    say: 'How high is your front door?',
    who: 'The last question. It decides who can use a window.',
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
function mine() {
  plan ??= saved();
  home = finish(plan);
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
  for (const r of home.rooms) {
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
const tabs = flaps(view, { take, toggle: toggleDoor });
/** The flap whose room would lie under this point of the bare table. */
const flapNear = (p) =>
  tabs.list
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
  if (mode === 'drill' || mode === 'sheet') return;
  if (mode === 'mend') {
    if (fix && !carried.fly && roomAt(p, M)?.id === fix.room) fly();
    return;
  }
  const r = roomAt(p, mode === 'build' ? M : 1);
  if (mode === 'alarms') return r && toggleAlarm(r.id);
  if (mode === 'windows') return r && toggleWindow(r.id);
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
/** While rooms are being unfolded: the home with its flaps and the front door's name around it. */
function bench() {
  const pad = mode === 'build' ? 1.15 : 0.35,
    w = Math.max(home.w + 2 * pad, view.wide ? 9.5 : 7.2),
    h = Math.max(home.h + 2 * pad + 0.5, 6.4);
  return { x: home.x + home.w / 2 - w / 2, y: home.y + (home.h + 0.5) / 2 - h / 2, w, h };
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
/** The name of the way in, on the table in front of it. */
function doormat() {
  const el = $('way'),
    on = !LIVE.includes(mode) && plan && !across(plan).length;
  if (el.hidden === !!on) el.hidden = !on;
  if (!on) return;
  const f = plan.front,
    [x, y] = view.screen(...spot(room(plan, f.room), f.side, f.at, M + 0.08)),
    y0 = spot(room(plan, f.room), f.side, f.at)[1],
    beside = plan.rooms.some((r) => r.y + r.h > y0 + 0.5 && r.x < f.at + 3.2 && r.x + r.w > f.at - 3.2);
  el.classList.toggle(
    'tight',
    beside && view.screen(f.at + 1.5, y0)[0] - view.screen(f.at - 1.5, y0)[0] < 92,
  );
  el.style.transform = `translate(${x}px, ${y + 6}px) translate(-50%, 0)`;
}
let was = 0,
  eye = null;
function frame(now) {
  if (drill?.phase === 'wait' && now - was < 400 && now - was > 0 && Date.now() - drill.t0 > 2500)
    return requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - was) / 1e3);
  was = now;
  if (!held?.made || held.flap) eye = framing();
  document.querySelector('main').classList.toggle('dim', !!held?.made && !held.flap);
  eye ??= framing();
  view.look(eye, still ? 1 : 1 - Math.exp(-dt * 7));
  document.body.dataset.mode = mode;
  document.body.dataset.phase = drill?.phase ?? '';
  tick();
  sign();
  lay();
  door0();
  doormat();
  tabs.draw({ plan, doors, mode, held: !!held?.made, current: sel, now, still });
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
  const sheets = (mode === 'sheet' ? [] : home.rooms).map((r) => {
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
              : mode === 'floor' || mode === 'doors'
                ? 0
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
  requestAnimationFrame(frame);
}
/** The same by keyboard and screen reader. */
function keys() {
  const box = $('keys'),
    add = (text, run) => box.append(key(text, run));
  box.replaceChildren();
  if (mode === 'drill' || mode === 'sheet' || mode === 'floor') return;
  if (mode === 'mend') {
    if (fix) add(`Do it: ${asking(home, fix).say}`, () => fly());
    return;
  }
  if (mode === 'burn') {
    for (const r of home.rooms) add(`Set fire to: ${r.name}`, () => burn(r.id));
    return;
  }
  const rooms = finish(plan).rooms;
  if (mode === 'doors') {
    for (const d of doors)
      add(`Door between ${room(home, d.door.a).name} and ${room(home, d.door.b).name}`, () => toggleDoor(d));
    return;
  }
  for (const r of rooms) {
    if (mode !== 'build') {
      add(`${mode === 'alarms' ? 'Smoke alarm' : 'Window'}: ${r.name}`, () =>
        (mode === 'alarms' ? toggleAlarm : toggleWindow)(r.id),
      );
      continue;
    }
    add(`Choose: ${r.name}`, () => {
      sel = r.id;
      fresh = false;
      redraw();
      prompt();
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

addEventListener('resize', () => {
  view.resize();
  clear();
  view.look(framing());
  paint();
});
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
  requestAnimationFrame(frame);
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
      left: mode === 'mend' ? char.size : undefined,
      fire: fire?.id,
      say: $('say').textContent,
      who: $('who').textContent,
    }),
  };
});
