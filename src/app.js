import {nextChallenge, answer, timeout} from './game.js';
import {levels, roundDuration} from './levels.js';
import {bar, Music} from './music.js';
import {triangleField} from './triangles.js';
import {portuguese, t} from './locale.js';

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => document.querySelectorAll(selector);
const practice = new URLSearchParams(location.search).get('practice') === '1';
const stage = $('#stage');
const backdrop = $('#panel-motion');
const halo = $('#deadline-halo');
const recordProgress = $('#record-progress');
const liveRecord = $('#live-record');
const music = new Music();
const beatMs = bar * 250;
stage.style.setProperty('--beat', `${beatMs}ms`);
music.onBeatSync = () => {
  if (music.paused) return;
  const animations = stage.getAnimations({subtree:true}).filter(a => ['panel-colors', 'beat-pulse'].includes(a.animationName));
  const palette = animations.find(a => a.animationName === 'panel-colors');
  if (!palette) return;
  const trackBeats = music.currentTime * 1000 / beatMs;
  const beats = trackBeats + Math.round(palette.currentTime / beatMs - trackBeats);
  for (const animation of animations) {
    animation.playbackRate = music.playbackRate;
    animation.currentTime = Math.max(0, beats * beatMs);
  }
};
const glyph = $('#signal');
const feedback = $('#feedback');
const labels = {follow:'FOLLOW', reverse:'REVERSE', double:'DOUBLE', echo:'ECHO', hold:'HOLD', 'reverse-double':'DOUBLE + REVERSE', turn:'TURN', decoy:'DECOY'};
const lessons = {
  follow:'Move in the arrow’s direction.',
  reverse:'The striped panel means go the opposite direction.',
  double:'Press the arrow’s direction twice before time runs out.',
  echo:'Repeat your previous answer, not the last arrow.',
  hold:'Any white signal means hold. Let the shorter timer run out without pressing.',
  'reverse-double':'Striped panel and double arrow: press the opposite direction twice.',
  turn:'Press 90° clockwise from the arrow. Up becomes right.',
  decoy:'The bar blocks the shown direction. Press any of the other three.'
};
const callouts = portuguese ? {
  hit:['BOA!', 'NA MOSCA', 'MANDOU BEM', 'ACERTOU!', 'EM CHEIO', 'É ISSO!'],
  streak:['TÁ VOANDO', 'NO RITMO', 'SEM HESITAR', 'QUE SEQUÊNCIA!', 'SEGUE ASSIM'],
  mega:['IMPARÁVEL', 'A TODO VAPOR', 'SEM LIMITES', 'QUE REFLEXO!', 'LENDÁRIO'],
  hold:['SANGUE FRIO', 'SEM PRESSA', 'FICOU FIRME', 'BOA ESPERA'],
  miss:['SINAL PERDIDO ×', 'ERROU ×', 'NÃO FOI DESSA VEZ ×', 'TARDE DEMAIS ×']
} : {
  hit:['NICE MOVE', 'CLEAN HIT', 'SHARP!', 'LOCKED IN', 'GOOD READ', 'RIGHT ON', 'SNAP!', 'DIRECT HIT', 'CRISP', 'DEAD ON', 'QUICK DRAW', 'NAILED IT'],
  streak:['ON FIRE', 'IN THE ZONE', 'HOT HANDS', 'NO HESITATION', 'FULL SPEED', 'KEEP IT GOING', 'RHYTHM FOUND', 'UNBROKEN', 'PERFECT FLOW', 'COMBO UP', 'RELENTLESS', 'ALL YOU'],
  mega:['UNSTOPPABLE', 'HYPERFOCUS', 'SUPERSONIC', 'OVERDRIVE', 'LEGENDARY', 'FLAWLESS RUN', 'BLINK AND MISS', 'NO LIMITS', 'ALL GAS', 'LIGHTS OUT'],
  hold:['ICE COLD', 'PATIENCE WINS', 'HELD STEADY', 'STILL COUNTS', 'GOOD RESTRAINT', 'NO MOVE, GOOD MOVE'],
  miss:['SIGNAL LOST ×', 'WRONG WAY ×', 'MISREAD ×', 'NOT THIS TIME ×', 'TOO LATE ×', 'RESET ×']
};
const glyphs = {left:'\ue802', up:'\ue804', right:'\ue803', down:'\ue800'};
const doubleGlyphs = {left:'\ue805', up:'\ue807', right:'\ue806', down:'\ue801'};
const offsets = {left:'-110vw 0', up:'0 -110vh', right:'110vw 0', down:'0 110vh'};

function animatePanel(keyframes, options) {
  const start = document.timeline.currentTime;
  backdrop.animate(keyframes, options).startTime = start;
  glyph.animate(keyframes, options).startTime = start;
}
let state = 'menu';
let pausedFrom = 'playing';
let challenge;
let previous;
let inputs = [];
let cleared = 0;
let streak = 0;
let runFailed = false;
let round = 0;
let level = 1;
const updateTriangles = triangleField($('.triangle-field canvas'), beatMs, () => music.playbackRate * (level === 4 ? 1.2 : 1));
let deadline = 0;
let remaining = 0;
let roundLimit = 0;
let frame;
let pending;
let toastTimer;
let elapsed = 0;
let activeSince = null;
let bridgeTriggered = false;
let muted = false;
let tutorialEnabled = false;
let lesson = null;
let best = 0;
let lastCallout = '';
const calloutDecks = new Map();
const learned = new Set();
try {
  muted = localStorage.getItem('dash-muted') === 'true';
  tutorialEnabled = localStorage.getItem('dash-tutorial') === 'true';
  best = Number(localStorage.getItem('dash-best-seconds')) || 0;
} catch {}
$('#best').textContent = `${String(best)}S`;

function updateTutorialToggle() {
  $('#tutorial-toggle').textContent = t(tutorialEnabled ? 'IN-GAME TUTORIAL ON' : 'IN-GAME TUTORIAL OFF');
  $('#tutorial-toggle').setAttribute('aria-pressed', String(tutorialEnabled));
}
updateTutorialToggle();
$('#tutorial-toggle').addEventListener('click', () => {
  tutorialEnabled = !tutorialEnabled;
  try { localStorage.setItem('dash-tutorial', String(tutorialEnabled)); } catch {}
  updateTutorialToggle();
});

function runTime(now = performance.now()) {
  return elapsed + (activeSince === null ? 0 : (now - activeSince) / 1000);
}

function updateSurvival(time) {
  const seconds = Math.floor(time);
  $('#seconds').textContent = `${seconds}S`;
  if (recordProgress.hidden) return;
  if (seconds > best) {
    recordProgress.hidden = true;
    liveRecord.hidden = false;
  } else recordProgress.value = time;
}

function startClock() {
  if (activeSince === null) activeSince = performance.now();
}

function stopClock() {
  if (activeSince !== null) {
    elapsed = runTime();
    activeSince = null;
  }
}

function nextCallout(tier) {
  let deck = calloutDecks.get(tier);
  if (!deck?.length) {
    deck = [...callouts[tier]];
    for (let index = deck.length - 1; index > 0; index--) {
      const swap = Math.floor(Math.random() * (index + 1));
      [deck[index], deck[swap]] = [deck[swap], deck[index]];
    }
    if (deck.at(-1) === lastCallout) [deck[0], deck[deck.length - 1]] = [deck.at(-1), deck[0]];
    calloutDecks.set(tier, deck);
  }
  lastCallout = deck.pop();
  return lastCallout;
}

function updateHalo() {
  const progress = 1 - remaining / roundLimit;
  const edge = Math.min(innerWidth, innerHeight);
  const reach = matchMedia('(prefers-reduced-motion: reduce)').matches ? edge * .15 : edge * (.09 + progress * .12);
  const warningWindow = Math.min(900, Math.max(600, roundLimit * .35));
  const danger = Math.max(0, Math.min(1, (warningWindow - remaining) / (warningWindow * .55)));
  halo.style.setProperty('--halo-reach', `${Math.round(reach)}px`);
  halo.style.setProperty('--halo-opacity', String(.38 + progress * .2));
  halo.style.setProperty('--halo-danger', String(danger));
}

function showToast(title, description, persistent = false) {
  clearTimeout(toastTimer);
  $('#toast-title').textContent = title;
  $('#toast-description').textContent = description;
  $('#game-toast').hidden = false;
  if (!persistent) toastTimer = setTimeout(() => { $('#game-toast').hidden = true; }, 2400);
}

function hideToast() {
  clearTimeout(toastTimer);
  $('#game-toast').hidden = true;
}

function setSound() {
  $$('.sound-toggle').forEach((button) => {
    button.setAttribute('aria-pressed', String(!muted));
    button.setAttribute('aria-label', t(muted ? 'Turn sound on' : 'Mute sound'));
    button.textContent = button.closest('.menu') ? t(muted ? 'SOUND OFF ◌' : 'SOUND ON ◉') : muted ? '◌' : '◉';
  });
  music.muted = muted;
  if (muted || !['playing', 'transition'].includes(state)) music.pause();
  else music.play();
}
setSound();
$$('.sound-toggle').forEach((button) => button.addEventListener('click', () => {
  muted = !muted;
  try { localStorage.setItem('dash-muted', String(muted)); } catch {}
  setSound();
}));

function showMenu() {
  cancelAnimationFrame(frame);
  clearTimeout(pending);
  hideToast();
  stopClock();
  music.reset();
  state = 'menu';
  $('#menu').hidden = false;
  $('#results').hidden = true;
  $('#hud').hidden = true;
  $('#playfield-bottom').hidden = true;
  $('#in-game-actions').hidden = true;
  $('#touch-controls').hidden = true;
  $('#best').textContent = `${String(best)}S`;
  $('#start').focus();
}

function startRun() {
  clearTimeout(pending);
  hideToast();
  cancelAnimationFrame(frame);
  stopClock();
  elapsed = 0;
  bridgeTriggered = false;
  learned.clear();
  lesson = null;
  cleared = 0;
  streak = 0;
  lastCallout = '';
  calloutDecks.clear();
  runFailed = false;
  round = 0;
  level = 1;
  previous = null;
  stage.dataset.level = '1';
  $('#level-label').textContent = '1 / DASH';
  recordProgress.max = best + 1;
  recordProgress.hidden = practice || best === 0;
  liveRecord.hidden = true;
  $('#cleared').textContent = t('0 ARROWS CLEARED');
  $('#streak').textContent = t('STREAK 0×');
  $('#practice-lives').hidden = !practice;
  $('#menu').hidden = true;
  $('#results').hidden = true;
  $('#hud').hidden = false;
  $('#playfield-bottom').hidden = false;
  $('#in-game-actions').hidden = false;
  $('#touch-controls').hidden = false;
  music.reset();
  state = 'playing';
  document.documentElement.classList.add('in-run');
  updateTriangles();
  setSound();
  showRound();
  music.announce('dash');
}

function showRound() {
  if (state !== 'playing') return;
  round++;
  const seconds = runTime();
  challenge = nextChallenge(seconds, previous);
  previous = challenge;
  inputs = [];
  remaining = roundDuration(seconds, challenge.hold);
  roundLimit = remaining;
  updateHalo();
  updateSurvival(seconds);
  stage.dataset.direction = challenge.direction;
  stage.dataset.type = challenge.type;
  stage.toggleAttribute('data-hold', challenge.hold);
  stage.dataset.result = '';
  const symbol = challenge.type === 'echo' ? '<svg class="echo-sigil" viewBox="0 0 100 100" aria-hidden="true"><use href="#echo-mark"/></svg>' : ['double', 'reverse-double'].includes(challenge.type) ? doubleGlyphs[challenge.direction] : glyphs[challenge.direction];
  const marker = challenge.marker ? `<svg class="cue-marker" viewBox="0 0 100 100"><use href="#marker-${challenge.marker}"/></svg>` : '';
  glyph.innerHTML = `<span class="glyph">${symbol}${marker}</span>`;
  feedback.textContent = '';
  $('#round').textContent = t('ROUND {n}', round);
  $('#cue').textContent = challenge.hold ? t('HOLD / WAIT') : challenge.type === 'echo' ? t('ECHO / REPEAT') : `${t(labels[challenge.type])} / ${t(challenge.direction.toUpperCase())}`;
  $('#pace').textContent = `${Math.floor(runTime())}S / ${level === 4 ? t('CLIMAX') : bridgeTriggered ? t('BRIDGE TO MEGA DASH') : `${Math.round(126 * music.playbackRate)} BPM`}`;
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const movement = offsets[challenge.direction];
    const options = {duration:300, easing:'cubic-bezier(.16,1,.3,1)'};
    animatePanel([{translate:movement}, {translate:'0 0'}], options);
  }
  const rule = challenge.hold ? 'hold' : challenge.type;
  lesson = tutorialEnabled && !learned.has(rule) ? rule : null;
  halo.hidden = Boolean(lesson && !challenge.hold);
  if (lesson) {
    stopClock();
    showToast(`${t('NEW SIGNAL')} / ${t(labels[rule])}`, t(lessons[rule]), true);
    if (!challenge.hold) return;
  }
  deadline = performance.now() + remaining;
  if (!lesson) startClock();
  frame = requestAnimationFrame(tick);
}

function tick(now) {
  if (state !== 'playing') return;
  const time = runTime(now);
  updateSurvival(time);
  if (level < 3 && time >= levels[level].time) promote(level + 1);
  if (level === 3 && time >= 44 && !bridgeTriggered) {
    bridgeTriggered = true;
    music.cueBridge(() => promote(4));
  }
  if (level === 3 && time >= 60 && (muted || music.paused || time >= 64)) promote(4);
  $('#pace').textContent = `${Math.floor(time)}S / ${level === 4 ? t('CLIMAX') : bridgeTriggered ? t('BRIDGE TO MEGA DASH') : `${Math.round(126 * music.playbackRate)} BPM`}`;
  remaining = Math.max(0, deadline - now);
  updateHalo();
  if (remaining <= 0) resolve(timeout(challenge, inputs));
  else frame = requestAnimationFrame(tick);
}

function nextAfterFeedback() {
  pending = setTimeout(() => {
    pending = null;
    if (runFailed) finish();
    else { state = 'playing'; showRound(); }
  }, 330);
}

function resolve(result) {
  if (state !== 'playing') return;
  if (lesson) {
    if (result !== 'correct') {
      inputs = [];
      feedback.textContent = t('TRY AGAIN');
      if (challenge.hold) {
        remaining = roundLimit;
        deadline = performance.now() + remaining;
        updateHalo();
      }
      return;
    }
    learned.add(lesson);
    lesson = null;
    hideToast();
    startClock();
  }
  state = 'transition';
  cancelAnimationFrame(frame);
  stage.dataset.result = result === 'correct' ? 'good' : 'bad';
  if (challenge.type === 'decoy' && !challenge.hold && result === 'correct') previous = {...challenge, expected:[inputs[0]]};
  if (result === 'correct') {
    cleared++;
    streak++;
    $('#cleared').textContent = t(cleared === 1 ? '1 ARROW CLEARED' : '{n} ARROWS CLEARED', cleared);
    $('#streak').textContent = t('STREAK {n}×', streak);
    const tier = challenge.hold ? 'hold' : streak >= 8 ? 'mega' : streak >= 3 ? 'streak' : 'hit';
    feedback.textContent = nextCallout(tier);
    music.tone(440 + Math.min(streak, 12) * 45);
  } else {
    if (!practice) {
      runFailed = true;
      stopClock();
    }
    streak = 0;
    $('#streak').textContent = t('STREAK 0×');
    feedback.textContent = nextCallout('miss');
    music.tone(160, .23);
  }
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const movement = result === 'correct' ? offsets[inputs.at(-1) ?? challenge.direction] : '-18px 0';
    const options = {duration:310, easing:'ease-in'};
    animatePanel([{translate:'0 0'}, {translate:movement, offset:.8}, {translate:result === 'correct' ? movement : '0 0'}], options);
  }
  nextAfterFeedback();
}

function promote(nextLevel) {
  if (!['playing', 'transition'].includes(state) || nextLevel <= level) return;
  level = nextLevel;
  if (level === 4) music.clearBridge();
  music.setLevel(level);
  stage.dataset.level = String(level);
  $('#level-label').textContent = `${String(level)} / ${levels[level - 1].name}`;
  if (!lesson) showToast(`${t('LEVEL')} ${String(level)} / ${levels[level - 1].name}`, level === 4 ? t('THE DROP IS YOURS.') : t('{n} SECONDS SURVIVED', levels[level - 1].time));
  music.announce(level === 2 ? 'rush' : level === 3 ? 'overdrive' : 'mega-dash');
}

function finish() {
  hideToast();
  stopClock();
  state = 'over';
  document.documentElement.classList.remove('in-run');
  updateTriangles();
  music.reset();
  const seconds = Math.floor(elapsed);
  const newBest = !practice && seconds > best;
  $('#final-record').hidden = !newBest;
  const previousBest = best;
  if (newBest) {
    best = seconds;
    try { localStorage.setItem('dash-best-seconds', String(best)); } catch {}
  }
  $('#final-seconds').textContent = `${String(seconds)}S`;
  $('#final-cleared').textContent = t(cleared === 1 ? '1 ARROW CLEARED' : '{n} ARROWS CLEARED', cleared);
  $('#result-message').textContent = newBest && previousBest ? t('Previous best: {n}s.', previousBest) : t('Best time: {n} seconds. Run it back?', best);
  $('#results').hidden = false;
  music.announce('game-over');
  $('#again').focus();
}

function input(direction) {
  if (state !== 'playing') return;
  if (!muted && music.context?.state !== 'running') music.play();
  inputs.push(direction);
  const result = answer(challenge, inputs);
  if (result === 'pending') music.tone(340, .06);
  else resolve(result);
}

function suspend() {
  if (!['playing', 'transition'].includes(state)) return;
  pausedFrom = state;
  stopClock();
  if (state === 'playing') remaining = Math.max(0, deadline - performance.now());
  cancelAnimationFrame(frame);
  clearTimeout(pending);
  state = 'paused';
  music.pause();
}

function resumeFromHidden() {
  if (state !== 'paused') return;
  state = pausedFrom;
  if (!lesson && !runFailed) startClock();
  setSound();
  if (state === 'playing') {
    if (lesson && !challenge.hold) return;
    deadline = performance.now() + remaining;
    frame = requestAnimationFrame(tick);
  } else nextAfterFeedback();
}

$('#start').addEventListener('click', startRun);
$('#again').addEventListener('click', startRun);
$('#back-menu').addEventListener('click', showMenu);
$('#howto').addEventListener('click', () => { $('#help').hidden = false; $('#close-help').focus(); });
$('#close-help').addEventListener('click', () => { $('#help').hidden = true; $('#howto').focus(); });
const keyDirections = {ArrowLeft:'left', ArrowUp:'up', ArrowRight:'right', ArrowDown:'down', a:'left', w:'up', d:'right', s:'down'};
window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    if (!$('#help').hidden) $('#close-help').click();
    return;
  }
  if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
  const direction = keyDirections[event.key] ?? keyDirections[event.key.toLowerCase()];
  if (direction && ['playing', 'transition'].includes(state)) {
    event.preventDefault();
    input(direction);
  }
});
$('#touch-controls').addEventListener('click', (event) => {
  const direction = event.target.closest('[data-direction]')?.dataset.direction;
  if (direction) input(direction);
});
function isInRun() {
  return state === 'playing' || state === 'transition';
}

function swipe(start, x, y) {
  const dx = x - start.x;
  const dy = y - start.y;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 28) return;
  input(Math.abs(dx) > Math.abs(dy) ? dx > 0 ? 'right' : 'left' : dy > 0 ? 'down' : 'up');
}

let touchStart;
const cancelable = {passive:false};
stage.addEventListener('touchstart', (event) => {
  if (!isInRun()) return;
  event.preventDefault();
  const t = event.touches[0];
  touchStart = event.touches.length === 1 ? {x:t.clientX, y:t.clientY, button:event.target.closest('button')} : null;
}, cancelable);
stage.addEventListener('touchmove', (event) => {
  if (isInRun()) event.preventDefault();
}, cancelable);
stage.addEventListener('touchend', (event) => {
  if (!isInRun()) return;
  event.preventDefault();
  const start = touchStart;
  touchStart = null;
  if (!start || event.touches.length) return;
  const t = event.changedTouches[0];
  if (!start.button) swipe(start, t.clientX, t.clientY);
  else if (document.elementFromPoint(t.clientX, t.clientY)?.closest('button') === start.button) start.button.click();
}, cancelable);
stage.addEventListener('touchcancel', () => { touchStart = null; });
for (const type of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick']) {
  document.addEventListener(type, (event) => { if (isInRun()) event.preventDefault(); }, {capture:true, passive:false});
}
stage.addEventListener('wheel', (event) => {
  if (isInRun() && event.ctrlKey) event.preventDefault();
}, cancelable);
let pointerStart;
stage.addEventListener('pointerdown', (event) => {
  if (event.pointerType !== 'touch' && event.isPrimary && !event.target.closest('button')) pointerStart = {x:event.clientX, y:event.clientY};
});
stage.addEventListener('pointercancel', () => { pointerStart = null; });
stage.addEventListener('pointerup', (event) => {
  if (event.pointerType === 'touch' || !event.isPrimary || !pointerStart) return;
  swipe(pointerStart, event.clientX, event.clientY);
  pointerStart = null;
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (['playing', 'transition'].includes(state)) suspend();
    else music.pause();
  } else if (state === 'paused') resumeFromHidden();
});
