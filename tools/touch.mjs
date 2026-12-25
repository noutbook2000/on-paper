// Touch every room for real, with a mouse and with a finger, and compare the answer on screen with the logic.
import { writeFile } from 'node:fs/promises';
import { home } from '../public/home.js';
import { night, ENDS } from '../public/core.js';
import { launch, root, site, sleep } from './browser.mjs';

const url = await site();
let bad = 0;
await Promise.all(
  [
    ['mouse', 1440, 810, 1.5, 9481],
    ['finger', 390, 844, 2, 9482],
  ].map(async ([how, w, h, dpr, port]) => {
    const pg = await launch(`t${port}`, port, { w, h, dpr }),
      err = [];
    pg.on((d) => {
      if (d.method === 'Runtime.exceptionThrown') err.push(d.params.exceptionDetails.text);
    });
    if (how === 'finger') await pg.send('Emulation.setTouchEmulationEnabled', { enabled: true });
    await pg.send('Page.navigate', { url });
    await sleep(1200);
    const row = [];
    for (const r of home.rooms) {
      const [x, y] = await pg.eval(`paper.at(${r.x + r.w * 0.55}, ${r.y + r.h * 0.5})`);
      if (how === 'mouse')
        for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased'])
          await pg.send('Input.dispatchMouseEvent', {
            type,
            x,
            y,
            button: type === 'mouseMoved' ? 'none' : 'left',
            clickCount: 1,
          });
      else {
        await pg.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        await pg.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      }
      await sleep(2700);
      const st = await pg.eval('paper.state()'),
        all = night(home, r.id),
        worst = ENDS.find((e) => all.some((p) => p.end === e)),
        names = all.filter((p) => p.end === worst).map((p) => p.name);
      const good =
        st.fire === r.id &&
        st.say.startsWith(r.the) &&
        names.every((n) => st.say.toLowerCase().includes(n.toLowerCase()));
      if (!good) {
        bad++;
        console.log(how, r.id, JSON.stringify(st));
      }
      row.push(good ? 'right' : 'NO');
      if (r.id === 'hall' || r.id === 'mia') {
        await sleep(1900);
        const s = await pg.send('Page.captureScreenshot', { format: 'jpeg', quality: 90 });
        await writeFile(
          `${root}shots/${how === 'mouse' ? 'wide' : 'phone'}-${r.id}.jpg`,
          Buffer.from(s.data, 'base64'),
        );
      }
    }
    const fps = await pg.eval(
      `new Promise(d=>{paper.burn('hall');let n=0,t=performance.now(),m=0,l=t;const f=(x)=>{n++;m=Math.max(m,x-l);l=x;x-t<2500?requestAnimationFrame(f):d([Math.round(n/(x-t)*1000),Math.round(m)])};requestAnimationFrame(f)})`,
    );
    const wide = await pg.eval('document.documentElement.scrollWidth <= innerWidth');
    console.log(
      how,
      row.join(' '),
      '| frames a second',
      fps[0],
      'longest frame',
      fps[1],
      'ms | no sideways scroll',
      wide,
      '| errors',
      err.length,
    );
    pg.close();
  }),
);
process.exit(bad ? 1 : 0);
