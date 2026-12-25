// Mends whole homes by hand: carries every suggested thing onto the plan with a mouse or a finger, then burns the home again.
import { writeFile } from 'node:fs/promises';
import { house, launch, root, site, sleep } from './browser.mjs';

const url = await site();
let bad = 0;
let home = house();
home = { ...home, asked: true };
const only = process.argv[2]?.split(','),
  jobs = [
    ['wide', 1440, 810, 1.5, null],
    ['phone', 390, 844, 2, null],
    ['house', 1440, 810, 1, home],
    ['flat', 390, 844, 1, home],
  ].filter((j) => !only || only.includes(j[0]));
await Promise.all(
  jobs.map(async ([how, w, h, dpr, plan], i) => {
    const pg = await launch(`m${i}`, 9511 + i, { w, h, dpr }),
      err = [],
      finger = w < 500,
      at = url + (how === 'flat' ? '?flat' : '');
    pg.on((d) => {
      if (d.method === 'Runtime.exceptionThrown')
        err.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text);
    });
    try {
      if (finger) await pg.send('Emulation.setTouchEmulationEnabled', { enabled: true });
      await pg.send('Page.navigate', { url: at });
      await sleep(800);
      if (plan) {
        await pg.eval(`localStorage.setItem('on-paper.home', ${JSON.stringify(JSON.stringify(plan))})`);
        await pg.send('Page.navigate', { url: at });
        await sleep(800);
      }
      let n = 0;
      const snap = async (name) =>
        writeFile(
          `${root}shots/${how}-m${n++}-${name}.jpg`,
          Buffer.from(
            (await pg.send('Page.captureScreenshot', { format: 'jpeg', quality: 88 })).data,
            'base64',
          ),
        );
      const ptr = (kind, x, y) =>
        finger
          ? pg.send('Input.dispatchTouchEvent', {
              type: { down: 'touchStart', move: 'touchMove', up: 'touchEnd' }[kind],
              touchPoints: kind === 'up' ? [] : [{ x, y }],
            })
          : pg.send('Input.dispatchMouseEvent', {
              type: { down: 'mousePressed', move: 'mouseMoved', up: 'mouseReleased' }[kind],
              x,
              y,
              button: 'left',
              buttons: kind === 'up' ? 0 : 1,
              clickCount: 1,
            });
      const press = async (text) => {
        const p = await pg.eval(
          `(()=>{const b=[...document.querySelectorAll('main button')].find(b=>b.textContent===${JSON.stringify(text)});if(!b)return null;const r=b.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2,document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)===b]})()`,
        );
        if (!p?.[2]) {
          bad++;
          console.log(how, 'no button', text, p, JSON.stringify(await pg.eval('paper.state()')));
          return;
        }
        await ptr('down', p[0], p[1]);
        await ptr('up', p[0], p[1]);
        await sleep(450);
      };
      if (plan) await press('Burn my home');
      await pg.eval(`paper.burn(paper.home.rooms.find(r=>r.id==='hall'||r.id==='r5').id)`);
      await sleep(2600);
      await press(plan ? 'What helps?' : 'What would help them?');
      await sleep(1500);
      await snap('scorched');
      const open = await pg.eval('paper.state()');
      console.log(how, '|', open.say, '|', open.who);
      await press('Make the first change');
      let steps = 0;
      for (; steps < 14; steps++) {
        const f = await pg.eval('paper.fix()');
        if (!f) break;
        const st = await pg.eval('paper.state()');
        console.log(how, ' ', st.left, '|', st.say, '|', st.who);
        if (steps === 0) {
          await sleep(1700);
          await snap('ask');
        }
        const hit = await pg.eval(
            `document.elementFromPoint(${f.from[0]},${f.from[1]})?.closest('#thing')?.id`,
          ),
          inside = f.to.every((v, k) => v > 0 && v < [w, h][k]);
        if (hit !== 'thing' || !inside) {
          bad++;
          console.log(how, 'cannot be picked up or carried there', JSON.stringify(f), hit);
        }
        await ptr('down', ...f.from);
        for (let k = 1; k <= 7; k++) {
          await ptr(
            'move',
            f.from[0] + ((f.to[0] - f.from[0]) * k) / 7,
            f.from[1] + ((f.to[1] - f.from[1]) * k) / 7,
          );
          await sleep(14);
        }
        if (steps === 1) await snap('carry');
        if (f.kind === 'teach') {
          await sleep(80);
          await snap('teach');
        }
        await ptr('up', ...f.to);
        await sleep(1150);
      }
      await sleep(700);
      await snap('done');
      const end = await pg.eval('paper.state()');
      console.log(how, 'DONE in', steps, '|', end.left, '|', end.say, '|', end.who);
      if (/scorched/.test(end.say)) bad++;
      await press('Try to burn it');
      await pg.eval(`paper.burn(paper.home.rooms.find(r=>r.id==='hall'||r.id==='r5').id)`);
      await sleep(4000);
      await snap('again');
      console.log(
        how,
        'burns again |',
        JSON.stringify((({ say, who }) => [say, who])(await pg.eval('paper.state()'))),
        '| errors',
        err.length,
        err[0] ?? '',
      );
      await press('As it is today');
      const back = await pg.eval(`paper.home.people.filter(p=>p.help).length`);
      if (back !== 2) {
        bad++;
        console.log(how, 'the home of today did not come back', back);
      }
    } catch (x) {
      bad++;
      console.log(how, 'CRASH', x.message, err[0] ?? '');
    }
    pg.close();
  }),
);
process.exit(bad ? 1 : 0);
