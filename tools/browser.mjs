// What every check needs: the site on a local address, a real Chrome without a window, and a few homes to try.
// Set SITE to check a deployed address instead, and CHROME when the browser is not in the usual place.
import { createHash } from 'node:crypto';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { start, pull, commit } from '../public/build.js';

export const root = fileURLToPath(new URL('..', import.meta.url));
export const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
mkdirSync(root + 'shots', { recursive: true });

const TYPES = {
  html: 'text/html',
  js: 'text/javascript',
  css: 'text/css',
  svg: 'image/svg+xml',
  woff2: 'font/woff2',
  wasm: 'application/wasm',
};

/**
 * Serves `public` on a free port. `before` may delay a file, or throw to make it missing.
 * `dir` names another folder for a path, and `cache` lets the browser remember files the way a real site does.
 */
export async function serve({ port = 0, before, dir, cache = 'no-store' } = {}) {
  const server = http
    .createServer(async (request, reply) => {
      try {
        const path = normalize(decodeURIComponent(request.url.split('?')[0]));
        if (path.includes('..')) throw Error('outside the site');
        await before?.(path);
        const body = await readFile((dir?.(path) ?? root + 'public') + (path === '/' ? '/index.html' : path));
        const type = TYPES[path.split('.').pop()] ?? 'text/html';
        const tag = `"${createHash('sha256').update(body).digest('hex').slice(0, 20)}"`,
          same = request.headers['if-none-match'] === tag;
        reply
          .writeHead(same ? 304 : 200, { 'content-type': type, 'cache-control': cache, etag: tag })
          .end(same ? undefined : body);
      } catch {
        reply.writeHead(404).end();
      }
    })
    .listen(port, '127.0.0.1');
  await new Promise((done) => server.once('listening', done));
  if (!port) server.unref(); // a check ends on its own; somebody at work on the site stops it by hand
  return `http://127.0.0.1:${server.address().port}/`;
}
/** The address under test. */
export const site = async () => process.env.SITE ?? serve();

const CHROME =
  process.env.CHROME ??
  [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  ].find(existsSync);

/** Loads one of the site's files on the page. A released version keeps them in a folder of its own, so look where the page does. */
export const part = (file) => `import(new URL('${file}',document.querySelector('script[src]').src))`;
/** Opens a Chrome with an empty profile and no window. `send` speaks the DevTools protocol, `eval` runs code on the page. */
export async function launch(name, port, { w, h, dpr = 1 }) {
  if (!CHROME) throw Error('Chrome was not found: set CHROME to its path');
  const profile = join(tmpdir(), 'on-paper-' + name);
  rmSync(profile, { recursive: true, force: true });
  const chrome = spawn(
    CHROME,
    [
      '--headless=new',
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profile}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-extensions',
      '--mute-audio',
      '--hide-scrollbars',
      '--force-color-profile=srgb',
      `--window-size=${w},${h}`,
      `--force-device-scale-factor=${dpr}`,
      'about:blank',
    ],
    { stdio: 'ignore' },
  );
  let target;
  for (let i = 0; i < 75 && !target; i++) {
    await sleep(200);
    const list = await fetch(`http://127.0.0.1:${port}/json/list`).then(
      (r) => r.json(),
      () => [],
    );
    target = list.find((t) => t.type === 'page');
  }
  if (!target) throw Error('Chrome did not start');
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((done) => socket.addEventListener('open', done, { once: true }));
  const waiting = new Map(),
    listeners = [];
  let id = 0;
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (!waiting.has(message.id)) return listeners.forEach((run) => run(message));
    const [done, failed] = waiting.get(message.id);
    waiting.delete(message.id);
    message.error ? failed(Error(message.error.message)) : done(message.result);
  });
  const send = (method, params = {}) =>
    new Promise((done, failed) => {
      waiting.set(++id, [done, failed]);
      socket.send(JSON.stringify({ id, method, params }));
    });
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', {
    width: w,
    height: h,
    deviceScaleFactor: dpr,
    mobile: false,
  });
  return {
    send,
    on: (run) => listeners.push(run),
    // an error on the page stops the check: an empty answer would pass for a good one
    eval: async (expression) => {
      const { result, exceptionDetails: wrong } = await send('Runtime.evaluate', {
        expression,
        awaitPromise: true,
        returnByValue: true,
      });
      if (wrong) throw Error(wrong.exception?.description ?? wrong.exception?.value ?? wrong.text);
      return result?.value;
    },
    close() {
      socket.close();
      chrome.kill();
    },
  };
}

/** Pulls one more room out of `from`, by a step to the side. */
export function add(plan, from, [dx, dy], kind) {
  const a = plan.rooms.find((r) => r.id === from),
    c = [a.x + a.w / 2, a.y + a.h / 2],
    made = pull(plan, from, c, [c[0] + dx, c[1] + dy]);
  if (!made) throw Error('no room for ' + kind);
  return commit(plan, made, kind);
}
/** Two floors, eight rooms, a couple with a child and a grandparent. */
export function house() {
  let plan = add(start(), 'r1', [0, -5], 'living');
  plan = add(plan, 'r1', [-5, 0], 'kitchen');
  plan = add(plan, 'r1', [4.4, 0], 'stairs');
  plan = add(plan, 'r4', [5, 0], 'hall');
  plan = add(plan, 'r5', [0, -5], 'ours');
  plan = add(plan, 'r5', [0, 5], 'kid');
  return add(plan, 'r5', [5, 0], 'elder');
}
