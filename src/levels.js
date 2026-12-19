export const levels = [
  {name:'DASH', time:0, rate:1, duration:1},
  {name:'RUSH', time:20, rate:1.01, duration:.98},
  {name:'OVERDRIVE', time:40, rate:1.03, duration:.94},
  {name:'MEGA DASH', time:60, rate:1.06, duration:.87}
];

export function levelForTime(seconds) {
  return levels.findLastIndex((level) => seconds >= level.time) + 1;
}

export function roundDuration(base, level, seconds) {
  return Math.max(550, Math.round(base * levels[level - 1].duration)) + (seconds < 60 ? 500 : 0);
}
