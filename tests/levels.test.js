import test from 'node:test';
import assert from 'node:assert/strict';
import {levels, levelForTime, roundDuration} from '../src/levels.js';

test('levels unlock at 20, 40 and 60 seconds of active play', () => {
  assert.deepEqual([0, 19.9, 20, 39.9, 40, 59.9, 60, 100].map(levelForTime), [1, 1, 2, 2, 3, 3, 4, 4]);
  assert.deepEqual(levels.map((level) => level.name), ['DASH', 'RUSH', 'OVERDRIVE', 'MEGA DASH']);
});

test('pre-mega challenges gain half a second, then the pace accelerates', () => {
  for (const level of [1, 2, 3]) {
    assert.equal(roundDuration(2000, level, 59.9) - roundDuration(2000, level, 60), 500);
  }
  assert.equal(roundDuration(2000, 1, 0), 2500);
  assert.ok(roundDuration(2000, 4, 60) < roundDuration(2000, 3, 59.9));
  assert.equal(roundDuration(1600, 4, 60), 1392);
  assert.equal(roundDuration(1035, 4, 120), 900);
});
