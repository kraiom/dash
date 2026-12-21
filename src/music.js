import {levels} from './levels.js';

export const bar = 240 / 126;
export const sections = {
  introLoop: 8 * bar,
  bridge: 24 * bar,
  drop: 32 * bar,
  reset: 48 * bar,
  secondBridge: 56 * bar,
  secondDrop: 64 * bar,
  end: 80 * bar
};

const clipBars = {intro:24, verse:16, bridge:8, mega:48, cycle:32};
const announcements = ['dash', 'rush', 'overdrive', 'mega-dash'];

export function nextBar(time) {
  return Math.ceil((time + .05) / bar) * bar;
}

export class Music {
  constructor(first, second) {
    this.tracks = [first, second];
    this.active = 0;
    this.clip = 'intro';
    this.level = 1;
    this.muted = false;
    this.interval = null;
    this.lastStep = -1;
    this.bridgeQueued = false;
    this.bridgePlaying = false;
    this.generation = 0;
    this.voiceRequest = 0;
  }

  get element() {
    return this.tracks[this.active];
  }

  initialize() {
    if (!this.loaded) {
      this.element.load();
      this.loaded = true;
    }
    if (this.context) return;
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      this.context = new Audio();
      this.filter = this.context.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.frequency.value = 18000;
      this.master = this.context.createGain();
      this.master.gain.value = .8;
      this.duckGain = this.context.createGain();
      this.filter.connect(this.master).connect(this.duckGain).connect(this.context.destination);
      this.gains = this.tracks.map((track, index) => {
        const gain = this.context.createGain();
        gain.gain.value = index === 0 ? 1 : 0;
        this.context.createMediaElementSource(track).connect(gain).connect(this.filter);
        return gain;
      });
    } catch {
      this.context = null;
    }
  }

  play() {
    if (this.muted) return;
    this.initialize();
    this.context?.resume().catch(() => {});
    this.element.play().catch(() => {});
    if (this.context && !this.voices) {
      this.voices = Object.fromEntries(announcements.map((name) => [name, this.loadVoice(name)]));
    }
    if (!this.interval) this.interval = setInterval(() => this.update(), 40);
  }

  pause() {
    this.generation++;
    this.stopVoice();
    this.tracks.forEach((track) => track.pause());
    clearInterval(this.interval);
    clearTimeout(this.fadeTimeout);
    this.interval = null;
    this.lastStep = -1;
  }

  reset() {
    this.pause();
    this.bridgeQueued = false;
    this.bridgePlaying = false;
    this.onDrop = null;
    this.active = 0;
    this.clip = 'intro';
    this.tracks.forEach((track, index) => {
      track.pause();
      if (index === 0) track.src = 'audio/intro.mp3';
      else track.removeAttribute('src');
      track.playbackRate = 1;
      if (this.gains) {
        this.gains[index].gain.cancelScheduledValues(this.context.currentTime);
        this.gains[index].gain.setValueAtTime(index === 0 ? 1 : 0, this.context.currentTime);
      }
    });
    this.loaded = false;
    this.setLevel(1);
  }

  cueBridge(callback) {
    if (this.bridgeQueued || this.level === 4) return;
    this.bridgeQueued = true;
    this.onDrop = callback;
    this.jumpAt = nextBar(this.element.currentTime);
  }

  clearBridge() {
    this.bridgeQueued = false;
    this.bridgePlaying = false;
    this.onDrop = null;
  }

  async loadVoice(name) {
    try {
      const response = await fetch(`audio/${name}.mp3`);
      if (!response.ok) return null;
      return await this.context.decodeAudioData(await response.arrayBuffer());
    } catch {
      return null;
    }
  }

  async announce(name) {
    if (this.muted || !this.voices) return;
    this.stopVoice();
    const request = this.voiceRequest;
    const buffer = await this.voices[name];
    if (!buffer || request !== this.voiceRequest || this.muted || this.context.state !== 'running') return;
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.connect(this.context.destination);
    source.onended = () => {
      source.disconnect();
      if (this.voice === source) this.voice = null;
    };
    this.voice = source;
    const now = this.context.currentTime;
    const gain = this.duckGain.gain;
    gain.linearRampToValueAtTime(.3, now + .08);
    gain.setValueAtTime(.3, now + Math.max(.08, buffer.duration - .15));
    gain.linearRampToValueAtTime(1, now + buffer.duration + .15);
    source.start(now);
  }

  stopVoice() {
    this.voiceRequest++;
    if (this.voice) {
      this.voice.stop();
      this.voice = null;
    }
    if (this.context) {
      const now = this.context.currentTime;
      this.duckGain.gain.cancelScheduledValues(now);
      this.duckGain.gain.setValueAtTime(1, now);
    }
  }

  waitFor(track, event, timeout) {
    return new Promise((resolve) => {
      const done = () => { clearTimeout(timer); resolve(true); };
      const timer = setTimeout(() => { track.removeEventListener(event, done); resolve(false); }, timeout);
      track.addEventListener(event, done, {once:true});
    });
  }

  async crossfade(clip, onReady) {
    if (this.switching) return;
    this.switching = true;
    const generation = this.generation;
    const old = this.active;
    const next = 1 - old;
    const incoming = this.tracks[next];
    const outgoing = this.tracks[old];
    try {
      const ready = this.waitFor(incoming, 'loadedmetadata', 3500);
      incoming.src = `audio/${clip}.mp3`;
      incoming.load();
      if (!await ready || generation !== this.generation) return;
      incoming.playbackRate = levels[this.level - 1].rate;
      await Promise.race([incoming.play(), new Promise((_, reject) => setTimeout(() => reject(new Error('Audio playback unavailable')), 3500))]);
      if (generation !== this.generation) { incoming.pause(); return; }
      clearTimeout(this.fadeTimeout);
      this.active = next;
      this.clip = clip;
      this.lastStep = -1;
      onReady?.();
      if (this.context) {
        const now = this.context.currentTime;
        this.gains[next].gain.cancelScheduledValues(now);
        this.gains[old].gain.cancelScheduledValues(now);
        this.gains[next].gain.setValueAtTime(0, now);
        this.gains[old].gain.setValueAtTime(1, now);
        this.gains[next].gain.linearRampToValueAtTime(1, now + .45);
        this.gains[old].gain.linearRampToValueAtTime(0, now + .45);
      }
      this.fadeTimeout = setTimeout(() => outgoing.pause(), 520);
    } catch {
      incoming.pause();
    } finally {
      if (this.bridgeQueued && this.active === old) {
        this.bridgePlaying = false;
        this.jumpAt = Math.min(nextBar(outgoing.currentTime), clipBars[this.clip] * bar - .2);
      }
      this.switching = false;
    }
  }

  update() {
    if (this.muted || this.element.paused || this.switching) return;
    const time = this.element.currentTime;
    if (this.bridgeQueued && !this.bridgePlaying && time >= Math.min(this.jumpAt, clipBars[this.clip] * bar - .2)) {
      this.bridgePlaying = true;
      this.crossfade('bridge');
      return;
    }
    if (this.bridgePlaying && this.clip === 'bridge' && time >= clipBars.bridge * bar - .24) {
      this.crossfade('mega', () => {
        const callback = this.onDrop;
        this.clearBridge();
        callback?.();
      });
      return;
    }
    if (!this.bridgeQueued && time >= clipBars[this.clip] * bar - .24) {
      this.crossfade(this.clip === 'intro' ? 'verse' : this.clip === 'mega' ? 'cycle' : this.clip);
      return;
    }
    this.schedule();
  }

  setLevel(level) {
    this.level = level;
    this.tracks.forEach((track) => { track.playbackRate = levels[level - 1].rate; });
    if (!this.context) return;
    const now = this.context.currentTime;
    this.filter.frequency.cancelScheduledValues(now);
    this.master.gain.cancelScheduledValues(now);
    this.filter.frequency.setValueAtTime(Math.max(100, this.filter.frequency.value), now);
    this.master.gain.setValueAtTime(this.master.gain.value, now);
    if (level > 1 && !this.muted) {
      this.filter.frequency.exponentialRampToValueAtTime(500, now + .22);
      this.filter.frequency.exponentialRampToValueAtTime(18000, now + 1.6);
      this.master.gain.linearRampToValueAtTime(.4, now + .22);
      this.master.gain.linearRampToValueAtTime(.8, now + 1.6);
    } else {
      this.filter.frequency.setValueAtTime(18000, now);
      this.master.gain.setValueAtTime(.8, now);
    }
  }

  schedule() {
    if (this.level === 1 || !this.context || this.context.state !== 'running') return;
    const beat = this.element.currentTime * 126 / 60;
    const step = Math.floor(beat * 2);
    for (let i = Math.max(this.lastStep + 1, step); i <= Math.floor((beat + .3 * this.element.playbackRate * 126 / 60) * 2); i++) {
      const time = this.context.currentTime + Math.max(0, (i / 2 - beat) * 60 / (126 * this.element.playbackRate));
      if (i % (this.level === 4 ? 2 : 4) === 0) this.kick(time);
      if (this.level === 4 || i % 2 === 0) this.hat(time);
      this.lastStep = i;
    }
  }

  kick(time) {
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(130, time);
    oscillator.frequency.exponentialRampToValueAtTime(48, time + .15);
    gain.gain.setValueAtTime(.09, time);
    gain.gain.exponentialRampToValueAtTime(.001, time + .18);
    oscillator.connect(gain).connect(this.duckGain);
    oscillator.start(time);
    oscillator.stop(time + .18);
  }

  hat(time) {
    if (!this.noise) {
      this.noise = this.context.createBuffer(1, Math.round(this.context.sampleRate * .055), this.context.sampleRate);
      const channel = this.noise.getChannelData(0);
      for (let i = 0; i < channel.length; i++) channel[i] = Math.random() * 2 - 1;
    }
    const source = this.context.createBufferSource();
    const filter = this.context.createBiquadFilter();
    const gain = this.context.createGain();
    source.buffer = this.noise;
    filter.type = 'highpass';
    filter.frequency.value = 6500;
    gain.gain.setValueAtTime(this.level === 4 ? .045 : .025, time);
    gain.gain.exponentialRampToValueAtTime(.001, time + .055);
    source.connect(filter).connect(gain).connect(this.duckGain);
    source.start(time);
    source.stop(time + .055);
  }

  tone(frequency, duration = .08) {
    if (this.muted || !this.context || this.context.state !== 'running') return;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = 'triangle';
    oscillator.frequency.setValueAtTime(frequency, this.context.currentTime);
    gain.gain.setValueAtTime(.11, this.context.currentTime);
    gain.gain.exponentialRampToValueAtTime(.001, this.context.currentTime + duration);
    oscillator.connect(gain).connect(this.context.destination);
    oscillator.start();
    oscillator.stop(this.context.currentTime + duration);
  }
}
