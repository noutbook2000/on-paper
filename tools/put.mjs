// Puts doors and windows where a finger touches a wall: from the screen of a room, and later from the questions about doors and windows.
import { writeFile } from 'node:fs/promises';
import { add, launch, root, site, sleep } from './browser.mjs';
import { start } from '../public/build.js';
import { inner, pierce } from '../public/move.js';

const url = await site();
let bad = 0;
/** Four rooms in a square. The one behind the first room can only be entered by the long way round. */
function square(work) {
  const [behind, beside, corner] = work ? ['galley', 'office', 'meet'] : ['kitchen', 'living', 'ours'];
  let plan = add(start(work), 'r1', [0, -6], behind);
  plan = add(plan, 'r1', [-6, 0], beside);
  plan = add(plan, 'r3', [0, -6], corner);
  plan = { ...plan, doors: plan.doors.filter((d) => d.b !== 'r2') };
  if (!plan.doors.some((d) => [d.a, d.b].includes('r2'))) {
    const q = inner(plan, 'r4').find((g) => [g.a, g.b].includes('r2'));
    plan = pierce(plan, { ...q, at: (q.lo + q.hi) / 2 });
  }
  return { ...plan, rooms: plan.rooms.map((r) => ({ ...r, alarm: true })) };
}

async function visit([how, w, h, dpr, port, work]) {
  const page = await launch(`p${port}`, port, { w, h, dpr }),
    errors = [],
    finger = w < 1000;
  page.on((d) => {
    if (d.method === 'Runtime.exceptionThrown')
      errors.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text);
  });
  let shot = 0;
  const fail = (...t) => {
      bad++;
      console.log(how, 'WRONG |', ...t);
    },
    snap = async (name) =>
      writeFile(
        `${root}shots/${how}-p${String(shot++).padStart(2, 0)}-${name}.jpg`,
        Buffer.from(
          (await page.send('Page.captureScreenshot', { format: 'jpeg', quality: 88 })).data,
          'base64',
        ),
      ),
    point = (kind, [x, y]) =>
      finger
        ? page.send('Input.dispatchTouchEvent', {
            type: { down: 'touchStart', move: 'touchMove', up: 'touchEnd' }[kind],
            touchPoints: kind === 'up' ? [] : [{ x, y }],
          })
        : page.send('Input.dispatchMouseEvent', {
            type: { down: 'mousePressed', move: 'mouseMoved', up: 'mouseReleased' }[kind],
            x,
            y,
            button: 'left',
            buttons: kind === 'up' ? 0 : 1,
            clickCount: 1,
          }),
    tap = async (at, wait = 650) => {
      await point('down', at);
      await sleep(40);
      await point('up', at);
      await sleep(wait);
    },
    drag = async (a, b) => {
      await point('down', a);
      for (let i = 1; i <= 8; i++) {
        await point('move', [a[0] + ((b[0] - a[0]) * i) / 8, a[1] + ((b[1] - a[1]) * i) / 8]);
        await sleep(20);
      }
      await point('up', b);
      await sleep(700);
    },
    at = (x, y) => page.eval(`paper.at(${x},${y})`),
    plan = () => page.eval('JSON.stringify(paper.plan)').then(JSON.parse),
    room = async (id) => (await plan()).rooms.find((r) => r.id === id),
    middle = async (id) => {
      const r = await room(id);
      return at(r.x + r.w / 2, r.y + r.h / 2);
    },
    panes = async (id) =>
      page.eval(
        `(()=>{const r=paper.home.rooms.find((r)=>r.id==='${id}');return r.windows??(r.window?[r.window]:[])})()`,
      ),
    between = async (a, b) =>
      (await plan()).doors.filter((d) => (d.a === a && d.b === b) || (d.a === b && d.b === a)),
    press = async (label) => {
      const spot = await page.eval(
        `(()=>{const b=[...document.querySelectorAll('main button')].find(b=>b.textContent===${JSON.stringify(label)});if(!b)return null;const r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;return [x,y,document.elementFromPoint(x,y)===b]})()`,
      );
      if (!spot) throw Error(`no button “${label}” on “${(await page.eval('paper.state()')).say}”`);
      if (!spot[2]) fail('covered or off the screen:', label);
      await tap(spot.slice(0, 2));
    },
    says = async (what, say, who) => {
      const s = await page.eval('paper.state()');
      if (!say.test(s.say)) fail(what, '| it says:', s.say);
      if (who && !who.test(s.who)) fail(what, '| small text:', s.who);
    },
    /** Every button on the screen, and the plan clear of the words. */
    tidy = async (what) => {
      const clash = await page.eval(`(()=>{
        const out=[], level=paper.state().level, words=document.getElementById('told').getBoundingClientRect(), keys=document.getElementById('hand').getBoundingClientRect();
        for(const b of document.querySelectorAll('main button')){const r=b.getBoundingClientRect(); if(r.height&&(r.bottom>innerHeight+1||r.top<0||r.right>innerWidth)) out.push(b.textContent+' is off the screen');}
        for(const r of paper.home.rooms.filter((r)=>(r.sheet??0)===level)) for(const [x,y] of [[r.x,r.y],[r.x+r.w,r.y],[r.x,r.y+r.h],[r.x+r.w,r.y+r.h]]){const [X,Y]=paper.at(x,y); if(X<0||X>innerWidth) out.push('the plan is off the screen'); if(innerWidth<1000&&(Y<words.bottom-4||Y>keys.top+4)) out.push('the plan lies on the words');}
        return [...new Set(out)]})()`);
      if (clash.length) fail(what, '|', clash.join(', '));
    };

  await page.send('Page.navigate', { url });
  await sleep(1600);
  try {
    await page.eval(`paper.build(${JSON.stringify(square(work))})`);
    await sleep(1200);
    const first = work ? /^Reception\.$/ : /^Hall\.$/,
      behind = work ? /^A door to the kitchen\.$/ : /^A door to the kitchen\.$/;
    await tap(await middle('r1'));
    await says('a room', first);
    await tidy('a room');
    await snap('room');
    // a handle is not a door: a touch says what it does
    const grip = (await page.eval('paper.items()')).find((i) => i.what === 'wall');
    await tap(grip.at);
    await says('a handle', first, /This handle moves the wall/);

    // a door to the next room, by a touch on that room
    await press('Add a door');
    await says('ask', /^Where is the door\?$/, /Touch a dashed wall/);
    await tidy('ask');
    await snap('ask');
    await tap(await middle('r2'));
    let d = await between('r1', 'r2');
    if (d.length !== 1) fail('a touch on the next room made', d.length, 'doors');
    await says('the door is there', behind, /Pull it along the wall/);
    await tidy('the door is there');
    await snap('door');
    await drag(await at(d[0].x, d[0].y), await at(d[0].x - 1, d[0].y));
    const [now] = await between('r1', 'r2');
    if (!now || Math.abs(d[0].x - 1 - now.x) > 0.4) fail('the door went from', d[0].x, 'to', now?.x);
    await press('Just an opening');
    if (!(await between('r1', 'r2'))[0].open) fail('the opening still has a door');
    await press('With a door');
    if ((await between('r1', 'r2'))[0].open) fail('the door did not come back');
    // one more in the same wall, then away with it
    const r1 = await room('r1'),
      r2 = await room('r2'),
      right = Math.min(r1.x + r1.w, r2.x + r2.w);
    if (right - now.x > 2.3) {
      await tap(await at(right - 0.75, r1.y + 0.1));
      if ((await between('r1', 'r2')).length !== 2)
        fail('no second door', JSON.stringify(await between('r1', 'r2')));
      await press('Take it away');
      if ((await between('r1', 'r2')).length !== 1) fail('the second door stayed');
      await says('taken away', /^Where is the door\?$/);
    }
    // the only way into a room stays
    const [only] = await between('r1', 'r3');
    await tap(await at(only.x, only.y));
    await says('the other door', /^A door to the /);
    await press('Take it away');
    if ((await between('r1', 'r3')).length) {
      // with the new door there is a second way round, so it may go
      fail('a door that is not the only way in has to go');
    }
    await tap(await at(only.x, only.y));
    if (!(await between('r1', 'r3')).length) fail('the door cannot be put back');
    // a door in an outer wall is one more way out
    await tap(await at(r1.x + r1.w + 0.1, r1.y + r1.h / 2));
    const { backs } = await plan();
    if (backs?.length !== 1 || backs[0].room !== 'r1' || backs[0].side !== 'right')
      fail('the outer door is', JSON.stringify(backs));
    await says('the outer door', /^A back door from the /);
    await tidy('the outer door');
    await snap('outer');
    await press('A fire escape');
    if ((await plan()).backs[0].type !== 'escape') fail('it is still', (await plan()).backs[0].type);
    await press('Take it away');
    if ((await plan()).backs.length) fail('the outer door stayed');
    await press('Back');
    await says('the room again', first);

    // windows: one in each outer wall of a corner room
    await tap(await middle('r4'));
    const had = await panes('r4');
    if (had.length !== 1) fail('the corner room starts with', had.length, 'windows');
    await press('Add a window');
    await says('ask for a window', /^Where is the window\?$/);
    await snap('ask-window');
    const r4 = await room('r4'),
      free = had[0].side === 'left' ? [r4.x + r4.w / 2, r4.y - 0.1] : [r4.x - 0.1, r4.y + r4.h / 2];
    await tap(await at(...free));
    let glass = await panes('r4');
    if (glass.length !== 2 || glass[0].side !== had[0].side) fail('the windows are', JSON.stringify(glass));
    await says('the window is there', /^A window in /);
    await tidy('the window is there');
    await snap('window');
    const along = had[0].side === 'left' ? [free[0] - 0.8, free[1]] : [free[0], free[1] - 0.8];
    await drag(await at(...free), await at(...along));
    const pulled = (await panes('r4'))[1];
    if (Math.abs(pulled.at - glass[1].at + 0.8) > 0.4)
      fail('the window went from', glass[1].at, 'to', pulled.at);
    await press('Done');
    await tidy('two windows');
    const size = (await at(1, 0))[0] - (await at(0, 0))[0];
    if (size < 17) fail('a meter of the plan is', Math.round(size), 'points wide on the screen of a room');
    await says('two windows', /./, /two windows that open/);
    await snap('two');
    await press('Done');

    // the same without choosing a room first
    await press(work ? 'That’s the whole place' : 'That’s my home');
    await says('doors', /Are the doors right/, /inner wall/);
    await tidy('doors');
    await snap('doors');
    const [gone] = await between('r1', 'r2');
    await tap(await at(gone.x, gone.y));
    if ((await between('r1', 'r2')).length) fail('a touch on a door did not take it out');
    await tap(await at(gone.x + 0.4, gone.y + 0.15));
    d = await between('r1', 'r2');
    if (d.length !== 1) fail('a touch on the inner wall made', d.length, 'doors');
    await press('That’s right');
    await press('No, only the front door');
    await says('windows', /window that opens/, /outer wall for one more/);
    await tidy('windows');
    await snap('windows');
    glass = await panes('r4');
    const spare = ['left', 'top'].find((s) => !glass.some((g) => g.side === s));
    if (spare) fail('a window is lost on the way');
    const last = glass[1],
      [gx, gy] = last.side === 'left' ? [r4.x, last.at] : [last.at, r4.y];
    await tap(await at(gx, gy));
    if ((await panes('r4')).length !== 1) fail('a touch on a window did not take out only that one');
    await tap(await at(gx + (last.side === 'left' ? 0.3 : 0), gy + (last.side === 'left' ? 0 : 0.3)));
    if ((await panes('r4')).length !== 2) fail('a touch on the outer wall made no window');
    await tap(await middle('r4'));
    if ((await panes('r4')).length) fail('a touch on the room left windows in it');
    await tap(await middle('r4'));
    if ((await panes('r4')).length !== 2) fail('the windows did not come back');
    await press('That’s right');
    await press('That’s all of them');
    await press('Street level');
    await sleep(1100);
    await says('ready', /Now burn it down/);

    // what it was for: whoever is in the room behind walks out through the new door
    await page.eval(`paper.burn('r4')`);
    await sleep(3400);
    await snap('burnt');
    const saved = JSON.stringify(await plan());
    await page.send('Page.reload');
    await sleep(1600);
    await press(work ? 'Burn my office' : 'Burn my home');
    if (JSON.stringify(await plan()) !== saved) fail('the plan was not kept');
  } catch (e) {
    fail(e.message);
    await snap('stopped');
  }
  if (errors.length) fail('errors on the page:', errors[0]);
  console.log(how, 'done');
  page.close();
}
await Promise.all(
  [
    ['put', 1440, 810, 1, 9921, 'office'],
    ['put-home', 1440, 810, 1, 9922],
    ['put-phone', 390, 844, 2, 9923, 'office'],
    ['put-home-phone', 360, 640, 2, 9924],
  ].map(visit),
);
console.log(bad ? `${bad} wrong` : 'doors and windows go where they are touched');
process.exit(bad ? 1 : 0);
