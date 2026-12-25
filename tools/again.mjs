// The plan has to be on the screen whatever happened before: a new release since the last visit, files that are gone,
// a graphics card taken away, a window without a size. Each case looks at the picture itself, not at the code.
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, root, serve, sleep } from './browser.mjs';
import { pack } from './pack.mjs';

const box = await mkdtemp(join(tmpdir(), 'on-paper-again-')),
  LIKE_THE_REAL_ONE = 'public, max-age=3, s-maxage=31536000, stale-while-revalidate=31536000';
// the next release: an element of the page has another name, so old code and a new page do not fit each other
await cp(root + 'public', join(box, 'next'), { recursive: true });
for (const [file, from, to] of [
  ['index.html', '<title>On Paper</title>', '<title>Next</title>'],
  ['index.html', 'id="say"', 'id="told2"'],
  ['app.js', "$('say')", "$('told2')"],
]) {
  const path = join(box, 'next', file),
    text = await readFile(path, 'utf8');
  if (!text.includes(from)) throw Error('nothing to change in ' + file);
  await writeFile(path, text.replaceAll(from, to));
}
await pack(root + 'public', join(box, 'a'));
await pack(join(box, 'next'), join(box, 'b'));

const wrong = [];
async function visit(name, port, run) {
  const page = await launch('again-' + port, port, { w: 1200, h: 700 });
  /** How much of the right side of the screen is paper. */
  const paper = async () => {
    // there is nothing to photograph while the page is being fetched anew: look again a moment later
    const { data } = await page.send('Page.captureScreenshot', { format: 'png' }).catch(() => ({}));
    if (!data) return 0;
    return page.eval(`(async()=>{const i=new Image();i.src='data:image/png;base64,${data}';await i.decode();
      const c=document.createElement('canvas');c.width=120;c.height=70;const x=c.getContext('2d');x.drawImage(i,0,0,120,70);
      const d=x.getImageData(50,0,70,70).data;let n=0;for(let k=0;k<d.length;k+=4)n+=d[k]>170&&d[k+2]>200;return n/4900})()`);
  };
  const see = async (when, title) => {
    let part = 0,
      now = '',
      words = '';
    for (let i = 0; i < 24; i++) {
      await sleep(250);
      [part, now, words] = [
        await paper(),
        await page.eval('document.title'),
        await page.eval(`document.querySelector('h1').innerText`),
      ];
      if (part > 0.15 && words && (!title || now === title)) break;
    }
    const good = part > 0.15 && !!words && (!title || now === title);
    console.log(
      `${good ? 'ok   ' : 'WRONG'} ${name}: ${when}, paper ${(part * 100).toFixed(0)}%, "${now}", ${words ? 'words' : 'NO WORDS'}`,
    );
    if (!good) wrong.push(name + ': ' + when);
  };
  try {
    await run(page, see);
  } catch (error) {
    console.log('WRONG', name, error.message);
    wrong.push(name);
  }
  page.close();
}
/** A site that can be replaced by the next release while somebody looks at it. */
async function release() {
  const state = { dir: join(box, 'a') };
  state.url = await serve({ dir: (path) => state.at?.(path) ?? state.dir, cache: LIKE_THE_REAL_ONE });
  return state;
}
const go = (page, url) => page.send('Page.navigate', { url });

await Promise.all([
  visit('comes back after a release', 9891, async (page, see) => {
    const site = await release();
    await go(page, site.url);
    await see('the first visit', 'On Paper');
    site.dir = join(box, 'b');
    await sleep(3300);
    await page.send('Page.reload');
    await see('refreshed after the release', 'Next');
    site.dir = join(box, 'a');
    await sleep(3300);
    await go(page, 'about:blank');
    await go(page, site.url);
    await see('opened again after one more release');
    await sleep(3300);
    await page.send('Page.reload');
    await see('refreshed once more', 'On Paper');
  }),
  visit('a remembered page without its files', 9892, async (page, see) => {
    const site = await release();
    let first = true;
    site.dir = join(box, 'b');
    site.at = (path) => (path === '/' && first ? ((first = false), join(box, 'a')) : null);
    await go(page, site.url);
    await see('the page is old, its folder is gone', 'Next');
  }),
  visit('a page from before the folders', 9893, async (page, see) => {
    const site = await release();
    let first = true;
    site.at = (path) => (path === '/' && first ? ((first = false), root + 'public') : null);
    await go(page, site.url);
    await see('it asks for app.js at the top', 'On Paper');
  }),
  visit('a lost graphics card', 9894, async (page, see) => {
    const site = await release();
    await go(page, site.url);
    await see('before', 'On Paper');
    await page.eval(
      `window.card=document.getElementById('sheet').getContext('webgl2').getExtension('WEBGL_lose_context');card.loseContext()`,
    );
    await see('taken away for good');
    const [x, y] = await page.eval(
      `(()=>{const r=paper.home.rooms.find((r)=>r.kind==='kitchen')??paper.home.rooms[0];return paper.at(r.x+r.w/2,r.y+r.h/2)})()`,
    );
    for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased'])
      await page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
    await sleep(1500);
    const said = await page.eval(`document.getElementById('say').textContent`);
    console.log('      touched a room of the flat plan:', said);
    if (!/fire|burn/i.test(said) || /Burn your/.test(said))
      wrong.push('a room of the flat plan does not burn');
    await page.eval('card.restoreContext()');
    await sleep(600);
    if (await page.eval(`paper.flat||document.getElementById('sheet').style.opacity==='0'`))
      wrong.push('the burning sheet did not come back');
    await see('given back');
  }),
]);
await Promise.all([
  visit('a crash of the graphics', 9895, async (page, see) => {
    const site = await release();
    await go(page, site.url);
    await see('before', 'On Paper');
    const { webSocketDebuggerUrl } = await (await fetch('http://127.0.0.1:9895/json/version')).json(),
      whole = new WebSocket(webSocketDebuggerUrl);
    await new Promise((done) => whole.addEventListener('open', done, { once: true }));
    whole.send(JSON.stringify({ id: 1, method: 'Browser.crashGpuProcess' }));
    await sleep(2500);
    await see('after');
    whole.close();
  }),
  visit('a window without a size', 9896, async (page, see) => {
    const site = await release();
    await page.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `for(const k of ['innerWidth','innerHeight'])Object.defineProperty(window,k,{get:()=>window.sized?(k==='innerWidth'?1200:700):0})`,
    });
    await go(page, site.url);
    await sleep(1500);
    await page.eval('window.sized=true');
    await see('it got one later, and nobody said so', 'On Paper');
  }),
]);
await rm(box, { recursive: true, force: true });
console.log(wrong.length ? 'WRONG ' + wrong.join('; ') : 'the plan is always there');
process.exit(wrong.length ? 1 : 0);
