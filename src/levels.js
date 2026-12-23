export const levels = [
  {name:'DASH', time:0, rate:1},
  {name:'RUSH', time:20, rate:1.003},
  {name:'OVERDRIVE', time:40, rate:1.006},
  {name:'MEGA DASH', time:60, rate:1.01}
];

export function levelForTime(seconds) {
  return levels.findLastIndex((level) => seconds >= level.time) + 1;
}

export function roundDuration(seconds, hold = false) {
  const duration = .8 * Math.round(1175 + 1325 * Math.exp(-seconds / 62));
  return hold ? Math.max(700, .7 * duration) : duration;
}
