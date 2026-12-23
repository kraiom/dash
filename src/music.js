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
const announcements = ['dash', 'rush', 'overdrive', 'mega-dash', 'game-over'];

export function nextBar(time) {
  return Math.ceil((time + .05) / bar) * bar;
}

export class Music {
  constructor() {
    this.buffers = new Map();
    this.clip = 'intro';
    this.offset = 0;
    this.playbackRate = 1;
    this.level = 1;
    this.muted = false;
    this.generation = 0;
    this.voiceRequest = 0;
    this.lastStep = -1;
    this.retryAt = 0;
  }

  get currentTime() {
    return this.offset + (this.track ? (this.context.currentTime - this.track.started) * this.playbackRate : 0);
  }

  get paused() {
    return !this.track || this.context.state !== 'running';
  }

  play() {
    if (this.muted) return;
    if (!this.context) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      try {
        this.context = new Audio();
        this.context.onstatechange = () => this.onBeatSync?.();
        this.duckGain = this.context.createGain();
        this.duckGain.gain.value = .8;
        this.duckGain.connect(this.context.destination);
      } catch {
        this.context = null;
        return;
      }
    }
    if (this.context.state !== 'running') this.context.resume().catch(() => {});
    if (this.interval) return;
    this.interval = setInterval(() => this.update(), 40);
    this.crossfade(this.clip);
    this.voices ??= Object.fromEntries(announcements.map(name => [name, this.loadAudio(name)]));
  }

  pause() {
    this.activatePending();
    this.pending?.track.source.stop();
    this.pending = null;
    this.generation++;
    this.switching = false;
    this.stopVoice();
    this.offset = this.currentTime;
    this.track?.source.stop();
    if (this.fading !== this.track) this.fading?.source.stop();
    this.track = null;
    this.fading = null;
    clearInterval(this.interval);
    this.interval = null;
    this.lastStep = -1;
  }

  reset() {
    this.pause();
    this.clearBridge();
    this.clip = 'intro';
    this.offset = 0;
    this.playbackRate = 1;
    this.retryAt = 0;
    this.buffers.clear();
    this.setLevel(1);
  }

  cueBridge(callback) {
    if (this.bridgeQueued || this.level === 4) return;
    this.bridgeQueued = true;
    this.onDrop = callback;
    this.jumpAt = nextBar(this.currentTime);
    if (this.interval) this.buffer('bridge');
  }

  clearBridge() {
    this.bridgeQueued = false;
    this.onDrop = null;
  }

  async loadAudio(name) {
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
    gain.linearRampToValueAtTime(.65, now + .08);
    gain.setValueAtTime(.65, now + Math.max(.08, buffer.duration - .15));
    gain.linearRampToValueAtTime(.8, now + buffer.duration + .15);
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
      this.duckGain.gain.setValueAtTime(.8, now);
    }
  }

  buffer(clip) {
    if (!this.buffers.has(clip)) this.buffers.set(clip, this.loadAudio(clip));
    return this.buffers.get(clip);
  }

  async crossfade(clip, onReady) {
    if (this.switching || this.pending) return;
    this.switching = true;
    const generation = this.generation;
    try {
      const buffer = await this.buffer(clip);
      if (generation !== this.generation || (clip === 'bridge' && this.level === 4)) return;
      if (!buffer) {
        this.buffers.delete(clip);
        this.retryAt = this.context.currentTime + 2;
        return;
      }
      const now = this.context.currentTime;
      const old = this.track;
      const resume = !old && this.clip === clip;
      const source = this.context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.loopEnd = Math.min(buffer.duration, clipBars[clip] * bar);
      const gain = this.context.createGain();
      gain.gain.setValueAtTime(old ? 0 : 1, now);
      source.connect(gain).connect(this.duckGain);
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
        if (this.fading?.source === source) this.fading = null;
      };
      const rate = resume ? this.playbackRate : levels[clip === 'mega' ? 3 : this.level - 1].rate;
      const offset = resume ? this.offset : 0;
      const position = old ? this.offset + (now - old.started) * this.playbackRate : 0;
      const started = old ? old.started + (nextBar(position) - this.offset) / this.playbackRate : now;
      source.playbackRate.value = rate;
      source.start(started, offset % source.loopEnd);
      if (old) {
        const end = started + .015;
        gain.gain.setValueAtTime(0, started);
        gain.gain.linearRampToValueAtTime(1, end);
        old.gain.gain.setValueAtTime(1, started);
        old.gain.gain.linearRampToValueAtTime(0, end);
        this.fading = old;
        old.source.stop(end);
      }
      this.pending = {track:{source, gain, started}, clip, rate, offset, onReady};
      this.activatePending();
    } finally {
      if (generation === this.generation) this.switching = false;
    }
  }

  activatePending() {
    if (!this.pending || this.context.currentTime < this.pending.track.started) return;
    const {track, clip, rate, offset, onReady} = this.pending;
    this.pending = null;
    if (clip !== this.clip) this.buffers.delete(this.clip);
    this.track = track;
    this.clip = clip;
    this.offset = offset;
    this.playbackRate = rate;
    this.lastStep = -1;
    if (clip === 'bridge') this.buffer('mega');
    this.onBeatSync?.();
    onReady?.();
  }

  update() {
    if (this.muted || this.switching || this.context.currentTime < this.retryAt) return;
    this.activatePending();
    if (this.pending) {
      this.schedule(this.pending.track.started);
      return;
    }
    if (!this.track) {
      this.crossfade(this.clip);
      return;
    }
    const nearEnd = this.currentTime >= clipBars[this.clip] * bar - .45 * this.playbackRate;
    if (this.level === 4 && !['mega', 'cycle'].includes(this.clip)) {
      this.crossfade('mega');
    } else if (this.bridgeQueued && this.clip !== 'bridge' && (this.currentTime >= this.jumpAt - .45 * this.playbackRate || nearEnd)) {
      this.crossfade('bridge');
    } else if (this.bridgeQueued && this.clip === 'bridge' && nearEnd) {
      this.crossfade('mega', () => {
        const callback = this.onDrop;
        this.clearBridge();
        callback?.();
      });
    } else if (!this.bridgeQueued && nearEnd && ['intro', 'mega'].includes(this.clip)) {
      this.crossfade(this.clip === 'intro' ? 'verse' : 'cycle');
    } else {
      this.schedule();
    }
  }

  setLevel(level) {
    this.level = level;
  }

  schedule(until = Infinity) {
    if (this.level === 1 || !this.context || this.context.state !== 'running') return;
    const beat = this.currentTime * 126 / 60;
    const step = Math.floor(beat * 2);
    for (let i = Math.max(this.lastStep + 1, step); i <= Math.floor((beat + .3 * this.playbackRate * 126 / 60) * 2); i++) {
      const time = this.context.currentTime + Math.max(0, (i / 2 - beat) * 60 / (126 * this.playbackRate));
      if (time >= until) break;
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
