// Moves everything in a drawn home to another place with a finger: walls, doors, windows, the front door. Then other ways out, another floor, and a place of work.
import { writeFile } from 'node:fs/promises';
import { add, launch, root, site, sleep } from './browser.mjs';
import { start } from '../public/build.js';

const url = await site();
let bad = 0;
/** One floor: a hall with a living room, a kitchen, and a bedroom that has a second way round. */
function flat() {
  let plan = add(start(), 'r1', [0, -5], 'living');
  plan = add(plan, 'r1', [-5, 0], 'kitchen');
  return add(plan, 'r1', [5, 0], 'ours');
}

async function visit([how, w, h, dpr, port, query = '']) {
  const page = await launch(`c${port}`, port, { w, h, dpr }),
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
        `${root}shots/${how}-c${String(shot++).padStart(2, 0)}-${name}.jpg`,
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
    tap = async (at, wait = 600) => {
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
      await sleep(900);
    },
    at = (x, y) => page.eval(`paper.at(${x},${y})`),
    plan = () => page.eval('JSON.stringify(paper.plan)').then(JSON.parse),
    home = () => page.eval('JSON.stringify(paper.home)').then(JSON.parse),
    state = () => page.eval('paper.state()'),
    room = (p, id) => p.rooms.find((r) => r.id === id),
    item = async (what, ok = () => true) => {
      const found = (await page.eval('paper.items()')).filter((i) => i.what === what).find(ok);
      if (!found) throw Error(`nothing to pull: ${what}, on “${(await state()).say}”`);
      return found.at;
    },
    press = async (label, wait = 600) => {
      const look = () =>
        page.eval(
          `(()=>{const b=[...document.querySelectorAll('main button, #ways button, #exit')].find(b=>b.textContent===${JSON.stringify(label)});if(!b)return null;const r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;return [x,y,document.elementFromPoint(x,y)===b]})()`,
        );
      let spot = await look();
      for (let k = 0; k < 40 && !spot?.[2]; k++) {
        await sleep(150);
        spot = await look();
      }
      if (!spot) throw Error(`no button “${label}” on “${(await state()).say}”`);
      if (!spot[2]) fail('covered or off the screen:', label);
      await tap(spot.slice(0, 2), wait);
    },
    says = async (what, say, who) => {
      const s = await state();
      if (!say.test(s.say)) fail(what, '| it says:', s.say);
      if (who && !who.test(s.who)) fail(what, '| small text:', s.who);
    },
    /** Every button on the screen, no word on the plan, no name of a way out on the words. */
    tidy = async (what) => {
      const clash = await page.eval(`(()=>{
        const box=(e)=>{const r=e.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]}, hit=(a,b,p=2)=>a[0]<b[2]-p&&b[0]<a[2]-p&&a[1]<b[3]-p&&b[1]<a[3]-p, out=[], range=document.createRange();
        const words=['say','who'].flatMap((id)=>{range.selectNodeContents(document.getElementById(id));return [...range.getClientRects()].map((r)=>[r.left,r.top,r.right,r.bottom])});
        const buttons=[...document.querySelectorAll('main button')].filter((b)=>b.offsetHeight).map(box), tags=[...document.querySelectorAll('#ways button')];
        const mats=[...document.querySelectorAll('#flaps .mat .body, #flaps .flap .body')].map(box);
        for(const b of buttons) if(b[3]>innerHeight+1||b[1]<0||b[2]>innerWidth) out.push('a button is off the screen');
        for(const t of tags){const q=box(t); if([...words,...buttons].some((x)=>hit(q,x))) out.push(t.textContent+' lies on the words'); if(q[0]<0||q[2]>innerWidth+1||q[3]>innerHeight) out.push(t.textContent+' is off the screen'); if(tags.some((o)=>o!==t&&hit(q,box(o)))) out.push(t.textContent+' lies on another name');}
        const level=paper.state().level, papers=paper.home.rooms.filter((r)=>level==null||(r.sheet??0)===level).map((r)=>[[r.x-.5,r.y-.5],[r.x+r.w+.5,r.y-.5],[r.x+r.w+.5,r.y+r.h+.5],[r.x-.5,r.y+r.h+.5]].map(([x,y])=>paper.at(x,y)));
        const inside=(q,x,y)=>q.every(([a,b],i)=>{const [c,d]=q[(i+1)%4];return (c-a)*(y-b)-(d-b)*(x-a)>0});
        for(const t of tags){if(getComputedStyle(t).visibility==='hidden')continue;const q=box(t);if(papers.some((p)=>[q[0]+3,q[2]-3].some((x)=>[q[1]+3,(q[1]+q[3])/2,q[3]-3].some((y)=>inside(p,x,y)))))out.push(t.textContent+' lies on the paper');}
        for(const m of mats) if([...words,...buttons].some((x)=>hit(m,x))) out.push('something to pull lies on the words');
        return [...new Set(out)]})()`);
      if (clash.length) fail(what, '|', clash.join(', '));
    },
    /** Presses the button to the next question; a small screen goes through the other floor first. */
    on = async (label) => {
      if (
        await page.eval(
          `[...document.querySelectorAll('#acts button')].some((b) => b.textContent === 'Now upstairs')`,
        )
      ) {
        await press('Now upstairs', 1100);
        await tidy('upstairs of ' + (await state()).say);
      }
      await press(label);
    },
    open = async (p) => {
      await page.eval(`paper.build(${JSON.stringify(p)})`);
      await sleep(1300);
    };

  await page.send('Page.navigate', { url: url + query });
  await sleep(1800);
  try {
    // a finished room gets bigger, and its neighbors go along
    await open(flat());
    let p = await plan(),
      r = room(p, 'r2');
    await tap(await at(r.x + r.w / 2, r.y + r.h / 2));
    await says('touched a room', /^Living room\.$/, /Pull a wall/);
    await tidy('a room');
    await snap('room');
    const before = r.h;
    let from = await item('wall', (i) => i.side === 'top'),
      unit = (await at(0, 0))[1] - (await at(0, -1))[1];
    await drag(from, [from[0], from[1] - 2 * unit]);
    p = await plan();
    if (Math.abs(room(p, 'r2').h - before - 2) > 0.6)
      fail('the wall went', room(p, 'r2').h - before, 'instead of 2');
    await snap('bigger');
    await press('Done');

    // the front door goes round the corner by its own name
    await page.eval(`document.getElementById('way').click()`);
    await sleep(700);
    await says('front door', /another way out/, /Pull your front door/);
    await snap('front');
    await tidy('front door');
    p = await plan();
    r = room(p, 'r1');
    const k = room(p, 'r3');
    from = await item('way');
    await drag(from, await at(k.x - 0.8, k.y + k.h / 2));
    p = await plan();
    if (p.front.room !== 'r3' || p.front.side !== 'left')
      fail('the front door is at', JSON.stringify(p.front));
    await snap('moved');
    await tidy('front door moved');

    // a back door, then a touch on a wall instead of a pull
    await press('A back door');
    await says('back door', /Where is the back door\?/, /Pull it/);
    p = await plan();
    const o = room(p, 'r4');
    await tap(await at(o.x + o.w / 2, o.y - 0.3));
    p = await plan();
    if (p.backs?.[0].room !== 'r4' || p.backs[0].side !== 'top')
      fail('the back door is at', JSON.stringify(p.backs));
    await snap('back');
    await tidy('back door');
    await press('Done');
    await says('back to rooms', /Any more rooms/);
    await tidy('rooms again');

    // another floor
    await press('Another floor');
    await says('stairs', /Where do the stairs start\?/);
    await tidy('stairs');
    p = await plan();
    r = room(p, 'r1');
    await tap(await at(r.x + r.w / 2, r.y + r.h / 2), 1500);
    p = await plan();
    if (p.rooms.length !== 5 || p.rooms[4].sheet !== 1) fail('no floor above', JSON.stringify(p.rooms[4]));
    await says('upstairs', /./, /Upstairs is a sheet of its own/);
    await snap('upstairs');
    // a finger has to hit a door: one floor at a time where both would be tiny
    const big = async (what) => {
      const size = (await at(1, 0))[0] - (await at(0, 0))[0];
      if (size < 28) fail(what, '| a meter is', Math.round(size), 'points wide');
    };
    await big('upstairs');
    await tidy('upstairs');
    const up = (await page.eval('paper.flaps()')).filter((f) => f.room === 'r5');
    if (!up.length) fail('no flap upstairs');
    else {
      await tap(up.find((f) => f.side === 'left').at, 900);
      await press('A child');
      await sleep(500);
    }
    p = await plan();
    if (p.rooms.at(-1).kind !== 'kid' || p.rooms.at(-1).sheet !== 1)
      fail('the room upstairs is', JSON.stringify(p.rooms.at(-1)));
    await snap('kid');
    await tidy('two floors');

    // the questions
    await press('That’s my home');
    await says('doors', /Are the doors right/);
    await big('doors');
    await snap('doors');
    await tidy('doors');
    const door = (await plan()).doors.find((d) => d.a === 'r1' && d.b === 'r2');
    if ((await page.eval('paper.items()')).some((i) => i.what === 'door')) {
      const [x, y] = await at(door.x, door.y),
        [x2] = await at(door.x + 0.9, door.y);
      await drag([x, y], [x2, y]);
      const now = (await plan()).doors.find((d) => d.a === 'r1' && d.b === 'r2');
      if (!now || Math.abs(now.x - door.x - 0.9) > 0.35) fail('the door went from', door.x, 'to', now?.x);
      await tap(await at(now.x, now.y));
      await says('the only door', /Are the doors right/, /only way into/);
    }
    await on('That’s right');
    await says('ways out', /Any other way out/);
    await tidy('ways');
    await press('That’s every way out');
    await says('windows', /window that opens/);
    await snap('windows');
    await tidy('windows');
    p = await home();
    const win = p.rooms.find((q) => q.id === 'r2').window;
    await drag(
      await item('window', (i) => i.room === 'r2'),
      await at(room(p, 'r2').x - 0.2, room(p, 'r2').y + 1.6),
    );
    p = await home();
    if (room(p, 'r2').window.side !== 'left')
      fail('the window stayed at', win.side, JSON.stringify(room(p, 'r2').window));
    await on('That’s right');
    await tidy('alarms');
    await on('There are none');
    await tidy('height');
    await press('Street level');
    await sleep(900);
    await says('ready', /Now burn it down/);
    await snap('ready');
    await tidy('ready');
    p = await home();
    await page.eval(`paper.burn('r1')`);
    await sleep(3600);
    await snap('burnt');
    await tidy('burnt');

    // a place of work
    await press('Exit');
    await sleep(900);
    await tidy('start');
    await press('Draw where I work');
    await says('kind of place', /What kind of place/);
    await sleep(500);
    await snap('place');
    await tidy('kind of place');
    await press('A shop');
    await sleep(900);
    await snap('shop');
    await tidy('shop');
    for (const [side, from] of [
      ['top', 'r1'],
      ['right', 'r1'],
      ['top', 'r3'],
    ]) {
      const f = (await page.eval('paper.flaps()')).find((q) => q.side === side && q.room === from);
      if (!f) {
        fail('no flap', side, from);
        continue;
      }
      await tap(f.at, 900);
      await press('Yes');
    }
    await snap('shop-rooms');
    await tidy('shop with rooms');
    await press('That’s the whole place');
    await press('That’s right');
    await press('A back door');
    await press('never locked or blocked');
    await says('locked', /back door/, /sometimes locked/);
    await snap('locked');
    await tidy('locked');
    await press('That’s every way out');
    await press('That’s right');
    await says('sounders', /Where is the fire alarm heard/);
    p = await home();
    r = room(p, 'r1');
    await tap(await at(r.x + r.w / 2, r.y + r.h / 2));
    await snap('heard');
    await tidy('heard');
    await press('That’s all of them');
    await press('Street level');
    await sleep(900);
    await snap('shop-ready');
    await tidy('shop ready');
    await page.eval(`paper.burn('r1')`);
    await sleep(3600);
    await snap('shop-burnt');
    await tidy('shop burnt');
    const burnt = await state();
    if (!/Nothing warns whoever is in these three rooms/.test(burnt.say))
      fail('the fire on the shop floor:', burnt.say, burnt.who);
    await press('What helps?', 1200);
    await snap('shop-mend');
    await tidy('shop mending');
    await press('Make the first change', 1200);
    const asked = [];
    for (let i = 0; i < 12 && (await page.eval('!!paper.fix()')); i++) {
      const { say } = await state();
      asked.push(say);
      await tidy(say);
      if (/locked door/.test(say)) await snap('key');
      await page.eval(`document.querySelector('#keys button').click()`);
      await sleep(1100);
    }
    if (!asked.some((t) => /locked door/.test(t)))
      fail('the locked door is never mentioned:', asked.join(' '));
    await snap('shop-done');
    await tidy('shop done');
    await page.send('Page.reload');
    await sleep(1800);
    await press('Burn my shop', 900);
    await says('the shop is kept', /Now burn it down/);
  } catch (e) {
    fail(e.message);
    await snap('stopped');
  }
  if (errors.length) fail('errors on the page:', errors[0]);
  console.log(how, 'done');
  page.close();
}
const all = [
    ['change', 1440, 810, 1, 9871],
    ['change-phone', 390, 844, 2, 9872],
  ],
  only = process.argv[2];
await Promise.all(all.filter(([n]) => !only || n === only).map(visit));
console.log(bad ? `${bad} wrong` : 'everything can be moved');
process.exit(bad ? 1 : 0);
