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

function voiceMixer(buffer) {
  const track = {paused:false, pause() { this.paused = true; }};
  const events = [];
  const destination = {};
  const music = new Music(track, track);
  music.voices = {dash:buffer};
  music.context = {
    state:'running', currentTime:10, destination,
    createBufferSource:() => ({
      connect: (target) => assert.equal(target, destination),
      start: (time) => events.push(['voice', time]),
      stop: () => events.push(['stop'])
    })
  };
  music.duckGain = {gain:{
    cancelScheduledValues() {},
    setValueAtTime() {},
    linearRampToValueAtTime: (gain, time) => events.push(['duck', gain, time])
  }};
  return {music, track, events};
}

test('announcements duck the soundtrack without pausing it', async () => {
  const {music, track, events} = voiceMixer(Promise.resolve({duration:2}));
  await music.announce('dash');
  assert.equal(track.paused, false);
  assert.deepEqual(events, [['duck', .65, 10.08], ['duck', .8, 12.15], ['voice', 10]]);
  music.pause();
  assert.deepEqual(events.at(-1), ['stop']);
});

test('pausing cancels an announcement that is still loading', async () => {
  const {music, events} = voiceMixer(Promise.resolve({duration:2}));
  const pending = music.announce('dash');
  music.pause();
  await pending;
  assert.deepEqual(events, []);
});

test('promoting to Rush never reconfigures the playing track', () => {
  const track = Object.freeze({currentTime:20, playbackRate:1, paused:false});
  const music = new Music(track, track);
  music.setLevel(2);
  assert.equal(music.element, track);
  assert.equal(music.level, 2);
});
