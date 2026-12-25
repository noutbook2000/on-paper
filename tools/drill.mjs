// Runs whole drills: a meeting place, the wait in the dark, the first beep out of the file's own silence, every name, and the result.
import { writeFile } from 'node:fs/promises';
import { start } from '../public/build.js';
import { add, launch, part, root, site, sleep } from './browser.mjs';

const url = await site();
let bad = 0;
let one = add(add(start(), 'r1', [0, -5], 'ours'), 'r1', [-5, 0], 'kitchen');
one = { ...one, asked: true, base: 1, rooms: one.rooms.map((r) => ({ ...r, alarm: r.id !== 'r3' })) };
const never = { ...one, rooms: one.rooms.map((r) => ({ ...r, alarm: false })) };
const only = process.argv[2]?.split(','),
  jobs = [
    ['wide', 1440, 810, 1.5, null],
    ['phone', 390, 844, 2, null],
    ['small', 390, 844, 1, one],
    ['none', 390, 844, 1, never],
    ['flat', 390, 844, 1, one],
  ].filter((j) => !only || only.includes(j[0]));
await Promise.all(
  jobs.map(async ([how, w, h, dpr, plan], i) => {
    const pg = await launch(`d${i}`, 9531 + i, { w, h, dpr }),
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
      await sleep(900);
      if (plan) {
        await pg.eval(`localStorage.setItem('on-paper.home', ${JSON.stringify(JSON.stringify(plan))})`);
        await pg.send('Page.navigate', { url: at });
        await sleep(900);
      }
      let n = 0;
      const snap = async (name) =>
          writeFile(
            `${root}shots/${how}-d${n++}-${name}.jpg`,
            Buffer.from(
              (await pg.send('Page.captureScreenshot', { format: 'jpeg', quality: 88 })).data,
              'base64',
            ),
          ),
        st = () => pg.eval('paper.state()'),
        fail = (...t) => {
          bad++;
          console.log(how, 'WRONG', ...t);
        };
      const ptr = (kind, x, y) =>
        finger
          ? pg.send('Input.dispatchTouchEvent', {
              type: { down: 'touchStart', up: 'touchEnd' }[kind],
              touchPoints: kind === 'up' ? [] : [{ x, y }],
            })
          : pg.send('Input.dispatchMouseEvent', {
              type: { down: 'mousePressed', up: 'mouseReleased' }[kind],
              x,
              y,
              button: 'left',
              buttons: kind === 'up' ? 0 : 1,
              clickCount: 1,
            });
      const press = async (text) => {
        const look = () =>
          pg.eval(
            `(()=>{const b=[...document.querySelectorAll('main button')].find(b=>b.textContent.startsWith(${JSON.stringify(text)}));if(!b)return null;const r=b.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2,document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)===b]})()`,
          );
        // a busy computer draws late
        let p = await look();
        for (let k = 0; k < 20 && !p?.[2]; k++) {
          await sleep(150);
          p = await look();
        }
        if (!p?.[2]) return fail('no button', text, p, JSON.stringify(await st()));
        await ptr('down', p[0], p[1]);
        await ptr('up', p[0], p[1]);
        await sleep(480);
      };
      if (plan) {
        await press('Burn my home');
        await pg.eval(`paper.burn('r3')`);
        await sleep(2400);
        await press('What helps?');
        if (how === 'none') {
          for (let k = 0; k < 9 && (await pg.eval('!!paper.fix()')); k++) await press('Skip');
          await press('Make the first change');
          for (let k = 0; k < 9 && (await pg.eval('!!paper.fix()')); k++) await press('Skip');
        }
      } else {
        await pg.eval(`paper.burn('hall')`);
        await sleep(2600);
        await press('What would help them?');
        await press('Make the first change');
        for (let k = 0; k < 9 && (await pg.eval('!!paper.fix()')); k++) {
          await pg.eval(`document.querySelector('#keys button').click()`);
          await sleep(1250);
        }
      }
      if (how === 'wide') {
        const dec = await pg.eval(
          `(async()=>{const {sound}=await ${part('drill.js')}, b=await new OfflineAudioContext(1,44100,44100).decodeAudioData(sound(2,4).buffer), d=b.getChannelData(0), r=b.sampleRate, top=(a,z)=>{let m=0;for(let i=Math.round(a*r);i<z*r;i++)m=Math.max(m,Math.abs(d[i]));return +m.toFixed(3)};return {long:b.duration,quiet:top(0,1.99),beep:top(2.1,2.4),gap:top(2.55,2.95),third:top(4.1,4.4),rest:top(5.1,5.9)}})()`,
        );
        console.log(how, 'sound as the browser reads it', JSON.stringify(dec));
        if (dec.quiet > 0.01 || dec.beep < 0.9 || dec.gap > 0.01 || dec.third < 0.9 || dec.rest > 0.01)
          fail('sound');
      }
      await pg.eval(
        `(()=>{const m=navigator.mediaSession,s=m.setActionHandler.bind(m),p=m.setPositionState.bind(m);window.HANDS={};m.setActionHandler=(k,f)=>{HANDS[k]=f;s(k,f)};m.setPositionState=(x)=>{window.BAR=x;p(x)}})()`,
      );
      await press('Run a drill');
      const first = await st();
      if (how === 'none') {
        if (!/Not yet/.test(first.say)) fail(JSON.stringify(first));
        await snap('not-yet');
        console.log(how, '|', first.say, first.who);
        await press('What helps?');
        pg.close();
        return;
      }
      const fires = [];
      for (const round of [0, 1]) {
        if (!round) {
          await press('Street lamp');
          await sleep(900);
          await snap('meet');
        }
        await press('We meet there');
        if (!round) {
          await press('Try the sound');
          await snap('when');
        }
        await press('In 10 minutes');
        await sleep(1500);
        const w0 = await st(),
          playing = await pg.eval('!paper.drill.audio.paused && paper.drill.audio.currentTime > .5');
        if (!playing || !/10 minutes/.test(w0.say)) fail('does not wait', playing, w0.say);
        if (!round) await snap('wait');
        const lock = await pg.eval(
          `(async()=>{const m=navigator.mediaSession.metadata; HANDS.pause(); await new Promise(r=>setTimeout(r,300)); return {title:m.title, artist:m.artist, art:m.artwork[0].src.length, bar:BAR, plays:!paper.drill.audio.paused, sound:!paper.drill.audio.muted}})()`,
        );
        if (!round) console.log(how, 'player waits', JSON.stringify(lock));
        if (
          !/rings at/.test(lock.title) ||
          lock.art < 5000 ||
          lock.bar?.duration !== 600 ||
          !lock.plays ||
          !lock.sound
        )
          fail('player', JSON.stringify(lock));
        if (how === 'phone') {
          const cut = await pg.eval(
            `(async()=>{const a=paper.drill.audio, z=(ms)=>new Promise(r=>setTimeout(r,ms)); a.pause(); await z(1500); const back=!a.paused, off=Math.abs(a.currentTime-(Date.now()-paper.drill.t0)/1e3); return {back, off:+off.toFixed(2)}})()`,
          );
          console.log(how, 'sound interrupted', JSON.stringify(cut));
          if (!cut.back || cut.off > 0.3) fail('did not go on');
        }
        if (how === 'small' && round) {
          const nap = await pg.eval(
            `(async()=>{const a=paper.drill.audio; a.currentTime=599; await new Promise(r=>setTimeout(r,250)); const t=performance.now(); while(performance.now()-t<5000); await new Promise(r=>setTimeout(r,700)); return {phase:paper.drill.phase, clock:(Date.now()-paper.drill.bell)/1e3, sound:a.currentTime-600}})()`,
          );
          console.log(how, 'the page was asleep', JSON.stringify(nap));
          if (nap.phase !== 'ring' || Math.abs(nap.clock - nap.sound) > 0.35) fail('overslept');
        }
        const wait =
          how === 'small' && round
            ? [0, 600, 'ring']
            : await pg.eval(
                `(async()=>{const a=paper.drill.audio; a.currentTime=598.6; const t=performance.now(); while(paper.drill.phase==='wait'&&performance.now()-t<4000) await new Promise(r=>setTimeout(r,10)); return [performance.now()-t, a.currentTime, paper.drill.phase]})()`,
              );
        if (wait[2] !== 'ring' || Math.abs(wait[1] - 600) > 0.6) fail('ring', JSON.stringify(wait));
        fires.push(await pg.eval('paper.drill.id'));
        await sleep(1500);
        const loud = await pg.eval(
          `(()=>{const m=navigator.mediaSession.metadata; HANDS.pause(); const quiet=paper.drill.audio.muted; HANDS.play(); return {title:m.title, artist:m.artist, bar:BAR, quiet, back:!paper.drill.audio.muted}})()`,
        );
        if (!round) console.log(how, 'player rings', JSON.stringify(loud));
        if (!/is burning/.test(loud.title) || loud.bar.duration !== 120 || !loud.quiet || !loud.back)
          fail('player', JSON.stringify(loud));
        if (!round) await snap('ring');
        const jump = async (s) => {
            await pg.eval(`paper.drill.bell -= ${s * 1000}`);
            await sleep(650);
          },
          names = await pg.eval('paper.home.people.map(p=>p.name[0].toUpperCase()+p.name.slice(1))');
        console.log(
          how,
          'burns',
          fires.at(-1),
          '| rings after',
          Math.round(wait[0]),
          'ms |',
          (await st()).who,
        );
        await jump(round ? 6 : 24);
        for (const [k, x] of names.entries()) {
          await press(x);
          if (k < names.length - 1) await jump(round ? 5 : how === 'small' ? 100 : 11);
          if (k === 1 && names.length > 2) await snap('burning' + round);
        }
        let s = await st();
        if (!/woken/.test(s.say)) fail('did not ask', JSON.stringify(s));
        await press('Someone is missing');
        if ((await pg.eval('paper.drill.phase')) !== 'ring') fail('did not come back');
        await press(names.at(-1));
        if (!round) {
          await press(names.at(-1));
          await snap('woken');
          await press('That’s all');
        } else await press('Nobody');
        await sleep(600);
        await snap('over' + round);
        s = await st();
        console.log(how, 'RESULT', s.say, '|', s.who);
        if (
          !/Everyone out in/.test(s.say) ||
          (await pg.eval('!paper.drill.audio.over || navigator.mediaSession.metadata !== null'))
        )
          fail('result', JSON.stringify(s));
        if (round && !/last time/.test(s.who)) fail('did not compare');
        if (!round) await press('Next drill');
      }
      if (how !== 'small' && how !== 'flat' && fires[0] === fires[1])
        fail('the same room burns twice', fires);
      await press('Done');
      const back = await st();
      console.log(
        how,
        'after:',
        back.mode,
        back.say.slice(0, 40),
        '| earlier',
        await pg.eval(`JSON.parse(localStorage.getItem('on-paper.drills')).length`),
        '| errors',
        err.length,
        err[0] ?? '',
      );
      if (err.length) bad++;
    } catch (x) {
      bad++;
      console.log(how, 'CRASH', x.message, err[0] ?? '');
    }
    pg.close();
  }),
);
process.exit(bad ? 1 : 0);
