import test from 'node:test';
import assert from 'node:assert/strict';
import {nextChallenge, answer, timeout} from '../src/game.js';

const draw = (typeIndex, directionIndex = 0) => {
  let calls = 0;
  return () => calls++ === 0 ? typeIndex : directionIndex;
};

test('opening uses single arrows and the clock controls speed', () => {
  assert.deepEqual(nextChallenge(0, null, draw(0, .5)).expected, ['right']);
  assert.equal(nextChallenge(11.9, null, draw(.99)).type, 'follow');
  assert.equal(nextChallenge(0, null, draw(0)).duration, 2000);
  assert.equal(nextChallenge(59.9, null, draw(0)).duration, 742);
});

test('doubles unlock at 12 seconds; reverses at 30', () => {
  assert.equal(nextChallenge(12, null, draw(.99)).type, 'double');
  assert.equal(nextChallenge(29.9, null, draw(.99)).type, 'double');
  const challenge = nextChallenge(30, null, draw(.99));
  assert.equal(challenge.type, 'reverse');
  assert.deepEqual(challenge.expected, ['right']);
  assert.equal(answer(challenge, ['left']), 'wrong');
  assert.equal(answer(challenge, ['right']), 'correct');
});

test('double needs two matching presses', () => {
  const challenge = nextChallenge(12, null, draw(.99));
  assert.equal(answer(challenge, ['left']), 'pending');
  assert.equal(answer(challenge, ['left', 'left']), 'correct');
  assert.equal(answer(challenge, ['left', 'right']), 'wrong');
  assert.equal(timeout(challenge, ['left']), 'wrong');
});

test('echo unlocks at 35 seconds and repeats the previous answer', () => {
  const previous = {type:'reverse', direction:'left', expected:['right']};
  assert.notEqual(nextChallenge(34.9, previous, draw(.99)).type, 'echo');
  const challenge = nextChallenge(35, previous, draw(.99));
  assert.equal(challenge.type, 'echo');
  assert.deepEqual(challenge.expected, ['right']);
});

test('hold unlocks at 40 seconds and rewards waiting', () => {
  const previous = {type:'follow', expected:['up']};
  assert.notEqual(nextChallenge(39.9, previous, draw(.99)).type, 'hold');
  const challenge = nextChallenge(40, previous, draw(.99));
  assert.equal(challenge.type, 'hold');
  assert.equal(timeout(challenge, []), 'correct');
  assert.equal(answer(challenge, ['up']), 'wrong');
  assert.notEqual(nextChallenge(40, challenge, draw(.99)).type, 'hold');
});

test('mega starts readable and settles at a slower floor', () => {
  assert.equal(nextChallenge(60, null, draw(0)).duration, 1600);
  assert.equal(nextChallenge(120, null, draw(0)).duration, 1035);
});

test('the mega phase combines reversal and double presses', () => {
  const challenge = nextChallenge(60, {type:'follow', expected:['up']}, draw(.99));
  assert.equal(challenge.type, 'reverse-double');
  assert.deepEqual(challenge.expected, ['right', 'right']);
  assert.equal(answer(challenge, ['right']), 'pending');
  assert.equal(answer(challenge, ['right', 'right']), 'correct');
});
