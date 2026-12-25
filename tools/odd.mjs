// Awkward homes and awkward browsers: no WebGL, a studio high up, two floors, coming back later, keyboard only, and how smooth a pull is.
import { writeFile } from 'node:fs/promises';
import { start, edit } from '../public/build.js';
import { add, house, launch, root, site, sleep } from './browser.mjs';

const url = await site();
let bad = 0;
let studio = edit(start(), 'r1', { kind: 'hall' });
studio = { ...add(add(studio, 'r1', [0, -5], 'mine'), 'r1', [-5, 0], 'bath'), base: 5, asked: true };
const silent = studio;
studio = edit(studio, 'r2', { alarm: true });
let home = house();
home = { ...edit(edit(home, 'r5', { alarm: true }), 'r2', { alarm: true }), asked: true };
const jobs = [
  ['flat', 1200, 760, '?flat', home, 'r5', /Nobody can get to your child and the grandparent/],
  ['studio', 390, 844, '', studio, 'r1', /You can only wait/],
  ['silent', 390, 844, '', silent, 'r3', /Nothing wakes you/],
  ['floors', 1440, 810, '', home, 'r5', /Nobody can get to your child and the grandparent/],
];
await Promise.all(
  jobs.map(async ([name, w, h, q, plan, burn, want], i) => {
    const pg = await launch(`o${i}`, 9501 + i, { w, h, dpr: 1.5 }),
      err = [];
    pg.on((d) => {
      if (d.method === 'Runtime.exceptionThrown')
        err.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text);
    });
    const snap = async (n) =>
      writeFile(
        `${root}shots/odd-${n}.jpg`,
        Buffer.from(
          (await pg.send('Page.captureScreenshot', { format: 'jpeg', quality: 88 })).data,
          'base64',
        ),
      );
    try {
      await pg.send('Page.navigate', { url: url + q });
      await sleep(900);
      await pg.eval(`localStorage.setItem('on-paper.home', ${JSON.stringify(JSON.stringify(plan))})`);
      await pg.send('Page.navigate', { url: url + q });
      await sleep(1100);
      const back = await pg.eval(
        `[...document.querySelectorAll('#acts button')].map(b=>b.textContent).join()`,
      );
      if (back !== 'Burn my home') {
        bad++;
        console.log(name, 'did not remember the home:', back);
      }
      await pg.eval(`document.querySelector('#acts button').click()`);
      await sleep(1300);
      await snap(name + '-home');
      await pg.eval(`paper.burn('${burn}')`);
      await sleep(4200);
      await snap(name + '-burnt');
      const st = await pg.eval('paper.state()');
      if (!want.test(st.say)) {
        bad++;
        console.log(name, 'wrong answer');
      }
      console.log(name, JSON.stringify(st.say), JSON.stringify(st.who), '| errors', err.length, err[0] ?? '');
      if (name === 'floors') {
        await pg.eval(`paper.build()`);
        await sleep(500);
        for (let k = 0; k < 4; k++)
          await pg.eval(
            `[...document.querySelectorAll('#keys button')].filter(b=>b.textContent.startsWith('New room'))[${k}]?.click()`,
          );
        const n = await pg.eval('paper.plan.rooms.length');
        if (n < 4) {
          bad++;
          console.log('rooms by keyboard', n);
        }
        await pg.eval(`paper.build()`);
        await sleep(1300);
        const a = await pg.eval('paper.at(2,1.5)'),
          b = await pg.eval('paper.at(5.5,-4)');
        await pg.eval(
          `window.__f=[];(()=>{let l=performance.now();const f=(t)=>{__f.push(t-l);l=t;if(__f.length<150)requestAnimationFrame(f)};requestAnimationFrame(f)})()`,
        );
        await pg.send('Input.dispatchMouseEvent', {
          type: 'mousePressed',
          x: a[0],
          y: a[1],
          button: 'left',
          buttons: 1,
          clickCount: 1,
        });
        for (let k = 1; k <= 60; k++) {
          await pg.send('Input.dispatchMouseEvent', {
            type: 'mouseMoved',
            x: a[0] + ((b[0] - a[0]) * k) / 60,
            y: a[1] + ((b[1] - a[1]) * k) / 60,
            button: 'left',
            buttons: 1,
          });
          await sleep(12);
        }
        await pg.send('Input.dispatchMouseEvent', {
          type: 'mouseReleased',
          x: b[0],
          y: b[1],
          button: 'left',
          clickCount: 1,
        });
        await sleep(900);
        const f = (await pg.eval('__f')).slice(2);
        console.log(
          'pulling: rooms by keyboard',
          n,
          '| frames a second',
          Math.round((f.length / f.reduce((s, x) => s + x, 0)) * 1000),
          '| longest frame',
          Math.round(Math.max(...f)),
          'ms',
        );
      }
    } catch (x) {
      bad++;
      console.log(name, 'CRASH', x.message, err[0] ?? '');
    }
    pg.close();
  }),
);
process.exit(bad ? 1 : 0);
