export const directions = ['left', 'up', 'right', 'down'];

export function nextChallenge(seconds, previous, random = Math.random) {
  const available = ['follow'];
  if (seconds >= 12) available.push('double');
  if (seconds >= 30) available.push('reverse');
  if (seconds >= 35 && previous?.expected.length) available.push('echo');
  if (seconds >= 40 && previous?.type !== 'hold') available.push('hold');
  if (seconds >= 60) available.push('double', 'reverse', 'reverse-double', 'reverse-double');
  const type = available[Math.floor(random() * available.length)];
  const direction = directions[Math.floor(random() * directions.length)];
  const opposite = directions[(directions.indexOf(direction) + 2) % 4];
  let expected = [direction];
  if (type === 'reverse') expected = [opposite];
  if (type === 'double') expected = [direction, direction];
  if (type === 'reverse-double') expected = [opposite, opposite];
  if (type === 'echo') expected = [...previous.expected];
  if (type === 'hold') expected = [];
  const duration = seconds < 60 ? Math.max(520, Math.round(2000 - seconds * 21)) : Math.max(1035, Math.round(1600 - (seconds - 60) * 11));
  return {type, direction, expected, duration};
}

export function answer(challenge, inputs) {
  if (inputs.some((value, index) => value !== challenge.expected[index])) return 'wrong';
  if (inputs.length === challenge.expected.length) return 'correct';
  return 'pending';
}

export function timeout(challenge, inputs) {
  return challenge.expected.length === 0 && inputs.length === 0 ? 'correct' : 'wrong';
}
