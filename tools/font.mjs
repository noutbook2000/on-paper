// Is the site's own font the one on the screen and on the plan, do the names of rooms fit where they were given room, and does the site open when the font never comes?
import { launch, part, serve, sleep } from './browser.mjs';

/** What happens to the font on its way to the page. */
const FATE = {
  here: () => {},
  none: () => Promise.reject(Error('missing')),
  late: () => sleep(4500),
  never: () => new Promise(() => {}),
};
let bad = 0;
await Promise.all(
  Object.keys(FATE).map(async (how, i) => {
    const url = await serve({ before: (path) => path.endsWith('woff2') && FATE[how]() }),
      pg = await launch(`f${i}`, 9601 + i, { w: 1440, h: 810, dpr: 1 }),
      err = [];
    pg.on((d) => {
      if (d.method === 'Runtime.exceptionThrown')
        err.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text);
    });
    try {
      await pg.send('Page.enable');
      const t = Date.now();
      pg.send('Page.navigate', { url }).catch(() => {});
      let open = 0;
      while (!open && Date.now() - t < 9000) {
        await sleep(100);
        if (await pg.eval('!!window.paper').catch(() => false)) open = Date.now() - t;
      }
      if (how === 'late') await sleep(3500);
      const used = await pg.eval(
          `(()=>{const c=document.createElement('canvas').getContext('2d'),w=(f)=>{c.font='800 100px '+f;return c.measureText('Nana’s room 2').width};return {own:w('"Nunito Sans", monospace'),mono:w('monospace')}})()`,
        ),
        own = used.own !== used.mono;
      if (!open || own !== (how === 'here' || how === 'late')) {
        bad++;
        console.log(how, 'WRONG', open, JSON.stringify(used));
      }
      if (how === 'here') {
        const wide = await pg.eval(
          `Promise.all([${part('draw.js')},${part('build.js')}]).then(([d,b])=>{const c=document.createElement('canvas').getContext('2d'),out=[];const names=[...new Set([...paper.home.rooms.map(r=>r.name),...Object.values(b.KINDS).flatMap(k=>[k.name??k.title??k.label??k,(k.name??k.title??k.label??k)+' 2'])])].filter(n=>typeof n==='string');for(const n of names)for(const line of [n,...n.split(' ')]){c.font='800 100px "Nunito Sans"';const w=c.measureText(line).width/100/line.length;out.push([+w.toFixed(3),line])}return out.sort((a,b)=>b[0]-a[0]).slice(0,8)})`,
        );
        console.log('widest letters, room for a letter .64:', JSON.stringify(wide));
      }
      console.log(how, '| opened after', open, 'ms | own font', own, '| errors', err.length, err[0] ?? '');
      if (err.length) bad++;
    } catch (x) {
      bad++;
      console.log(how, 'CRASH', x.message);
    }
    pg.close();
  }),
);
process.exit(bad ? 1 : 0);
