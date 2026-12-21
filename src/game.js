export const directions = ['left', 'up', 'right', 'down'];

export function nextChallenge(seconds, previous, random = Math.random) {
  const available = ['follow'];
  if (seconds >= 12) available.push('double');
  if (seconds >= 30) available.push('reverse');
  if (seconds >= 35 && previous?.expected.length) available.push('echo');
  if (seconds >= 40 && previous?.type !== 'hold') available.push('hold');
  if (seconds >= 60) available.push('double', 'reverse', 'reverse-double', 'reverse-double');
  if (seconds >= 70) available.push('turn', 'decoy');
  const type = available[Math.floor(random() * available.length)];
  const index = Math.floor(random() * directions.length);
  const direction = directions[index];
  const opposite = directions[(index + 2) % 4];
  let expected = [direction];
  if (type === 'reverse') expected = [opposite];
  if (type === 'double') expected = [direction, direction];
  if (type === 'reverse-double') expected = [opposite, opposite];
  if (type === 'echo') expected = [...previous.expected];
  if (type === 'turn') expected = [directions[(index + 1) % 4]];
  if (type === 'decoy' || type === 'hold') expected = [];
  let marker = type === 'turn' || type === 'decoy' ? type : null;
  if (type === 'hold' && seconds >= 70) {
    const draw = random();
    marker = draw < .25 ? 'turn' : draw < .5 ? 'decoy' : null;
  }
  return {type, direction, expected, marker};
}

export function answer(challenge, inputs) {
  if (challenge.type === 'decoy') {
    if (!inputs.length) return 'pending';
    return inputs.length === 1 && directions.includes(inputs[0]) && inputs[0] !== challenge.direction ? 'correct' : 'wrong';
  }
  if (inputs.some((value, index) => value !== challenge.expected[index])) return 'wrong';
  if (inputs.length === challenge.expected.length) return 'correct';
  return 'pending';
}

export function timeout(challenge, inputs) {
  return challenge.type === 'hold' && inputs.length === 0 ? 'correct' : 'wrong';
}
