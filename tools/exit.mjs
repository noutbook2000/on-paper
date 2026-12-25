// Walks into every screen and gets out of it: by Exit, by the browser's own back, and checks that nothing is lost.
import { writeFile } from 'node:fs/promises';
import { launch, part, root, site, sleep } from './browser.mjs';

const url = await site();
let bad = 0;
await Promise.all(
  [
    ['wide', 1440, 810, 0],
    ['phone', 390, 844, 0],
    ['wide', 1440, 810, 1],
    ['phone', 390, 844, 1],
    ['wide', 1440, 810, 2],
    ['phone', 390, 844, 2],
    ['wide', 1440, 810, 3],
    ['phone', 390, 844, 3],
  ].map(async ([how, w, h, half], i) => {
    const pg = await launch(`x${i}`, 9571 + i, { w, h, dpr: 1 }),
      err = [],
      finger = w < 500;
    pg.on((d) => {
      if (d.method === 'Runtime.exceptionThrown')
        err.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text);
    });
    const fail = (...t) => {
      bad++;
      console.log(how, 'WRONG', ...t);
    };
    try {
      if (finger) await pg.send('Emulation.setTouchEmulationEnabled', { enabled: true });
      await pg.send('Page.navigate', { url });
      await sleep(1000);
      const st = () => pg.eval('paper.state()'),
        wait = (ms) => sleep(ms);
      const tap = async (x, y) => {
        if (finger) {
          await pg.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
          await pg.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        } else
          for (const type of ['mousePressed', 'mouseReleased'])
            await pg.send('Input.dispatchMouseEvent', {
              type,
              x,
              y,
              button: 'left',
              buttons: type === 'mousePressed' ? 1 : 0,
              clickCount: 1,
            });
      };
      const spot = (q) =>
          pg.eval(
            `(()=>{const b=${q};if(!b||b.hidden)return null;const r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;return [x,y,document.elementFromPoint(x,y)===b]})()`,
          ),
        press = async (t) => {
          const p = await spot(
            `[...document.querySelectorAll('main button')].find(b=>b.textContent===${JSON.stringify(t)})`,
          );
          if (!p?.[2]) throw Error('no button ' + t + ' ' + JSON.stringify(await st()));
          await tap(p[0], p[1]);
          await wait(420);
        },
        key = async () => {
          await pg.eval(`document.querySelector('#keys button').click()`);
          await wait(1250);
        };
      const HALL = async () => {
          await tap(...(await pg.eval('paper.at(4,5.2)')));
          await wait(1500);
        },
        MENDING = async () => {
          await HALL();
          await wait(700);
          await press('What would help them?');
        },
        FIRST = async () => {
          await MENDING();
          await press('Make the first change');
        },
        LIST = async () => {
          await FIRST();
          await key();
          await press('That’s enough');
        },
        MEET = async () => {
          await LIST();
          await press('Run a drill');
        },
        WHEN = async () => {
          await MEET();
          if (!(await pg.eval(`localStorage.getItem('on-paper.meet')`))) await press('Mailbox');
          await press('We meet there');
        },
        RING = async () => {
          await WHEN();
          await press('Now');
          await pg.eval('paper.drill.audio.currentTime=3.9');
          await wait(900);
        },
        WOKEN = async () => {
          await RING();
          for (const n of ['You', 'Sam', 'Mia', 'Nana']) await press(n);
        },
        DRAW = async () => {
          await pg.eval('paper.build()');
          await wait(500);
        },
        PULLED = async () => {
          await DRAW();
          await pg.eval(
            `[...document.querySelectorAll('#keys button')].find(b=>/New room, top/.test(b.textContent)).click()`,
          );
          await wait(700);
          await press('My partner and me');
        };
      const kindName = await pg.eval(`${part('build.js')}.then(m=>m.KINDS.ours.who)`);
      const ROOM = async () => {
          await DRAW();
          await pg.eval(
            `[...document.querySelectorAll('#keys button')].find(b=>/New room, top/.test(b.textContent)).click()`,
          );
          await wait(700);
          await press(kindName);
        },
        DOORS = async () => {
          await ROOM();
          await press('That’s my home');
        },
        WAYS = async () => {
          await DOORS();
          await press('That’s right');
        },
        STAIRS = async () => {
          await ROOM();
          await press('Another floor');
        },
        WORK = async () => {
          await press('Draw where I work');
          await press('An office');
        },
        WINDOWS = async () => {
          await WAYS();
          await press('No, only the front door');
        },
        ALARMS = async () => {
          await WINDOWS();
          await press('That’s right');
        },
        FLOOR = async () => {
          await ALARMS();
          await press('There are none');
        },
        OWN = async () => {
          await FLOOR();
          await press('Street level');
        };
      const start = async (name, by) => {
        const s = await st();
        if (
          s.mode !== 'burn' ||
          !/^Burn your home down/.test(s.say) ||
          (await pg.eval('paper.home.rooms.length')) !== 7 ||
          (await spot(`document.getElementById('exit')`))
        )
          fail(name, by, 'is not at the start', JSON.stringify(s));
      };
      let n = 0,
        back = 0;
      for (const [name, go] of Object.entries({
        fire: HALL,
        'what helps': MENDING,
        'first advice': FIRST,
        'list of changes': LIST,
        sheet: async () => {
          await LIST();
          await press('Put it on the fridge');
          await wait(1100);
        },
        'meeting place': MEET,
        'when to ring': WHEN,
        'who was woken': WOKEN,
        'drawing a home': DRAW,
        room: ROOM,
        doors: DOORS,
        'other ways out': WAYS,
        'another floor': STAIRS,
        'where I work': WORK,
        windows: WINDOWS,
        alarms: ALARMS,
        floor: FLOOR,
        'my home': OWN,
      }).filter((_, k) => k % 3 === half))
        for (const by of ['Exit', 'back']) {
          await pg.eval(
            `['on-paper.changed','on-paper.home','on-paper.work'].forEach(k=>localStorage.removeItem(k))`,
          );
          await go();
          const p = await spot(`document.getElementById('exit')`);
          if (!p?.[2]) fail(name, 'Exit cannot be pressed', p);
          const over = await pg.eval(
            `(()=>{const e=document.getElementById('exit').getBoundingClientRect(), r=document.createRange(); return [...document.querySelectorAll('#say,#who')].some(x=>{r.selectNodeContents(x); return [...r.getClientRects()].some(q=>q.right>e.left+8&&q.left<e.right&&q.bottom>e.top+6&&q.top<e.bottom-8)})})()`,
          );
          if (over) fail(name, 'Exit lies on the text');
          if (
            ['list of changes', 'drawing a home', 'first advice', 'my home'].includes(name) &&
            by === 'Exit'
          )
            await writeFile(
              `${root}shots/${how}-x${half}${n}.jpg`,
              Buffer.from(
                (await pg.send('Page.captureScreenshot', { format: 'jpeg', quality: 85 })).data,
                'base64',
              ),
            );
          if (by === 'Exit') await tap(p[0], p[1]);
          else {
            back++;
            await pg.eval('history.back()');
          }
          await wait(420);
          await start(name, by);
          n++;
        }
      if (half < 3) {
        console.log(
          how,
          'part',
          half,
          ': exits',
          n,
          'of them by “back”',
          back,
          '| errors',
          err.length,
          err[0] ?? '',
        );
        if (err.length) bad++;
        pg.close();
        return;
      }
      // a ringing alarm is not left by accident, only called off
      await RING();
      if (await spot(`document.getElementById('exit')`)) fail('Exit is visible while the alarm rings');
      await pg.eval('history.back()');
      await wait(300);
      if ((await pg.eval('paper.drill?.phase')) !== 'ring') fail('“back” broke off the alarm');
      await press('Call it off');
      const c = await st();
      if (!/scorched|way out/.test(c.say)) fail('after calling it off', c.say);
      // the list of changes outlives Exit and a reload; a half-drawn home is offered back
      await tap(...(await spot(`document.getElementById('exit')`)));
      await wait(400);
      await pg.send('Page.navigate', { url });
      await wait(1000);
      await press('What we changed');
      const k = await st();
      if (!/Hang a smoke alarm/.test(k.who)) fail('the list was not kept', JSON.stringify(k));
      await tap(...(await spot(`document.getElementById('exit')`)));
      await wait(400);
      await DRAW();
      await pg.eval(
        `[...document.querySelectorAll('#keys button')].find(b=>/New room, top/.test(b.textContent)).click()`,
      );
      await wait(600);
      await tap(...(await spot(`document.getElementById('exit')`)));
      await wait(420);
      await press('Finish drawing my home');
      const d = await st();
      if (d.mode !== 'build' || (await pg.eval('paper.plan.rooms.length')) !== 2)
        fail('the drawing did not come back', JSON.stringify(d));
      console.log(how, 'the alarm, the list and the half-drawn home', '| errors', err.length, err[0] ?? '');
      if (err.length) bad++;
    } catch (x) {
      bad++;
      console.log(how, 'CRASH', x.message, err[0] ?? '');
    }
    pg.close();
  }),
);
process.exit(bad ? 1 : 0);
