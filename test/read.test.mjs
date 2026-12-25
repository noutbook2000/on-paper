// Pictures of plans, made up and drawn in six styles, some of them photographed badly: what is read off them has to be the home that was drawn.
import assert from 'node:assert/strict';
import test from 'node:test';
import { STYLES, drawn, sound } from './papers.mjs';
import { read } from '../public/read.js';
import { floor, settle } from '../public/trace.js';

for (const [seed, bad] of [
  [6, 0],
  [1, 0],
  [2, 0],
  [15, 0],
  [4, 0],
  [17, 0],
  [7, 1],
  [16, 1],
])
  test(`a plan in the style "${STYLES[seed % 6]}"${bad ? ', photographed badly' : ''} becomes the same home`, () => {
    const { rooms, windows, picture } = drawn(seed, bad),
      seen = read(picture);
    assert.equal(new Set(seen.rooms.map((r) => r.of)).size, rooms.length, 'as many rooms as were drawn');
    const glass = seen.ways.filter((w) => w.glass && !w.b).length;
    assert(glass <= windows && glass >= windows - bad, `${glass} windows of ${windows}`);
    const plan = settle(null, floor(seen));
    sound(plan);
    assert(plan.front.guess && plan.rooms.every((r) => r.guess), 'what was guessed is marked');
    assert.equal(plan.rooms.filter((r) => r.kind === 'hall').length, 1);
  });
