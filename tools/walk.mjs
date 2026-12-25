// Draws a whole home with a real mouse and a real finger, takes pictures, and checks what the page understood.
import { writeFile } from 'node:fs/promises';
import { launch, root, site, sleep } from './browser.mjs';

const url = await site();
let bad = 0;
await Promise.all(
  [
    ['wide', 1440, 810, 1.5, 9491],
    ['phone', 390, 844, 2, 9492],
  ].map(async ([how, w, h, dpr, port]) => {
    const pg = await launch(`w${port}`, port, { w, h, dpr }),
      err = [],
      finger = how === 'phone';
    pg.on((d) => {
      if (d.method === 'Runtime.exceptionThrown')
        err.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text);
    });
    try {
      if (finger) await pg.send('Emulation.setTouchEmulationEnabled', { enabled: true });
      await pg.send('Page.navigate', { url });
      await sleep(1300);
      let n = 0;
      const snap = async (name) => {
        const s = await pg.send('Page.captureScreenshot', { format: 'jpeg', quality: 88 });
        await writeFile(`${root}shots/${how}-w${n++}-${name}.jpg`, Buffer.from(s.data, 'base64'));
      };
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
      const drag = async (from, to, shot) => {
        const a = await pg.eval(`paper.at(${from})`),
          b = (await pg.eval(`paper.at(${to})`)).map((v, i) => Math.max(8, Math.min((i ? h : w) - 8, v)));
        await ptr('down', ...a);
        for (let i = 1; i <= 8; i++) {
          await ptr('move', a[0] + ((b[0] - a[0]) * i) / 8, a[1] + ((b[1] - a[1]) * i) / 8);
          await sleep(16);
        }
        if (shot) {
          await sleep(shot.wait ?? 260);
          await snap(shot.name);
        }
        await ptr('up', ...b);
        await sleep(520);
      };
      const press = async (text) => {
        const p = await pg.eval(
          `(()=>{const b=[...document.querySelectorAll('main button')].find(b=>b.textContent===${JSON.stringify(text)});if(!b)return null;const r=b.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2,document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)===b]})()`,
        );
        if (!p || !p[2]) {
          bad++;
          console.log(how, 'no button', text, p, await pg.eval('paper.state()'));
          return;
        }
        await ptr('down', p[0], p[1]);
        await ptr('up', p[0], p[1]);
        await sleep(420);
      };
      const tap = async (x, y) => {
          const a = await pg.eval(`paper.at(${x},${y})`);
          await ptr('down', ...a);
          await ptr('up', ...a);
          await sleep(420);
        },
        check = async (what, ok) => {
          if (!(await pg.eval(ok))) {
            bad++;
            console.log(how, 'NO:', what, JSON.stringify(await pg.eval('paper.state()')));
          }
        };
      await tap(6.9, 5.2);
      await sleep(2300);
      await snap('sample');
      await press('Now draw my home');
      await sleep(finger ? 2000 : 1900);
      await snap('hint');
      const t0 = Date.now(),
        R = (i) => `paper.plan.rooms[${i}]`;
      await drag([2, 1.5], [2.2, -2.2], { name: 'pull' });
      await check('second room', `${R(1)}?.kind==='living'`);
      await snap('living');
      await drag([0.6, -1.5], [-2.6, -1.6]);
      await check('kitchen', `${R(2)}?.kind==='kitchen'`);
      await drag([3.2, 1.4], [7, 1.5]);
      await press('Hall');
      await check('hall', `${R(3)}?.kind==='hall'`);
      await drag([6, 1.2], [6.6, -2.4]);
      await check('bedroom', `${R(4)}?.kind==='ours'`);
      const e = await pg.eval(`(()=>{const r=${R(3)};return [r.x,r.y,r.w,r.h]})()`);
      await drag([e[0] + e[2] - 0.5, e[1] + e[3] / 2], [e[0] + e[2] + 3, e[1] + e[3] / 2]);
      await press('A child');
      await check('child’s room', `${R(5)}?.kind==='kid'`);
      await snap('kid');
      await drag([0.6, 1.6], [-2.8, 1.7]);
      await check('bathroom', `${R(6)}?.kind==='bath'`);
      await press('Yes');
      await snap('home');
      await press('That’s my home');
      await snap('doors');
      if (/door missing/.test((await pg.eval('paper.state()')).say)) await press('No, that’s all of them');
      await snap('windows');
      await press('That’s right');
      await snap('alarms');
      const k = await pg.eval(`(()=>{const r=${R(1)};return [r.x+r.w/2,r.y+r.h/2]})()`);
      await tap(...k);
      await check('alarm', `${R(1)}.alarm`);
      await snap('alarm');
      await press('That’s all of them');
      await snap('floor');
      await press('Street level');
      const spentT = ((Date.now() - t0) / 1e3).toFixed(1);
      await sleep(700);
      await snap('mine');
      await check('my own home burns', `paper.state().mode==='burn'&&paper.home.rooms.length===7`);
      await tap(...(await pg.eval(`(()=>{const r=${R(3)};return [r.x+r.w/2,r.y+r.h/2]})()`)));
      await sleep(4300);
      await snap('burnt');
      console.log(
        how,
        'gestures: 6 rooms, 2 corrections, 1 alarm, the floor |',
        spentT,
        's for the robot |',
        JSON.stringify(await pg.eval('paper.state()')),
        '| errors',
        err.length,
        err[0] ?? '',
      );
    } catch (x) {
      bad++;
      console.log(how, 'CRASH', x.message, err[0] ?? '');
    }
    pg.close();
  }),
);
process.exit(bad ? 1 : 0);
