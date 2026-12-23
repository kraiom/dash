import test from 'node:test';
import assert from 'node:assert/strict';
import {bar, sections, nextBar, Music} from '../src/music.js';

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

function mixer() {
  const events = [];
  const music = new Music();
  const destination = {};
  function gainNode() {
    return {
      gain:{
        cancelScheduledValues() {}, setValueAtTime() {},
        linearRampToValueAtTime(value, time) { events.push(['gain', value, time]); }
      },
      connect(node) { return node; }, disconnect() {}
    };
  }
  music.context = {
    state:'running', currentTime:10, destination, createGain:gainNode,
    createBufferSource:() => ({
      playbackRate:{value:1},
      connect(node) { events.push(['route', this.buffer.name, node]); return node; },
      start(time, offset) { events.push(['start', this.buffer.name, time, offset]); },
      stop(time) { events.push(['stop', this.buffer.name, time]); },
      disconnect() {}
    })
  };
  music.duckGain = gainNode();
  music.loadAudio = async name => ({name, duration:100});
  music.voices = {'mega-dash':Promise.resolve({name:'voice', duration:2})};
  return {music, events};
}

test('Mega starts on the bridge downbeat at 1.01×, with the voice over the new track', async () => {
  const {music, events} = mixer();
  music.setLevel(3);
  await music.crossfade('bridge');
  music.context.currentTime = 25;
  const downbeat = 10 + 8 * bar / music.playbackRate;
  let voice;
  await music.crossfade('mega', () => { voice = music.announce('mega-dash'); });
  assert.equal(music.clip, 'bridge');
  assert.equal(voice, undefined);
  music.context.currentTime = downbeat;
  music.activatePending();
  await voice;
  music.context.currentTime += 2.5;
  assert.equal(music.clip, 'mega');
  assert.equal(music.currentTime, 2.5 * 1.01);
  assert.deepEqual(events.filter(([kind]) => kind === 'start' || kind === 'stop'), [
    ['start', 'bridge', 10, 0], ['start', 'mega', downbeat, 0], ['stop', 'bridge', downbeat + .015], ['start', 'voice', downbeat, undefined]
  ]);
  assert.ok(events.some(([kind, name, node]) => kind === 'route' && name === 'voice' && node === music.context.destination));
});

test('late decoding waits for the next downbeat; pausing before it preserves the old clip', async () => {
  const {music, events} = mixer();
  await music.crossfade('intro');
  let finish;
  music.buffers.set('bridge', new Promise(resolve => { finish = resolve; }));
  const transition = music.crossfade('bridge');
  music.context.currentTime = 10 + 24 * bar + .1;
  finish({name:'bridge', duration:8 * bar});
  await transition;
  assert.equal(music.pending.track.started, 10 + 25 * bar);
  const position = music.currentTime;
  music.pause();
  music.context.currentTime += 5;
  await music.crossfade('intro');
  assert.equal(music.currentTime, position);
  assert.deepEqual(events.filter(([kind]) => kind === 'start').at(-1), ['start', 'intro', music.context.currentTime, position % (24 * bar)]);
});

test('pausing cancels a pending voice and resuming starts at the saved music offset', async () => {
  const {music, events} = mixer();
  await music.crossfade('intro');
  const pending = music.announce('mega-dash');
  music.context.currentTime += 20;
  music.pause();
  await pending;
  music.context.currentTime += 8;
  await music.crossfade('intro');
  assert.deepEqual(events.filter(([kind]) => kind === 'start'), [['start', 'intro', 10, 0], ['start', 'intro', 38, 20]]);
});

test('a slow or failed Mega download leaves the bridge looping', async () => {
  const {music, events} = mixer();
  await music.crossfade('bridge');
  let finish;
  music.buffers.set('mega', new Promise(resolve => { finish = resolve; }));
  const transition = music.crossfade('mega');
  assert.ok(music.track.source.loop);
  finish(null);
  await transition;
  assert.equal(music.clip, 'bridge');
  assert.ok(!events.some(([kind]) => kind === 'stop'));
});

test('promoting to Rush never reconfigures the playing track', async () => {
  const {music, events} = mixer();
  await music.crossfade('intro');
  const track = music.track;
  const count = events.length;
  music.setLevel(2);
  assert.equal(music.track, track);
  assert.equal(music.playbackRate, 1);
  assert.equal(events.length, count);
});

test('a fresh gesture retries interrupted playback without replacing the scheduled track', async () => {
  const {music, events} = mixer();
  await music.crossfade('intro');
  music.interval = 1;
  music.context.state = 'interrupted';
  let attempts = 0;
  music.context.resume = async () => {
    if (++attempts === 1) throw new Error('Gesture needed');
    music.context.state = 'running';
  };
  music.play();
  music.play();
  music.play();
  assert.equal(attempts, 2);
  assert.equal(music.paused, false);
  assert.equal(events.filter(([kind]) => kind === 'start').length, 1);
});
