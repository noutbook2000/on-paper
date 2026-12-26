// Brings the picture of a plan, and makes a home of it with a finger and with a mouse: papers taken off, laid, framed and pulled, a second floor, two floors in one picture, a picture nothing can be made out on, and a document whose pages are floors.
import { crc32, deflateSync } from 'node:zlib';
import { readFile, writeFile } from 'node:fs/promises';
import { launch, part, root, site, sleep } from './browser.mjs';
import { drawn } from '../test/papers.mjs';
import { pdf, strokes, write } from '../test/pdfs.mjs';

const url = await site();
let bad = 0;
/** A picture as a file. */
function png({ data, width, height }) {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      for (let k = 0; k < 3; k++)
        raw[y * (width * 3 + 1) + 1 + x * 3 + k] = data[(y * width + x) * 4 + k];
  const part = (type, body) => {
      const b = Buffer.concat([Buffer.from(type), body]),
        size = Buffer.alloc(4),
        sum = Buffer.alloc(4);
      size.writeUInt32BE(body.length);
      sum.writeUInt32BE(crc32(b));
      return Buffer.concat([size, b, sum]);
    },
    head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head.set([8, 2], 8);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    part('IHDR', head),
    part('IDAT', deflateSync(raw)),
    part('IEND', Buffer.alloc(0)),
  ]).toString('base64');
}
function beside(a, b, gap = 90) {
  const width = a.width + b.width + gap,
    height = Math.max(a.height, b.height),
    data = new Uint8ClampedArray(width * height * 4).fill(255);
  for (const [p, dx] of [
    [a, 0],
    [b, a.width + gap],
  ])
    for (let y = 0; y < p.height; y++)
      data.set(p.data.subarray(y * p.width * 4, (y + 1) * p.width * 4), (y * width + dx) * 4);
  return { data, width, height };
}
const first = drawn(7, 1),
  second = drawn(15),
  PICTURES = {
    photo: png(first.picture),
    upper: png(second.picture),
    both: png(beside(drawn(6).picture, second.picture)),
    blank: png({ width: 640, height: 480, data: new Uint8ClampedArray(640 * 480 * 4).fill(236) }),
    text: Buffer.from('not a picture').toString('base64'),
  };
/** A document: a page of writing, a floor on each of the next two, and a page of writing. */
const lines = (n, y) => Array.from({ length: n }, (_, i) => write(70, y - i * 17, 10, 'The house stands on a plot of its own and was built with brick walls and a wooden roof.')).join(''),
  floorPage = (p, title) => {
    const k = Math.min(400 / p.W, 330 / p.H);
    return { w: 595, h: 842, body: write(70, 770, 22, title) + strokes(p, 90, 340, k) + lines(9, 290) };
  },
  ground = drawn(6),
  text = { w: 595, h: 842, body: write(70, 770, 22, 'About the house') + lines(36, 720) };
Object.assign(PICTURES, {
  document: pdf([text, floorPage(ground, 'Ground floor'), floorPage(second, 'Upper floor'), text]).toString('base64'),
  page: pdf([floorPage(ground, 'Ground floor')]).toString('base64'),
  locked: pdf([text], {
    info: `/ID [<00><00>] /Encrypt << /Filter /Standard /V 1 /R 2 /P -4 /O <${'11'.repeat(32)}> /U <${'22'.repeat(32)}> >>`,
  }).toString('base64'),
  damaged: Buffer.from('%PDF-1.7\n' + 'nothing '.repeat(300)).toString('base64'),
});
for (const name of ['fax', 'jbig2', 'jpx'])
  PICTURES[name] = (await readFile(new URL(`../test/scans/${name}.pdf`, import.meta.url))).toString('base64');

async function visit([how, w, h, dpr, port, half]) {
  const page = await launch(`l${port}`, port, { w, h, dpr }),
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
        `${root}shots/${how}-l${half}${String(shot++).padStart(2, 0)}-${name}.jpg`,
        Buffer.from((await page.send('Page.captureScreenshot', { format: 'jpeg', quality: 88 })).data, 'base64'),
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
    tap = async (at, wait = 700) => {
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
    says = () => page.eval(`document.getElementById('say').textContent`),
    /** Until the page has drawn everything and nothing moves any more. */
    calm = async () => {
      for (let i = 0, last = ''; i < 40; i++) {
        await page.eval('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1))))');
        await sleep(350);
        const now = await page.eval(
          `JSON.stringify([paper.tracer.ready&&paper.tracer.papers().map(p=>p.box),document.querySelector('main').className])`,
        );
        if (now === last && !now.includes('off')) return sleep(700);
        last = now;
      }
    },
    press = async (text, wait = 750) => {
      const got = await page.eval(
        `(()=>{const b=[...document.querySelectorAll('main button')].find(b=>b.textContent===${JSON.stringify(text)});b?.click();return !!b})()`,
      );
      if (!got) fail('no button', text, 'under', await says());
      await sleep(wait);
    },
    plan = () => page.eval('JSON.stringify(paper.plan)').then(JSON.parse),
    papers = () =>
      page.eval('JSON.stringify(paper.tracer.papers().map(({choose,...p})=>p))').then(JSON.parse),
    middle = async (id) => {
      const r = (await plan()).rooms.find((q) => q.id === id);
      return page.eval(`paper.at(${r.x + r.w / 2},${r.y + r.h / 2})`);
    },
    bring = async (name) => {
      await page.eval(
        `paper.bring(new File([Uint8Array.from(atob(${JSON.stringify(PICTURES[name])}),c=>c.charCodeAt(0))],'plan.png',{type:'image/png'})).then(()=>1)`,
      );
      for (let i = 0; i < 50 && !['text', 'document', 'locked', 'damaged'].includes(name) && !(await says()).startsWith('You already') && !(await page.eval('paper.tracer.ready')); i++) await sleep(200);
      await calm();
    },
    open = async (path = '') => {
      await page.send('Page.navigate', { url: url + path });
      for (let i = 0; i < 60; i++) {
        await sleep(200);
        if (await page.eval('!!window.paper')) break;
      }
      await calm();
    },
    /** Says yes to every name until the questions about names are over. */
    names = async (picks = []) => {
      for (let i = 0; i < 20; i++) {
        const say = await says();
        if (!/^(Is this|What room)/.test(say)) return;
        const pick = picks.shift();
        await press(pick ?? (say.startsWith('What') ? 'Just a room' : 'Yes'));
      }
      fail('the names never end');
    };

  let p;
  if (half === 1) {
    // ——— the picture, and the papers on it
    await open();
    await page.eval('localStorage.clear()');
    await press('Draw my home');
    await snap('start');
    await bring('photo');
    const all = await papers();
    await snap('papers');
    if (all.length !== first.rooms.length) fail('rooms found', all.length, 'of', first.rooms.length);
    const one = all[0];
    await tap(one.at);
    if ((await papers()).length !== all.length - 1) fail('a touch does not take a paper off');
    await snap('off');
    await tap(one.at);
    const again = await papers();
    if (again.length !== all.length) fail('a touch does not lay a paper');
    const back = again.find((p) => Math.hypot(p.at[0] - one.at[0], p.at[1] - one.at[1]) < 14);
    if (!back || back.box.some((v, i) => Math.abs(v - one.box[i]) > 2)) fail('the new paper is another one', one.box, back?.box);
    // framed by hand, a little beside the walls
    await tap(one.at);
    const [l, t, r, b] = one.box;
    await drag([l + 5, t + 5], [r - 5, b - 5]);
    const framed = (await papers()).find((p) => Math.hypot(p.at[0] - one.at[0], p.at[1] - one.at[1]) < 14);
    if (!framed) fail('a frame drawn by hand makes no paper');
    // an edge pulled inward and out again
    const big = [...(await papers())].sort((p, q) => q.box[2] - q.box[0] - p.box[2] + p.box[0])[0],
      y = big.at[1];
    await drag([big.box[2] - 4, y], [big.box[2] - (big.box[2] - big.box[0]) * 0.2, y]);
    const less = (await papers()).find((p) => p.of === big.of);
    if (!(less.box[2] < big.box[2] - 25)) fail('an edge cannot be pulled', big.box[2], less?.box[2]);
    await snap('pulled');
    await drag([less.box[2] - 4, y], [big.box[2] + 2, y]);
    const whole = (await papers()).find((p) => p.of === big.of);
    if (Math.abs(whole.box[2] - big.box[2]) > 14) fail('the edge does not go back', big.box[2], whole.box[2]);
    if ((await papers()).length !== all.length) fail('papers after all that', (await papers()).length);

    // ——— the questions
    await press('Yes, every room', 1500);
    if (!(await says()).includes('front door')) fail('the front door comes first, not', await says());
    await snap('front');
    await press('Back to the picture', 1200);
    if ((await papers()).length !== all.length) fail('the picture forgot its papers');
    await press('Yes, every room', 1500);
    const before = (await plan()).front,
      to = await page.eval(
        `(async()=>{const {places}=await ${part('move.js')};const {spot}=await ${part('build.js')};const p=paper.plan;const q=places(p,'front').find(q=>q.side!==p.front.side&&q.room!==p.front.room);return paper.at(...spot(p.rooms.find(r=>r.id===q.room),q.side,(q.lo+q.hi)/2))})()`,
      );
    await tap(to);
    if ((await plan()).front.room === before.room) fail('the front door does not go where it is told');
    if (!(await says()).includes('front door')) fail('a moved front door ends the question');
    await press('Yes, that’s it');
    await snap('name');
    if (!/^(Is this|What room)/.test(await says())) fail('no question about names', await says());
    // left in the middle, it goes on from there
    await open();
    await press('Finish drawing my home');
    if (!/^(Is this|What room)/.test(await says())) fail('the names are forgotten', await says());
    await names([undefined, 'My partner and me', undefined, 'A child']);
    if ((await says()) !== 'Any more rooms?') fail('after the names', await says());
    p = await plan();
    if (p.rooms.some((q) => q.guess) || p.front.guess) fail('something is still a guess');
    if (!p.rooms.some((q) => q.kind === 'ours') || !p.rooms.some((q) => q.kind === 'kid')) fail('names', p.rooms.map((q) => q.kind));
    await snap('named');

    // ——— another floor with a picture of its own
    await press('Another floor');
    await tap(await middle(p.front.room), 1500);
    if (!(await says()).includes('room')) fail('after the stairs', await says());
    await snap('upstairs');
    await bring('upper');
    if (!(await papers()).length) fail('no papers for the upper floor');
    await press('Yes, every room', 1500);
    await snap('stairs');
    if ((await says()) !== 'Where are the stairs?') fail('no question about the stairs', await says());
    p = await plan();
    const step = p.doors.find((d) => d.stairs),
      upper = p.rooms.filter((q) => q.sheet === 1),
      other = upper.find((q) => q.id !== step.b);
    if (upper.length !== second.rooms.length) fail('rooms upstairs', upper.length, 'of', second.rooms.length);
    await tap(await middle(other.id));
    if ((await plan()).doors.find((d) => d.stairs).b !== other.id) fail('the stairs do not move');
    await press('That’s right');
    await names();
    if (!(await says()).startsWith('Any more')) fail('after the upper floor', await says());
    await snap('two');
    await press('That’s my home');
    for (let i = 0; i < 12 && !(await says()).startsWith('How high'); i++)
      await page.eval(`document.querySelector('#acts button').click()`).then(() => sleep(700));
    await press('Street level', 1500);
    if (!(await says()).startsWith('Now burn')) fail('the home cannot be burned', await says());
    await page.eval('paper.burn(paper.home.rooms[0].id)');
    await sleep(2600);
    await snap('burned');
  } else if (half === 3) {
    // ——— a document: one page is the ground floor, another one the upper floor
    const leaf = async (n) => {
        await tap(
          await page.eval(
            `(()=>{const e=document.querySelector('#pages button[data-n="${n}"]');e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`,
          ),
          500,
        );
      },
      papersNow = async () => {
        for (let i = 0; i < 60 && !(await page.eval('paper.tracer.ready')); i++) await sleep(150);
        await calm();
        return (await papers()).length;
      },
      // what was read before must not show between the pages
      bareTable = async (when) => {
        if (
          await page.eval(
            `(()=>{const c=document.getElementById('photo');return c.width>0&&c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4===3&&v)})()`,
          )
        )
          fail('an old plan lies under the pages', when);
      };
    await open();
    await page.eval('localStorage.clear()');
    await open();
    await bring('document');
    if ((await says()) !== 'Which page has your plan?') fail('no question about the page', await says());
    for (let i = 0; i < 30 && (await page.eval(`document.querySelectorAll('#pages canvas').length`)) < 4; i++) await sleep(150);
    if ((await page.eval(`document.querySelectorAll('#pages canvas').length`)) !== 4) fail('pages are missing');
    await leaf(3);
    await leaf(3);
    if (await page.eval(`!!document.querySelector('#pages [aria-pressed=true]')`)) fail('a second touch does not let go of a page');
    await leaf(2);
    await leaf(3);
    await snap('pages');
    await press('These are my floors');
    let n = await papersNow();
    if (n !== ground.rooms.length) fail('rooms on the page of the ground floor', n, 'of', ground.rooms.length);
    await snap('ground');
    await tap((await papers())[0].at);
    await press('Yes, every room');
    n = await papersNow();
    if (n !== second.rooms.length) fail('rooms on the page of the upper floor', n, 'of', second.rooms.length);
    await press('Back');
    if ((await papers()).length !== ground.rooms.length - 1) fail('the first page forgot what was done to it');
    await press('Back');
    if ((await says()) !== 'Which page has your plan?') fail('no way back to the pages', await says());
    await bareTable('after going back');
    await press('These are my floors');
    await papersNow();
    await press('Yes, every room');
    await papersNow();
    await press('Yes, every room');
    if ((await says()) !== 'And this floor?') fail('no question about the second page', await says());
    await press('Upstairs', 1500);
    p = await plan();
    if (p.rooms.filter((q) => !q.sheet).length !== ground.rooms.length || p.rooms.filter((q) => q.sheet === 1).length !== second.rooms.length)
      fail('rooms on the floors', p.rooms.map((q) => q.sheet ?? 0).join(''));
    if (!(await says()).includes('front door')) fail('the front door comes first, not', await says());
    await press('Yes, that’s it');
    await press('That’s right');
    await press('All the names are right');
    if (!(await says()).startsWith('Any more')) fail('after a document', await says());

    // ——— a document with one page, and a frame drawn around the plan on it
    await open();
    await page.eval('localStorage.clear()');
    await open();
    await bring('page');
    n = (await papers()).length;
    if (n !== ground.rooms.length) fail('rooms on a single page', n, 'of', ground.rooms.length);
    await bring('document');
    await bareTable('after another file');
    await bring('page');
    await press('Show where the plan is');
    await snap('frame');
    if ((await says()) !== 'Where is the plan?') fail('nothing to frame', await says());
    await press('Back');
    if ((await papers()).length !== n) fail('looking at the page costs papers');
    await press('Show where the plan is');
    // the page is as high as the words leave it; the plan begins at 90, 172 of 595, 842 and goes to 490, 502
    const [x0, y0, k] = await page.eval(
      `(()=>{const t=document.getElementById('told').getBoundingClientRect(),a=document.getElementById('hand').getBoundingClientRect(),w=innerWidth>1000?innerWidth*.59:innerWidth-32,h=innerWidth>1000?innerHeight*.82:a.top-t.bottom-34,x=innerWidth>1000?innerWidth*.375:16,y=innerWidth>1000?innerHeight*.11:t.bottom+16,k=Math.min(w/595,h/842);return [x+(w-595*k)/2,y+(h-842*k)/2,k]})()`,
    );
    await drag([x0 + 70 * k, y0 + 150 * k], [x0 + 510 * k, y0 + 520 * k]);
    n = await papersNow();
    if (n !== ground.rooms.length) fail('rooms in the frame', n, 'of', ground.rooms.length, await says());
    await press('Yes, every room', 1500);
    if ((await plan()).rooms.length !== ground.rooms.length) fail('the framed plan is another one');

    // ——— scans, each packed in a way of its own, and files that cannot be used
    for (const name of ['fax', 'jbig2', 'jpx']) {
      await open();
      await page.eval('localStorage.clear()');
      await open();
      await bring(name);
      n = (await papers()).length;
      if (n !== ground.rooms.length) fail(name, 'gives', n, 'rooms of', ground.rooms.length);
    }
    for (const [name, answer] of [
      ['locked', 'That PDF asks for a password.'],
      ['damaged', 'I can’t open that PDF.'],
    ]) {
      await open();
      await bring(name);
      if ((await says()) !== answer) fail(name, 'is answered with', await says());
      await press('Back');
      if (!(await says()).startsWith('Burn your home')) fail('no way back from it', await says());
    }
  } else {
    // ——— two floors in one picture
    await open();
    await page.eval('localStorage.clear()');
    await open();
    await bring('both');
    await snap('both');
    await press('Yes, every room');
    if ((await says()) !== 'Are these two floors?') fail('two floors are not noticed', await says());
    await press('Yes, separate floors');
    const list = await papers(),
      left = list.sort((a, b) => a.at[0] - b.at[0])[0];
    await tap(left.at);
    if ((await says()) !== 'And this floor?') fail('no question about the other floor', await says());
    await snap('floor');
    await press('Upstairs', 1500);
    p = await plan();
    if (!p.rooms.some((q) => q.sheet === 1) || !p.rooms.some((q) => !q.sheet)) fail('not two floors');
    await press('Yes, that’s it');
    if ((await says()) !== 'Where are the stairs?') fail('stairs between them', await says());
    await press('That’s right');
    await press('All the names are right');
    if (!(await says()).startsWith('Any more')) fail('after two floors', await says());

    // ——— a picture nothing can be made out on: every room by hand
    await open();
    await page.eval('localStorage.clear()');
    await open('?flat');
    await bring('blank');
    if ((await papers()).length) fail('rooms on a blank sheet');
    // the sheet is four wide and three high, in the middle of what the words leave free
    const box = await page.eval(
      `JSON.stringify((()=>{const t=document.getElementById('told').getBoundingClientRect(),a=document.getElementById('hand').getBoundingClientRect();if(innerWidth>1000)return[innerWidth*.45,innerHeight*.2,innerWidth*.9,innerHeight*.85];const m=(t.bottom+a.top)/2,h=(innerWidth-32)*.36;return[30,m-h,innerWidth-30,m+h]})())`,
    );
    const [x0, y0, x1, y1] = JSON.parse(box),
      mx = (x0 + x1) / 2,
      my = (y0 + y1) / 2;
    await tap([mx, my]);
    await snap('blank');
    for (const [a, c] of [
      [[x0, y0], [mx - 4, my]],
      [[mx + 5, y0 + 6], [x1, my - 5]],
      [[x0 + 4, my + 6], [x1 - 3, y1]],
    ])
      await drag(a, c);
    if ((await papers()).length !== 3) fail('three frames make', (await papers()).length, 'papers');
    await snap('hand');
    await press('Yes, every room', 1500);
    if ((await plan()).rooms.length !== 3) fail('three frames make', (await plan()).rooms.length, 'rooms');
    await snap('made');
    // rooms far apart: something is missing between them
    await press('Back to the picture', 1000);
    await tap((await papers()).sort((a, b) => b.at[1] - a.at[1])[0].at);
    await drag([x0, y1 - 40], [x1, y1]);
    await press('Yes, every room');
    if ((await says()) !== 'Something is missing.') fail('a gap goes unnoticed', await says());
    await snap('gap');
    await press('Leave the pale ones out', 1500);
    if ((await plan()).rooms.length !== 2) fail('the pale room is still there');
    // ——— a place of work, in a browser that cannot read beside the page
    await open();
    await page.eval('localStorage.clear()');
    await open();
    await page.eval('window.Worker=function(){throw Error("no workers")};1');
    await press('Draw where I work');
    await press('An office');
    await bring('photo');
    if ((await papers()).length !== first.rooms.length) fail('without a worker', (await papers()).length, 'papers');
    await press('Yes, every room', 1500);
    if (!(await says()).startsWith('Is this the front door')) fail('the front door of an office', await says());
    await press('Yes, that’s it');
    await snap('office');
    await names();
    if (!(await says()).startsWith('Any more')) fail('after the names of an office', await says());
    if ((await plan()).work !== 'office') fail('the office became a home');
    if ((await plan()).rooms.some((q) => ['me', 'ours', 'kid'].includes(q.kind))) fail('somebody sleeps in the office');
    // ——— no picture at all
    await open();
    await bring('text');
    if ((await says()) !== 'I can’t open that file.') fail('a text file is taken for a picture', await says());
    await press('Back');
    if (!(await says()).startsWith('Burn your home')) fail('no way back to the start', await says());
    await press('Draw my home');
    await bring('text');
    await press('Back');
    if (!(await says()).startsWith('Start at')) fail('no way back to the drawing', await says());
    // ——— a plan from the first screen
    await open();
    await page.eval('localStorage.clear()');
    await open();
    await snap('first');
    await page.eval('window.chosen=0;HTMLInputElement.prototype.click=function(){if(this.type==="file")window.chosen++};1');
    await press('Use my plan (photo or PDF)');
    if (!(await page.eval('window.chosen'))) fail('the first screen does not ask for a file');
    await bring('photo');
    await press('Yes, every room', 1500);
    await press('Yes, that’s it');
    const home = () => page.eval('localStorage.getItem("on-paper.home")');
    const kept = await home();
    if (!kept || JSON.parse(kept).rooms.length !== first.rooms.length) fail('a home from the first screen is not kept');
    // ——— and one more, when a home is there already
    await open();
    await bring('photo');
    if ((await says()) !== 'You already drew a home.') fail('a drawn home is replaced without a word', await says());
    await snap('already');
    await press('Keep my home');
    if (!(await says()).startsWith('Burn your home') || (await home()) !== kept) fail('the drawn home is not kept', await says());
    await bring('photo');
    await press('Use the new plan', 1500);
    await calm();
    if (!(await papers()).length) fail('the new plan is not read');
    await press('Back');
    if (!(await says()).startsWith('Burn your home') || (await home()) !== kept) fail('looking at a new plan costs the drawn home', await says());
  }

  if (errors.length) fail('errors on the page', ...errors.slice(0, 3));
  page.close();
}
await Promise.all(
  [
    ['wide', 1440, 900, 1, 9571, 1],
    ['wide', 1440, 900, 1, 9572, 2],
    ['tall', 390, 844, 2, 9573, 1],
    ['tall', 390, 844, 2, 9574, 2],
    ['wide', 1440, 900, 1, 9575, 3],
    ['tall', 390, 844, 2, 9576, 3],
  ].map(visit),
);
console.log(bad ? `${bad} wrong` : 'plans: all right');
process.exit(bad ? 1 : 0);
