// Makes the fridge sheet for four homes, prints each on A4 and on US Letter, and counts the pages.
import { writeFile } from 'node:fs/promises';
import { start } from '../public/build.js';
import { add, house, launch, root, site, sleep } from './browser.mjs';

const url = await site();
let bad = 0;
let home = house();
home = { ...home, asked: true };
let tall = add(add(add(start(), 'r1', [0, -5], 'hall'), 'r2', [0, -5], 'ours'), 'r2', [4, 0], 'kid');
tall = { ...tall, asked: true };
await Promise.all(
  [
    ['wide', 1440, 810, null, true],
    ['phone', 390, 844, null, false],
    ['house', 1440, 810, home, true],
    ['tall', 390, 844, tall, true],
  ].map(async ([how, w, h, plan, all], i) => {
    const pg = await launch(`p${i}`, 9581 + i, { w, h, dpr: w < 500 ? 2 : 1 }),
      err = [],
      finger = w < 500;
    pg.on((d) => {
      if (d.method === 'Runtime.exceptionThrown')
        err.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text);
    });
    try {
      if (finger) await pg.send('Emulation.setTouchEmulationEnabled', { enabled: true });
      await pg.send('Page.navigate', { url });
      await sleep(900);
      if (plan)
        await pg.eval(`localStorage.setItem('on-paper.home', ${JSON.stringify(JSON.stringify(plan))})`);
      if (how !== 'phone')
        await pg.eval(
          `localStorage.setItem('on-paper.meet','${how === 'house' ? 'box' : 'tree'}');localStorage.setItem('on-paper.drills',JSON.stringify([{at:Date.now()-86400e3*150,total:94,woken:1},{at:Date.now(),total:58,woken:0}]))`,
        );
      await pg.send('Page.navigate', { url });
      await sleep(900);
      const press = async (t) => {
        const p = await pg.eval(
          `(()=>{const b=[...document.querySelectorAll('main button')].find(b=>b.textContent===${JSON.stringify(t)});if(!b)return null;const r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;return [x,y,document.elementFromPoint(x,y)===b]})()`,
        );
        if (!p?.[2]) throw Error('no button ' + t + ' ' + JSON.stringify(await pg.eval('paper.state()')));
        if (finger) {
          await pg.send('Input.dispatchTouchEvent', {
            type: 'touchStart',
            touchPoints: [{ x: p[0], y: p[1] }],
          });
          await pg.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        } else
          for (const type of ['mousePressed', 'mouseReleased'])
            await pg.send('Input.dispatchMouseEvent', {
              type,
              x: p[0],
              y: p[1],
              button: 'left',
              clickCount: 1,
            });
        await sleep(450);
      };
      if (plan) await press('Burn my home');
      await pg.eval(`paper.burn(paper.home.rooms.find(r=>r.kind==='hall'||r.id==='hall').id)`);
      await sleep(2500);
      await press(plan ? 'What helps?' : 'What would help them?');
      await press('Make the first change');
      for (let k = 0; k < (all ? 14 : 1) && (await pg.eval('!!paper.fix()')); k++) {
        await pg.eval(`document.querySelector('#keys button').click()`);
        await sleep(1200);
      }
      if (!all) await press('That’s enough');
      await press('Put it on the fridge');
      await sleep(1300);
      const f = await pg.eval(
        `(()=>{const p=paper.page,r=document.getElementById('page').getBoundingClientRect(),t=document.getElementById('told').getBoundingClientRect(),h=document.getElementById('hand').getBoundingClientRect();return {size:p.size,end:Math.round(p.end),foot:p.foot,plan:p.plan.map(Math.round),shown:p.shown,box:[r.left,r.top,r.right,r.bottom].map(Math.round),told:Math.round(t.bottom),hand:Math.round(h.top),say:p.say}})()`,
      );
      if (!f?.shown || f.end > f.foot || f.size < 36 || f.plan[1] < 600) {
        bad++;
        console.log(how, 'WRONG sheet', JSON.stringify(f));
      }
      if (f.box[0] < 0 || f.box[2] > w || (finger && (f.box[1] < f.told || f.box[3] > f.hand))) {
        bad++;
        console.log(how, 'WRONG place', JSON.stringify(f));
      }
      await writeFile(
        `${root}shots/${how}-p.jpg`,
        Buffer.from(
          (await pg.send('Page.captureScreenshot', { format: 'jpeg', quality: 88 })).data,
          'base64',
        ),
      );
      await writeFile(
        `${root}shots/${how}-page.png`,
        Buffer.from((await pg.eval(`paper.page.cv.toDataURL('image/png')`)).split(',')[1], 'base64'),
      );
      const pages = [];
      for (const [paper, pw, ph] of [
        ['A4', 8.27, 11.69],
        ['Letter', 8.5, 11],
      ]) {
        const pdf = Buffer.from(
          (
            await pg.send('Page.printToPDF', {
              paperWidth: pw,
              paperHeight: ph,
              preferCSSPageSize: false,
              printBackground: true,
            })
          ).data,
          'base64',
        );
        if (how === 'wide') await writeFile(`${root}shots/print-${paper}.pdf`, pdf);
        const n = (pdf.toString('latin1').match(/\/Type\s*\/Page\b(?!s)/g) ?? []).length;
        pages.push(`${paper} ${n}`);
        if (n !== 1) {
          bad++;
          console.log(how, 'WRONG', n, 'pages on', paper);
        }
      }
      console.log(
        how,
        '| pages:',
        pages.join(', '),
        '| font',
        f.size,
        'plan',
        f.plan.join('×'),
        '| errors',
        err.length,
        err[0] ?? '',
      );
      if (how === 'wide') console.log(f.say);
      await press('Back');
      if (!/way out|scorched/.test((await pg.eval('paper.state()')).say)) {
        bad++;
        console.log(how, 'WRONG back', JSON.stringify(await pg.eval('paper.state()')));
      }
      if (err.length) bad++;
    } catch (x) {
      bad++;
      console.log(how, 'CRASH', x.message, err[0] ?? '');
    }
    pg.close();
  }),
);
process.exit(bad ? 1 : 0);
