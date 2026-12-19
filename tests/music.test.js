import test from 'node:test';
import assert from 'node:assert/strict';
import {bar, sections, nextBar} from '../src/music.js';

test('the first bridge and drop align to musical bars', () => {
  assert.ok(Math.abs(sections.bridge - 45.7) < .1);
  assert.ok(Math.abs(sections.drop - 61) < .1);
  assert.ok(Math.abs(sections.reset - 91.4) < .1);
  assert.ok(Math.abs(sections.secondBridge - 106.7) < .1);
  assert.ok(Math.abs(sections.secondDrop - 121.9) < .1);
  assert.ok(Math.abs(sections.drop - sections.bridge - 8 * bar) < .001);
});

test('the next transition waits for a bar boundary', () => {
  assert.ok(nextBar(10) > 10);
  assert.ok(nextBar(10) - 10 < bar + .05);
});
