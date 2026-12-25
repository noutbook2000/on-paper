// Runs the browser checks, a few at a time: npm run check, or npm run check -- walk print
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const GROUPS = [
  ['novice', 'font'],
  ['again'],
  ['change', 'hidden', 'odd'],
  ['exit', 'touch'],
  ['drill', 'walk'],
  ['mend', 'print', 'apart'],
  ['put'],
  ['plan'],
];
const asked = process.argv.slice(2);
const run = (name) =>
  new Promise((done) => {
    const at = Date.now(),
      child = spawn(process.execPath, [fileURLToPath(new URL(name + '.mjs', import.meta.url))]);
    let said = '';
    for (const out of [child.stdout, child.stderr]) out.on('data', (text) => (said += text));
    child.on('close', (code) => {
      console.log(`${code ? 'FAILED' : 'passed'}  ${name}  ${Math.round((Date.now() - at) / 1000)} s`);
      if (code) console.log(said);
      done(code);
    });
  });
const codes = [];
for (const group of asked.length ? [asked] : GROUPS) codes.push(...(await Promise.all(group.map(run))));
process.exit(codes.some(Boolean) ? 1 : 0);
