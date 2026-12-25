// A release keeps its files together: whatever a browser remembers, two versions never mix.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pack } from '../tools/pack.mjs';

const site = fileURLToPath(new URL('../public', import.meta.url));

test('every version has a folder of its own, and nothing in it points outside', async (t) => {
  const box = await mkdtemp(join(tmpdir(), 'on-paper-pack-'));
  t.after(() => rm(box, { recursive: true, force: true }));
  const one = await pack(site, join(box, 'one'));
  assert.match(one, /^[0-9a-f]{10}$/);
  assert.deepEqual((await readdir(join(box, 'one'))).sort(), [one, 'app.js', 'index.html'].sort());

  const page = await readFile(join(box, 'one/index.html'), 'utf8'),
    asked = [...page.matchAll(/(?:href|src)="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(asked.length >= 4);
  for (const path of asked) {
    assert.ok(path.startsWith(one + '/'), path);
    assert.ok((await stat(join(box, 'one', path))).isFile(), path);
  }
  let links = 0;
  for (const name of await readdir(join(box, 'one', one), { recursive: true })) {
    // the PDF library is one closed bundle, and what it asks for is told by pages.js
    if (!/\.(js|css)$/.test(name) || name.startsWith('pdfjs/')) continue;
    const text = await readFile(join(box, 'one', one, name), 'utf8');
    for (const [, a, b] of text.matchAll(/(?:from|import) '([^']+)'|url\(([^)]+)\)/g)) {
      const path = join(box, 'one', one, dirname(name), a ?? b);
      assert.ok(path.startsWith(join(box, 'one', one)), path);
      assert.ok((await stat(path)).isFile(), path);
      links++;
    }
  }
  assert.ok(links > 15);
  for (const name of ['pdf.js', 'worker.js', 'jbig2.wasm', 'openjpeg.wasm', 'LICENSE'])
    assert.ok((await stat(join(box, 'one', one, 'pdfjs', name))).isFile(), name);

  assert.equal(await pack(site, join(box, 'same')), one, 'the same site is the same version');
  await cp(site, join(box, 'changed'), { recursive: true });
  await writeFile(join(box, 'changed/mend.js'), (await readFile(join(site, 'mend.js'), 'utf8')) + '\n');
  assert.notEqual(
    await pack(join(box, 'changed'), join(box, 'two')),
    one,
    'one more line is another version',
  );
});
