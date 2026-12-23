import test from 'node:test';
import assert from 'node:assert/strict';
import {levels, levelForTime, roundDuration} from '../src/levels.js';

test('levels unlock at 20, 40 and 60 seconds of active play', () => {
  assert.deepEqual([0, 19.9, 20, 39.9, 40, 59.9, 60, 100].map(levelForTime), [1, 1, 2, 2, 3, 3, 4, 4]);
  assert.deepEqual(levels.map((level) => level.name), ['DASH', 'RUSH', 'OVERDRIVE', 'MEGA DASH']);
});

test('response windows follow the original 1.0× curve down to the 1175ms floor', () => {
  assert.deepEqual([0, 60, 75, 120, 600].map(seconds => roundDuration(seconds)), [2500, 1678, 1570, 1366, 1175]);
});

test('level transitions do not introduce a jump in the clock', () => {
  for (const {time} of levels.slice(1)) {
    const change = roundDuration(time - .1) - roundDuration(time);
    assert.ok(change >= 0 && change <= 3);
  }
});

test('Hold gets 70% of the normal round window, never less than 700ms', () => {
  for (const seconds of [45, 60, 75, 120]) {
    assert.equal(roundDuration(seconds, true), .7 * roundDuration(seconds));
  }
  assert.equal(roundDuration(600, true), 822.5);
});
