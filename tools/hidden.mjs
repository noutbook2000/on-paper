// The drill has to ring on time while its tab is hidden: right away, and at the end of a ten minute wait.
import { launch, site, sleep } from './browser.mjs';

const url = await site();
let bad = 0;
await Promise.all(
  [
    ['Now', 4, 0],
    ['In 10 minutes', 600, 588],
  ].map(async ([label, delay, seek], i) => {
    const pg = await launch(`h${i}`, 9551 + i, { w: 390, h: 844, dpr: 1 });
    try {
      await pg.send('Page.navigate', { url });
      await sleep(1200);
      const press = async (t) => {
        const p = await pg.eval(
          `(()=>{const b=[...document.querySelectorAll('main button')].find(b=>b.textContent===${JSON.stringify(t)});if(!b)return null;const r=b.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()`,
        );
        if (!p) throw Error('no button ' + t);
        for (const type of ['mousePressed', 'mouseReleased'])
          await pg.send('Input.dispatchMouseEvent', {
            type,
            x: p[0],
            y: p[1],
            button: 'left',
            clickCount: 1,
          });
        await sleep(500);
      };
      await pg.eval(`paper.burn('hall')`);
      await sleep(2600);
      await press('What would help them?');
      await press('Make the first change');
      await press('Skip this');
      for (let k = 0; k < 12 && (await pg.eval('!!paper.fix()')); k++) {
        await pg.eval(`document.querySelector('#acts button').click()`);
        await sleep(350);
      }
      await press('Run a drill');
      await press('Big tree');
      await press('We meet there');
      await press(label);
      if (seek) {
        await pg.eval(`paper.drill.audio.currentTime=${seek}`);
        await sleep(300);
      }
      const { targetId } = await pg.send('Target.createTarget', { url: 'about:blank' });
      await pg.send('Target.activateTarget', { targetId });
      await sleep(400);
      const vis = await pg.eval('document.visibilityState');
      await sleep((seek ? delay - seek : delay) * 1000 + 3000);
      const now = await pg.eval(
        `({phase:paper.drill.phase, clock:+((Date.now()-paper.drill.bell)/1e3).toFixed(2), sound:+(paper.drill.audio.currentTime-${delay}).toFixed(2), playing:!paper.drill.audio.paused, say:paper.state().say})`,
      );
      const right =
        vis === 'hidden' && now?.phase === 'ring' && now.playing && Math.abs(now.clock - now.sound) < 1;
      if (!right) bad++;
      console.log(label, right ? 'right' : 'WRONG', '| tab', vis, '|', JSON.stringify(now));
    } catch (x) {
      bad++;
      console.log(label, 'CRASH', x.message);
    }
    pg.close();
  }),
);
process.exit(bad ? 1 : 0);
