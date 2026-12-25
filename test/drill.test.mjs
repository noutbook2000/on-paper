import test from 'node:test';
import assert from 'node:assert/strict';
import { sound, choose, orders, outcome, clock, spoken, RATE, MEET } from '../public/drill.js';
import { night, deadly, fixes, mend, BEHIND } from '../public/core.js';
import { home as sample } from '../public/home.js';
const loud = (w, a, b) => {
  let s = 0;
  for (let i = Math.round(a * RATE); i < Math.round(b * RATE); i++) s += (w[44 + i] - 128) ** 2;
  return Math.sqrt(s / ((b - a) * RATE));
};
test('the file is silent to the last moment, then beeps three and a pause, at 3100 Hz', () => {
  for (const d of [0, 2, 60, 600]) {
    const w = sound(d, 20),
      v = new DataView(w.buffer);
    assert.equal(v.getUint32(40, true), w.length - 44);
    assert.equal(v.getUint32(4, true), w.length - 8);
    if (d) assert.equal(loud(w, 0, d), 0);
    for (let c = 0; c < 5; c++)
      for (let b = 0; b < 4; b++) {
        const t = d + c * 4 + b;
        assert.ok(b < 3 ? loud(w, t + 0.02, t + 0.48) > 80 : loud(w, t, t + 0.5) === 0, `beep ${b} at ${t}`);
        assert.equal(loud(w, t + 0.5, t + 0.999), 0);
      }
    let cross = 0;
    for (let i = Math.round((d + 0.05) * RATE); i < Math.round((d + 0.45) * RATE); i++)
      if (w[44 + i] < 128 !== w[45 + i] < 128) cross++;
    assert.ok(Math.abs(cross / 0.4 / 2 - 3100) < 40, 'pitch ' + cross / 0.4 / 2);
  }
});
test('an hour of silence still fits in memory and is made fast', () => {
  const t = performance.now(),
    w = sound(3600);
  console.log('MB ' + (w.length / 1e6).toFixed(1) + ', ms ' + Math.round(performance.now() - t));
  assert.ok(w.length < 32e6);
});
test('a drill never picks a fire that leaves somebody behind; the first is easy, the second is not', () => {
  let h = sample;
  for (let f; (f = fixes(h)[0]);) h = mend(h, f);
  const picks = Array.from({ length: 12 }, (_, n) => choose(h, n));
  for (const id of picks) assert.ok(night(h, id).every((p) => !BEHIND.has(p.end)));
  assert.ok(night(h, picks[0]).every((p) => p.end === 'door'));
  assert.ok(night(h, picks[1]).some((p) => p.end !== 'door'));
  assert.ok(new Set(picks).size >= 5);
  for (let n = 0; n < 6; n++) assert.ok(!deadly(sample).includes(choose(sample, n)));
  assert.equal(choose({ ...sample, rooms: sample.rooms.map((r) => ({ ...r, alarm: false })) }, 0), null);
  for (const m of Object.keys(MEET))
    for (const r of h.rooms) assert.ok(!/undefined/.test(orders(h, r.id, m)));
});
test('times are said the way people say them', () => {
  assert.equal(clock(7.9), '0:07');
  assert.equal(clock(72), '1:12');
  assert.equal(spoken(1), '1 second');
  assert.equal(spoken(60), '1 minute');
  assert.equal(spoken(59.7), '1 minute');
  assert.equal(spoken(72.2), '1 minute 12 seconds');
  const o = outcome(sample, { you: 20, sam: 22, mia: 41, nana: 48 }, 72, ['mia']);
  console.log(o.say, o.who);
  assert.match(o.say, /48\sseconds/);
  assert.match(o.who, /Nana was last/);
  assert.match(o.who, /24 seconds faster/);
  assert.match(o.who, /520 Hz/);
  assert.match(outcome(sample, { you: 20, sam: 22, mia: 41, nana: 140 }).say, /<b>2\sminutes 20\sseconds/);
});
