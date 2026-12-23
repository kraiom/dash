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

test('the Mega track starts before the bridge fades out; announcing never stops or restarts Mega', async () => {
  const {music, events} = mixer();
  await music.crossfade('bridge');
  music.context.currentTime = 25;
  await music.crossfade('mega');
  const track = music.track;
  await music.announce('mega-dash');
  music.context.currentTime += 2.5;
  assert.equal(music.track, track);
  assert.equal(music.currentTime, 2.5 * 1.06);
  assert.deepEqual(events.filter(([kind]) => kind === 'start' || kind === 'stop'), [
    ['start', 'bridge', 10, 0], ['start', 'mega', 25, 0], ['stop', 'bridge', 25.45], ['start', 'voice', 25, undefined]
  ]);
  assert.ok(events.some(([kind, name, node]) => kind === 'route' && name === 'voice' && node === music.context.destination));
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
