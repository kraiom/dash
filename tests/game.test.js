import test from 'node:test';
import assert from 'node:assert/strict';
import {nextChallenge, answer, timeout} from '../src/game.js';

const draw = (type, direction = 0, hold = .99) => {
  const values = [type, direction, hold];
  return () => values.shift();
};

test('opening uses single arrows', () => {
  assert.deepEqual(nextChallenge(0, null, draw(0, .5)).expected, ['right']);
  assert.equal(nextChallenge(9.999, null, draw(.99)).type, 'follow');
});

test('doubles unlock at 10 seconds; reverses at 35', () => {
  assert.equal(nextChallenge(10, null, draw(.99)).type, 'double');
  assert.equal(nextChallenge(34.999, null, draw(.99)).type, 'double');
  const challenge = nextChallenge(35, null, draw(.99));
  assert.equal(challenge.type, 'reverse');
  assert.deepEqual(challenge.expected, ['right']);
  assert.equal(answer(challenge, ['left']), 'wrong');
  assert.equal(answer(challenge, ['right']), 'correct');
});

test('double needs two matching presses', () => {
  const challenge = nextChallenge(10, null, draw(.99));
  assert.equal(answer(challenge, ['left']), 'pending');
  assert.equal(answer(challenge, ['left', 'left']), 'correct');
  assert.equal(answer(challenge, ['left', 'right']), 'wrong');
  assert.equal(timeout(challenge, ['left']), 'wrong');
});

test('echo unlocks at 25 seconds and repeats the previous answer', () => {
  const previous = {type:'double', direction:'right', expected:['right', 'right']};
  assert.notEqual(nextChallenge(24.999, previous, draw(.99)).type, 'echo');
  const challenge = nextChallenge(25, previous, draw(.99));
  assert.equal(challenge.type, 'echo');
  assert.deepEqual(challenge.expected, ['right', 'right']);
});

test('Hold unlocks at 45s, never repeats, and leaves no answer for Echo', () => {
  assert.equal(nextChallenge(44.999, null, draw(0, 0, 0)).hold, false);
  const held = nextChallenge(45, null, draw(0, 0, 0));
  assert.equal(held.hold, true);
  for (let i = 0; i < 100; i++) {
    const next = nextChallenge(60, held, draw(i / 100, 0, 0));
    assert.equal(next.hold, false);
    assert.notEqual(next.type, 'echo');
  }
});

test('the mega phase combines reversal and double presses', () => {
  const challenge = nextChallenge(60, {type:'follow', expected:['up']}, draw(.7));
  assert.equal(challenge.type, 'reverse-double');
  assert.deepEqual(challenge.expected, ['right', 'right']);
  assert.equal(answer(challenge, ['right']), 'pending');
  assert.equal(answer(challenge, ['right', 'right']), 'correct');
});

test('Double + Reverse, Turn and Decoy join the pool at 60s', () => {
  const types = seconds => new Set(Array.from({length:100}, (_, i) => nextChallenge(seconds, null, draw(i / 100)).type));
  assert.deepEqual(types(59.999), new Set(['follow', 'double', 'reverse']));
  assert.deepEqual(types(60), new Set(['follow', 'double', 'reverse', 'reverse-double', 'turn', 'decoy']));
});

test('Turn accepts exactly one clockwise input in each direction', () => {
  const clockwise = ['up', 'right', 'down', 'left'];
  for (const [index, direction] of clockwise.entries()) {
    const challenge = nextChallenge(70, null, draw(.85, (index + .5) / 4));
    assert.equal(challenge.marker, 'turn');
    assert.equal(answer(challenge, [direction]), 'correct');
    assert.equal(answer(challenge, [challenge.direction]), 'wrong');
  }
});

test('Decoy accepts any single direction except the one shown, but waiting fails', () => {
  const challenge = nextChallenge(70, null, draw(.99, .6));
  assert.equal(challenge.marker, 'decoy');
  assert.equal(challenge.direction, 'right');
  for (const direction of ['left', 'up', 'down']) assert.equal(answer(challenge, [direction]), 'correct');
  assert.equal(answer(challenge, ['right']), 'wrong');
  assert.equal(answer(challenge, ['left', 'up']), 'wrong');
  assert.equal(timeout(challenge, []), 'wrong');
});

test('Hold overrides every base signal without replacing its visual cues', () => {
  const previous = {type:'follow', expected:['up']};
  const seen = new Set();
  for (let i = 0; i < 100; i++) {
    const base = nextChallenge(60, previous, draw(i / 100, .5));
    const held = nextChallenge(60, previous, draw(i / 100, .5, 0));
    seen.add(held.type);
    assert.deepEqual(held, {...base, hold:true, expected:[]});
    assert.equal(answer(held, []), 'pending');
    assert.equal(timeout(held, []), 'correct');
    for (const input of ['up', 'down', 'left', 'right']) {
      assert.equal(answer(held, [input]), 'wrong');
      assert.equal(timeout(held, [input]), 'wrong');
    }
  }
  assert.deepEqual(seen, new Set(['follow', 'double', 'echo', 'reverse', 'reverse-double', 'turn', 'decoy']));
});
