// Puts the site together for a release: npm run pack.
//
// A browser keeps files it has seen. If every release used the same names, somebody who comes back could get
// the new page with the old code, and the two do not fit. So each version lives in a folder named after its contents,
// and the page asks only for files from its own folder.
import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

/** Pages from before the folders ask for app.js here. It sends them for the page of today, once. */
const OLD = `if (!sessionStorage.getItem('on-paper.again')) {
  sessionStorage.setItem('on-paper.again', 1);
  location.reload();
}
`;

/** Copies the site from one folder to another and returns the name of the version. */
export async function pack(from = root + 'public', to = root + 'dist') {
  const files = (await readdir(from, { recursive: true, withFileTypes: true }))
      .filter((f) => f.isFile() && !f.name.startsWith('.'))
      .map((f) => join(f.parentPath, f.name).slice(from.length + 1))
      .sort(),
    sum = createHash('sha256');
  for (const f of files) sum.update(f + '\n').update(await readFile(join(from, f)));
  const version = sum.digest('hex').slice(0, 10);
  await rm(to, { recursive: true, force: true });
  await mkdir(join(to, version), { recursive: true });
  for (const f of files) if (f !== 'index.html') await cp(join(from, f), join(to, version, f));
  const page = await readFile(join(from, 'index.html'), 'utf8');
  await writeFile(
    join(to, 'index.html'),
    page.replace(/(href|src)="(?!\w+:|\/)([^"]+)"/g, `$1="${version}/$2"`),
  );
  await writeFile(join(to, 'app.js'), OLD);
  return version;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log('dist/' + (await pack()));
