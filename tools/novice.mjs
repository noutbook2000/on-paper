// Somebody who has never seen the page draws a home by touching what looks touchable, then makes every wrong move there is.
// A wrong move has to get an answer, and the way on has to stay on the screen.
import { writeFile } from 'node:fs/promises';
import { launch, root, site, sleep } from './browser.mjs';

const url = await site();
let bad = 0;

async function visit([how, w, h, dpr, port, query = '', what = 'family']) {
  const page = await launch(`n${port}`, port, { w, h, dpr }),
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
  };
  const snap = async (name) =>
    writeFile(
      `${root}shots/${how}-n${String(shot++).padStart(2, 0)}-${name}.jpg`,
      Buffer.from(
        (await page.send('Page.captureScreenshot', { format: 'jpeg', quality: 88 })).data,
        'base64',
      ),
    );
  const point = (kind, [x, y]) =>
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
        });
  const tap = async (at, wait = 700) => {
    await point('down', at);
    await sleep(50);
    await point('up', at);
    await sleep(wait);
  };
  const drag = async (a, b, name) => {
    await point('down', a);
    for (let i = 1; i <= 8; i++) {
      await point('move', [a[0] + ((b[0] - a[0]) * i) / 8, a[1] + ((b[1] - a[1]) * i) / 8]);
      await sleep(16);
    }
    if (name) {
      await sleep(900);
      await snap(name);
      const out = await page.eval(
        `(()=>{const r=paper.home.rooms.at(-1);return [[r.x,r.y],[r.x+r.w,r.y],[r.x,r.y+r.h],[r.x+r.w,r.y+r.h]].map(([x,y])=>paper.at(x,y)).filter(([x,y])=>x<0||y<0||x>innerWidth||y>innerHeight).length})()`,
      );
      if (name === 'bigger' && out) fail('the pulled room left the screen');
    }
    await point('up', b);
    await sleep(700);
  };
  const at = (x, y) => page.eval(`paper.at(${x},${y})`),
    plan = () => page.eval('JSON.stringify(paper.plan)').then(JSON.parse),
    state = () => page.eval('paper.state()');
  const flap = async (side, room = 'r1') =>
    (await page.eval('paper.flaps()')).find((f) => f.side === side && f.room === room)?.at;
  const press = async (label) => {
    const look = () =>
      page.eval(
        `(()=>{const b=[...document.querySelectorAll('main button')].find(b=>b.textContent===${JSON.stringify(label)});if(!b)return null;b.scrollIntoView({block:'nearest'});const r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;return [x,y,document.elementFromPoint(x,y)===b]})()`,
      );
    // a busy computer draws late: wait for the button, then for the words to stop moving
    let spot = await look();
    for (let k = 0; k < 40 && !spot?.[2]; k++) {
      await sleep(150);
      spot = await look();
    }
    if (!spot) throw Error(`no button “${label}” on “${(await state()).say}”`);
    if (!spot[2]) fail('the button is covered by something:', label);
    await tap(spot.slice(0, 2), 500);
  };
  const expect = async (what, { say, who, rooms }) => {
    const s = await state(),
      n = (await plan())?.rooms.length;
    if (say && !say.test(s.say)) fail(what, '| it says:', s.say);
    if (who && !who.test(s.who)) fail(what, '| small text:', s.who);
    if (rooms && n !== rooms) fail(what, '| rooms:', n, 'instead of', rooms);
  };
  /** Nothing lies on top of anything: flaps, words, buttons, the name of the way in. */
  const tidy = async (what) => {
    const clash = await page.eval(`(()=>{
      const box=(e)=>{const r=e.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]}, hit=(a,b,p=0)=>a[0]<b[2]-p&&b[0]<a[2]-p&&a[1]<b[3]-p&&b[1]<a[3]-p, out=[];
      const flaps=[...document.querySelectorAll('#flaps .body')].map(box), range=document.createRange();
      const words=['say','who'].flatMap((id)=>{range.selectNodeContents(document.getElementById(id));return [...range.getClientRects()].map((r)=>[r.left,r.top,r.right,r.bottom])});
      const buttons=[...document.querySelectorAll('main button')].filter((b)=>b.offsetHeight).map(box), way=document.getElementById('way');
      const texts=[...words,...buttons];
      for(const f of flaps){ if(texts.some((t)=>hit(f,t,2))) out.push('a flap lies on the text'); if(f[0]<0||f[1]<0||f[2]>innerWidth||f[3]>innerHeight) out.push('a flap is off the screen'); }
      if(way&&!way.hidden){const q=box(way); if(texts.some((t)=>hit(q,t,2))) out.push('“Front door” lies on the text'); if(flaps.some((f)=>hit(q,f,2))) out.push('“Front door” lies on a flap'); if(paper.home.rooms.some((r)=>{const a=paper.at(r.x,r.y+r.h),b=paper.at(r.x+r.w,r.y+r.h),t=paper.at(r.x,r.y);return hit(q,[a[0],t[1],b[0],Math.min(a[1],b[1])+4])})) out.push('“Front door” lies on the paper'); if(q[0]<0||q[2]>innerWidth||q[3]>innerHeight) out.push('“Front door” off the screen');}
      for(const b of buttons) if(b[3]>innerHeight+1||b[1]<0) out.push('a button is off the screen');
      return [...new Set(out)]})()`);
    if (clash.length) fail(what, '|', clash.join(', '));
  };
  const family = async () => {
    await snap('start');
    await press('Draw my home');
    await sleep(900);
    await snap('first');
    await tidy('first screen');
    await expect('first screen', { say: /Start at your front door/, who: /Touch/, rooms: 1 });

    // the straight way: only touches
    await tap(await flap('top'));
    await sleep(700);
    await expect('touched a flap', { say: /^Is this/, rooms: 2 });
    await snap('named');
    await tidy('name of the room');
    await press('Living room');
    await sleep(900);
    await expect('after the first room', { say: /What comes next/ });
    await snap('next');
    await tidy('what next');
    await tap(await flap('left'));
    await sleep(500);
    await press('Yes');
    await sleep(800);
    await expect('after the second room', { say: /next room/i, rooms: 3 });
    await press('That’s all the rooms');
    await sleep(400);
    await expect('no bedroom yet', { say: /Where do you sleep/ });
    await snap('where-sleep');
    await tidy('where you sleep');
    await tap(await flap('right'));
    await sleep(500);
    await expect('bedroom', { rooms: 4 });
    await press('My partner and me');
    await sleep(800);
    await expect('after the bedroom', { say: /Any more rooms/ });
    await snap('enough');
    await tidy('enough rooms');
    await tap(await at(2, -1));
    await expect('touched a finished room', { say: /^Living room\.$/ });
    await snap('amend');
    await tidy('changing a room');
    await press('Done');
    await sleep(400);

    // every wrong move
    const before = await plan();
    await tap(await at(2, before.rooms[0].y + before.rooms[0].h + 2.2));
    await expect('touched the bare table', { say: /Any more rooms/, rooms: 4 });
    const middle = await at(2, 1.5);
    await drag(middle, [middle[0] + 13, middle[1] - 13]);
    await expect('short pull', { who: /Pull out past the wall/, rooms: 4 });
    await snap('short');
    await tidy('short pull');
    await drag(middle, await at(2, 5));
    await expect('through the front door', { who: /front door stays clear/, rooms: 4 });
    await drag(await at(2, -1), await at(2, -5.4), 'pulling');
    await sleep(300);
    await expect('pulled from a room', { say: /^Is this/, rooms: 5 });
    await press('Remove it');
    await sleep(400);
    await expect('took it away', { rooms: 4 });

    // the questions
    await press('That’s my home');
    await sleep(500);
    await expect('doors', { say: /Are the doors right/ });
    await snap('doors');
    await tidy('doors');
    const doors = (await page.eval('paper.items()')).filter((i) => i.what === 'door'),
      count = (await plan()).doors.length,
      dashed = doors.find((d) => !d.on);
    if (dashed) {
      await tap(dashed.at);
      if ((await plan()).doors.length !== count + 1) fail('the door was not added');
      await tap(dashed.at);
      if ((await plan()).doors.length !== count) fail('the door was not taken away');
    }
    await tap(doors.find((d) => d.on).at);
    await expect('the only way into a room', { who: /only way into/ });
    if ((await plan()).doors.length !== count) fail('a room lost its only door');
    await press('That’s right');
    await sleep(400);
    await expect('ways out', { say: /Is there another way out/ });
    await snap('ways');
    await tidy('ways out');
    await press('No, only the front door');
    await sleep(400);
    await expect('windows', { say: /window that opens/ });
    await snap('windows');
    await tidy('windows');
    const glass = () => page.eval(`paper.home.rooms.filter(r=>r.window).map(r=>r.id).join()`),
      had = await glass();
    await tap(await at(2, -1));
    if ((await glass()) === had) fail('the window did not change');
    await tap(await at(2, -1));
    if ((await glass()) !== had) fail('the window did not come back');
    await press('That’s right');
    await sleep(400);
    await expect('alarms', { say: /smoke alarm/ });
    await tap(await at(2, -1));
    await snap('alarms');
    await tidy('alarms');
    await press('That’s all of them');
    await sleep(400);
    await expect('floor', { say: /How high/ });
    await snap('height');
    await tidy('floor');
    await press('Street level');
    await sleep(900);
    await expect('done', { say: /Now burn it down/ });
    await snap('ready');
    await tidy('finished home');
    await tap(await at(2, 1.5));
    await sleep(2600);
    await snap('burnt');
  };
  /** One room to live and sleep in: the room by the front door is not a hall, and no bedroom is ever unfolded. */
  const studio = async () => {
    await press('Draw my home');
    await press('This isn’t a hall');
    await expect('first room', { say: /What is this room/ });
    await snap('first-name');
    await tidy('name of the first room');
    await press('Living room');
    await sleep(500);
    await tap(await flap('left'));
    await sleep(500);
    await press('Bathroom');
    await sleep(600);
    await press('That’s all the rooms');
    await tap(await at(2, 1.5));
    await expect('I sleep here', { say: /Who sleeps there/ });
    await snap('who');
    await tidy('who sleeps');
    await press('Me');
    await sleep(500);
    await press('That’s right');
    await press('No, only the front door');
    await press('That’s right');
    await press('There are none');
    await press('Two floors up');
    await sleep(900);
    await expect('studio done', { say: /Now burn it down/ });
    const [who] = await page.eval('paper.home.people');
    if (who?.room !== 'r1') fail('sleeps in the wrong room', JSON.stringify(who));
    await tap(await at(-1.4, 1.5));
    await sleep(2600);
    await expect('the bathroom burns', { say: /Nothing wakes you|wakes <b>you/ });
    await snap('studio-burnt');
  };
  /** Tries to go all the way around the front door, then opens a home that was drawn like that before it was forbidden. */
  const around = async () => {
    await press('Draw my home');
    await sleep(500);
    for (const side of ['left', 'right']) {
      await tap(await flap(side));
      await sleep(400);
      await press('Yes');
      await sleep(500);
      const wing = (await plan()).rooms.at(-1).id;
      await tap(await flap('bottom', wing));
      await sleep(400);
      await press('Yes');
      await sleep(500);
      const low = (await plan()).rooms.at(-1).id;
      const inner = await flap(side === 'left' ? 'right' : 'left', low);
      if (inner) fail('a flap faces the way in');
      await tidy('wing ' + side);
    }
    await snap('wings');
    const n = (await plan()).rooms.length,
      low = (await plan()).rooms.at(-1),
      c = [low.x + low.w / 2, low.y + low.h / 2];
    await drag(await at(...c), await at(2, c[1]));
    await expect('across the way in', { who: /front door stays clear/, rooms: n });
    await snap('refused');
    const old = {
      base: 1,
      next: 6,
      asked: true,
      front: { room: 'r1', side: 'bottom', at: 2 },
      rooms: [
        ['r1', 'living', 0, 0, 4, 3],
        ['r2', 'kitchen', 4, 0, 3, 3, 'r1', 'right'],
        ['r3', 'ours', 4, 3, 3, 2, 'r2', 'bottom'],
        ['r4', 'other', -4, 0, 4, 8, 'r1', 'left'],
        ['r5', 'other', 0, 5, 7, 3, 'r4', 'right'],
      ].map(([id, kind, x, y, w, h, from, side]) => ({ id, kind, x, y, w, h, from, side })),
      doors: [
        ['r1', 'r2', 4, 1.5, true],
        ['r2', 'r3', 5.5, 3, false],
        ['r1', 'r4', 0, 1.5, true],
        ['r4', 'r5', 0, 6.5, true],
      ].map(([a, b, x, y, vert]) => ({ a, b, x, y, vert })),
    };
    await page.eval(`localStorage.setItem('on-paper.home', ${JSON.stringify(JSON.stringify(old))})`);
    await page.send('Page.navigate', { url: url + query });
    await sleep(1300);
    await press('Finish drawing my home');
    await sleep(800);
    await expect('old home around its door', { say: /has to lead outside/, rooms: 5 });
    await snap('shut');
    await tidy('old home');
    await press('Clear the way');
    await sleep(800);
    await expect('the way is clear', { say: /Any more rooms/, rooms: 4 });
    await snap('cleared');
  };
  /** Bigger and smaller rooms, a floor above, a missing door, and a drawing thrown away and brought back. */
  const stairs = async () => {
    await press('Draw my home');
    await sleep(500);
    const size = async () => {
      const r = (await plan()).rooms.at(-1);
      return [r.w, r.h];
    };
    await tap(await flap('left'));
    await sleep(400);
    const usual = await size();
    await press('Remove it');
    await sleep(500);
    let a = await flap('left');
    await drag(a, [Math.max(8, a[0] - (finger ? 50 : 130)), a[1]], 'bigger');
    const big = await size();
    if (big[0] < usual[0] + 1) fail('pulled out, yet the room is no bigger', usual, big);
    await press('Remove it');
    await sleep(500);
    a = await flap('left');
    await drag(a, [a[0] + (finger ? 16 : 45), a[1]]);
    const less = await size();
    if (less[0] > usual[0]) fail('pushed in, yet the room grew', usual, less);
    await press('Kitchen');
    await sleep(700);
    a = await flap('right');
    await drag(a, await at(2, 1.5));
    if ((await plan()).rooms.length !== 2) fail('put the flap back, yet a room appeared');
    await tap(await flap('right'));
    await press('Hall');
    await sleep(700);
    await press('Another floor');
    await expect('stairs', { say: /Where do the stairs start/ });
    await snap('stairs');
    await tidy('stairs');
    await tap(await at(2, 1.5));
    await sleep(900);
    await expect('upstairs', { who: /Upstairs is a sheet of its own/ });
    await snap('upstairs');
    await tidy('upstairs');
    const up = (await plan()).rooms.at(-1).id;
    await tap(await flap('right', up));
    await sleep(400);
    await press('Me');
    await sleep(700);
    const floor = await page.eval('paper.home.rooms.at(-1).floor-paper.home.rooms[0].floor');
    if (floor !== 1) fail('the bedroom is not one floor up', floor);
    if (!(await flap('top'))) await press('Entrance floor'); // a small screen shows one floor at a time
    await sleep(700);
    await tap(await flap('top'));
    await sleep(400);
    await press('Living room');
    await sleep(700);
    await sleep(400);
    await snap('six');
    await tidy('six rooms');
    await press('Start over');
    await sleep(700);
    await expect('started over', { say: /Start at your front door/, rooms: 1 });
    await snap('again');
    await tidy('started over');
    await press('Bring my home back');
    await sleep(700);
    await expect('brought back', { rooms: 6 });
  };
  try {
    if (finger) await page.send('Emulation.setTouchEmulationEnabled', { enabled: true });
    await page.send('Page.navigate', { url: url + query });
    await sleep(1300);
    await { family, studio, stairs, around }[what]();
    console.log(how, 'passed, errors on the page', errors.length);
  } catch (x) {
    bad++;
    console.log(how, 'CRASH', x.message);
    await snap('crash');
  }
  if (errors.length) {
    bad++;
    console.log(how, errors[0]);
  }
  page.close();
}
await Promise.all(
  [
    ['wide', 1440, 810, 1, 9701],
    ['phone', 390, 844, 2, 9702],
    ['small', 360, 640, 2, 9703],
    ['flat', 390, 844, 1, 9704, '?flat'],
    ['studio', 390, 844, 2, 9705, '', 'studio'],
    ['tall', 390, 844, 2, 9706, '', 'stairs'],
    ['desk', 1440, 810, 1, 9707, '', 'stairs'],
    ['yard', 390, 844, 2, 9708, '', 'around'],
    ['court', 1440, 810, 1, 9709, '', 'around'],
  ].map(visit),
);
process.exit(bad ? 1 : 0);
