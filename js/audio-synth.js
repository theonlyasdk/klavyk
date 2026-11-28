'use strict';

// === WEB AUDIO SYNTH & VOICES ===
const VOICE_PRESETS = {
  piano:       { label: 'Grand Piano',   o1: 'triangle', o2: 'sine',     m2: 2, o3: 'sine',     m3: 3, g2: 0.28, g3: 0.10, detune: 2.5, atk: 0.004, settle: 0.065, settleRatio: 0.72, decay: 3.6, sustain: false, noise: 0.14, cutoffBase: 420,  cutoffVel: 4800, q: 0.7 },
  epiano:      { label: 'Electric Piano',o1: 'sine',     o2: 'sine',     m2: 2, o3: 'sine',     m3: 7, g2: 0.22, g3: 0.09, detune: 1.5, atk: 0.005, settle: 0.045, settleRatio: 0.78, decay: 3.8, sustain: false, noise: 0.03, cutoffBase: 900,  cutoffVel: 3400, q: 0.6 },
  organ:       { label: 'Organ',         o1: 'sine',     o2: 'triangle', m2: 2, o3: 'sine',     m3: 4, g2: 0.45, g3: 0.28, detune: 2.0, atk: 0.014, settle: 0.030, settleRatio: 0.94, decay: 12.0,sustain: true,  noise: 0.01, cutoffBase: 1400, cutoffVel: 2600, q: 0.5 },
  harpsichord: { label: 'Harpsichord',   o1: 'sawtooth', o2: 'sawtooth', m2: 2, o3: 'triangle', m3: 3, g2: 0.35, g3: 0.18, detune: 3.5, atk: 0.002, settle: 0.050, settleRatio: 0.65, decay: 2.1, sustain: false, noise: 0.12, cutoffBase: 1200, cutoffVel: 5200, q: 1.2 },
  strings:     { label: 'Strings',       o1: 'sawtooth', o2: 'sawtooth', m2: 1, o3: 'triangle', m3: 2, g2: 0.65, g3: 0.20, detune: 8.5, atk: 0.110, settle: 0.080, settleRatio: 0.92, decay: 12.0,sustain: true,  noise: 0.00, cutoffBase: 700,  cutoffVel: 2600, q: 0.6 },
  guitar:      { label: 'Guitar',        o1: 'triangle', o2: 'sawtooth', m2: 2, o3: 'sine',     m3: 3, g2: 0.24, g3: 0.12, detune: 1.8, atk: 0.003, settle: 0.060, settleRatio: 0.64, decay: 2.4, sustain: false, noise: 0.08, cutoffBase: 550,  cutoffVel: 3800, q: 0.9 },
  bass:        { label: 'Bass',          o1: 'triangle', o2: 'sine',     m2: 1, o3: 'sawtooth', m3: 2, g2: 0.55, g3: 0.14, detune: 1.2, atk: 0.005, settle: 0.070, settleRatio: 0.72, decay: 2.2, sustain: false, noise: 0.04, cutoffBase: 260,  cutoffVel: 1400, q: 1.1 },
  synth:       { label: 'Synth',         o1: 'sawtooth', o2: 'square',   m2: 1, o3: 'sawtooth', m3: 2, g2: 0.32, g3: 0.22, detune: 7.0, atk: 0.015, settle: 0.060, settleRatio: 0.88, decay: 10.0,sustain: true,  noise: 0.00, cutoffBase: 600,  cutoffVel: 4200, q: 2.2 },
  musicbox:    { label: 'Music Box',     o1: 'sine',     o2: 'sine',     m2: 4, o3: 'sine',     m3: 6.2,g2: 0.26, g3: 0.08, detune: 0.5, atk: 0.002, settle: 0.040, settleRatio: 0.62, decay: 1.9, sustain: false, noise: 0.02, cutoffBase: 2400, cutoffVel: 4800, q: 0.5 }
};

function programToVoice(p) {
  if (p >= 4 && p <= 5) return 'epiano';
  if (p >= 6 && p <= 7) return 'harpsichord';
  if (p >= 8 && p <= 15) return 'musicbox';
  if (p >= 16 && p <= 23) return 'organ';
  if (p >= 24 && p <= 31) return 'guitar';
  if (p >= 32 && p <= 39) return 'bass';
  if (p >= 40 && p <= 55) return 'strings';
  if (p >= 80 && p <= 95) return 'synth';
  return 'piano';
}

class PianoSynth {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.compressor = null;
    this.noiseBuf = null;
    this.voices = []; // active voices for oldest-voice stealing (limit 64)
    this.sustainByChannel = new Map();
    this.sustainedVoices = new Set();
    this.releaseTime = 0.14;
    this.pedalMode = 'auto'; // 'auto' | 'hold' | 'off'
    this.reverbEnabled = false;
    this.reverbMix = 0.30;
    this.reverbDecay = 2.0;
    this.delayEnabled = false;
    this.delayTime = 0.28;
    this.delayFeedback = 0.35;
    this.delayMix = 0.25;
    this.convolver = null;
    this.reverbWet = null;
    this.delayNode = null;
    this.delayFilter = null;
    this.delayFdbk = null;
    this.delayWet = null;
  }

  _buildReverbImpulse(decaySec) {
    if (!this.ctx || !this.convolver) return;
    const rate = this.ctx.sampleRate;
    const len = Math.max(1, Math.floor(rate * Math.max(0.25, decaySec)));
    const buf = this.ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const env = Math.pow(1 - i / len, 2.4);
        data[i] = (Math.random() * 2 - 1) * env;
      }
    }
    this.convolver.buffer = buf;
  }

  updateFxParams(rebuildImpulse = false) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (this.reverbWet) {
      this.reverbWet.gain.setTargetAtTime(this.reverbEnabled ? this.reverbMix : 0, t, 0.02);
    }
    if (rebuildImpulse) {
      this._buildReverbImpulse(this.reverbDecay);
    }
    if (this.delayNode && this.delayFdbk && this.delayWet) {
      this.delayNode.delayTime.setTargetAtTime(this.delayTime, t, 0.02);
      this.delayFdbk.gain.setTargetAtTime(this.delayEnabled ? Math.min(0.82, this.delayFeedback) : 0, t, 0.02);
      this.delayWet.gain.setTargetAtTime(this.delayEnabled ? this.delayMix : 0, t, 0.02);
    }
  }

  ensureContext() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 6;
      this.compressor.attack.value = 0.003;
      this.compressor.release.value = 0.15;

      this.master = this.ctx.createGain();
      this.master.gain.value = 0.72;
      this.master.connect(this.compressor);

      // Reverb send bus
      this.convolver = this.ctx.createConvolver();
      this.reverbWet = this.ctx.createGain();
      this.master.connect(this.convolver);
      this.convolver.connect(this.reverbWet);
      this.reverbWet.connect(this.compressor);
      this._buildReverbImpulse(this.reverbDecay);

      // Stereo warm delay send bus
      this.delayNode = this.ctx.createDelay(1.5);
      this.delayFilter = this.ctx.createBiquadFilter();
      this.delayFilter.type = 'lowpass';
      this.delayFilter.frequency.value = 2800;
      this.delayFdbk = this.ctx.createGain();
      this.delayWet = this.ctx.createGain();

      this.master.connect(this.delayNode);
      this.delayNode.connect(this.delayFilter);
      this.delayFilter.connect(this.delayFdbk);
      this.delayFdbk.connect(this.delayNode);
      this.delayFilter.connect(this.delayWet);
      this.delayWet.connect(this.compressor);

      this.compressor.connect(this.ctx.destination);
      this.updateFxParams(false);

      // Precompute short noise buffer for hammer transient
      const len = Math.floor(this.ctx.sampleRate * 0.04);
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const ch = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.25));
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    return this.ctx;
  }

  noteOn(pitch, velocity, when, duration, volume = 1.0, channel = 0, voiceId = 'piano', pan = 0) {
    const ctx = this.ensureContext();
    const t = Math.max(ctx.currentTime, when);
    const vp = VOICE_PRESETS[voiceId] || VOICE_PRESETS.piano;

    // Voice limit 64 with oldest-voice stealing
    if (this.voices.length >= 64) {
      const oldest = this.voices.shift();
      this._forceStopVoice(oldest, t);
    }

    const freq = 440 * Math.pow(2, (pitch - 69) / 12);
    const vel = Math.max(0.05, Math.min(1, velocity));

    // Decay time: longer for low notes, shorter for high (sustained voices hold steady)
    const normPitch = Math.max(0, Math.min(1, (pitch - 21) / 87));
    const decayTime = vp.sustain ? vp.decay : Math.max(0.35, vp.decay - normPitch * (vp.decay * 0.72));

    const env = ctx.createGain();
    const attackTime = vp.atk;
    const settleTime = vp.settle;
    const peakGain = (0.18 * vel + 0.03) * volume * (vp.sustain ? 0.75 : 1.0);
    const settleGain = peakGain * vp.settleRatio;
    const endGain = vp.sustain ? settleGain * 0.92 : 0.0005;
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(peakGain, t + attackTime);
    env.gain.exponentialRampToValueAtTime(settleGain, t + attackTime + settleTime);
    env.gain.exponentialRampToValueAtTime(endGain, t + attackTime + settleTime + decayTime);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const cutoff = vp.cutoffBase + vel * vp.cutoffVel * (1 - normPitch * 0.35);
    filter.frequency.setValueAtTime(cutoff, t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(240, cutoff * (vp.sustain ? 0.75 : 0.35)), t + Math.min(decayTime, 1.4));
    filter.Q.value = vp.q;

    // Detuned partials driven by voice preset
    const osc1 = ctx.createOscillator();
    osc1.type = vp.o1;
    osc1.frequency.setValueAtTime(freq, t);
    osc1.detune.setValueAtTime(-vp.detune, t);

    const osc2 = ctx.createOscillator();
    osc2.type = vp.o2;
    osc2.frequency.setValueAtTime(freq * vp.m2, t);
    osc2.detune.setValueAtTime(vp.detune, t);
    const g2 = ctx.createGain();
    g2.gain.value = vp.g2;

    const osc3 = ctx.createOscillator();
    osc3.type = vp.o3;
    osc3.frequency.setValueAtTime(freq * vp.m3, t);
    const g3 = ctx.createGain();
    g3.gain.value = vp.g3;

    // Optional filtered noise hammer/pluck transient
    if (vp.noise > 0) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuf;
      const nFilter = ctx.createBiquadFilter();
      nFilter.type = 'bandpass';
      nFilter.frequency.value = Math.min(6000, freq * 3.5 + 800);
      nFilter.Q.value = 1.2;
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(vp.noise * vel * volume, t);
      nGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.025);
      noise.connect(nFilter);
      nFilter.connect(nGain);
      nGain.connect(this.master);
      noise.start(t);
    }

    osc1.connect(filter);
    osc2.connect(g2);
    g2.connect(filter);
    osc3.connect(g3);
    g3.connect(filter);

    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), t);

    filter.connect(env);
    env.connect(panner);
    panner.connect(this.master);

    osc1.start(t);
    osc2.start(t);
    osc3.start(t);

    const voice = {
      pitch,
      channel,
      osc1,
      osc2,
      osc3,
      env,
      t0: t,
      attackTime,
      settleTime,
      peakGain,
      settleGain,
      endGain,
      decayTime,
      released: false,
      releaseTime: t + attackTime + settleTime + decayTime + 0.1
    };
    this.voices.push(voice);

    if (duration != null) {
      this.scheduleRelease(voice, t + duration);
    }
    return voice;
  }

  _envValueAt(v, t) {
    const dt = t - v.t0;
    if (dt <= 0) return 0.0001;
    if (dt < v.attackTime) {
      return Math.max(0.0001, v.peakGain * (dt / v.attackTime));
    }
    const afterAtk = dt - v.attackTime;
    if (afterAtk < v.settleTime) {
      return v.peakGain * Math.pow(v.settleGain / v.peakGain, afterAtk / v.settleTime);
    }
    const afterSettle = afterAtk - v.settleTime;
    if (afterSettle < v.decayTime) {
      return v.settleGain * Math.pow(v.endGain / v.settleGain, afterSettle / v.decayTime);
    }
    return v.endGain;
  }

  scheduleRelease(voice, when) {
    if (!voice || voice.released) return;
    const ctx = this.ctx;
    const t = Math.max(ctx.currentTime, when);

    const sustained = this.pedalMode === 'hold' || (this.pedalMode === 'auto' && this.sustainByChannel.get(voice.channel));
    if (sustained) {
      voice.pendingRelease = true;
      this.sustainedVoices.add(voice);
      return;
    }

    const rel = Math.max(0.03, this.releaseTime);
    voice.released = true;
    voice.releaseTime = t + rel + 0.03;
    try {
      const valAtT = Math.max(0.0001, this._envValueAt(voice, t));
      voice.env.gain.cancelScheduledValues(t);
      voice.env.gain.setValueAtTime(valAtT, t);
      voice.env.gain.exponentialRampToValueAtTime(0.0001, t + rel);
      voice.osc1.stop(t + rel + 0.02);
      voice.osc2.stop(t + rel + 0.02);
      voice.osc3.stop(t + rel + 0.02);
    } catch (_) {}
    setTimeout(() => {
      const idx = this.voices.indexOf(voice);
      if (idx !== -1) this.voices.splice(idx, 1);
    }, Math.max(0, (t + rel + 0.04 - ctx.currentTime) * 1000));
  }

  setPedalMode(mode) {
    this.pedalMode = mode;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (mode !== 'hold') {
      for (const v of Array.from(this.sustainedVoices)) {
        if (mode === 'off' || !this.sustainByChannel.get(v.channel)) {
          this.sustainedVoices.delete(v);
          this.scheduleRelease(v, t);
        }
      }
    }
  }

  setSustain(channel, down, when) {
    const ctx = this.ensureContext();
    const t = Math.max(ctx.currentTime, when);
    this.sustainByChannel.set(channel, down);
    if (!down && this.pedalMode !== 'hold') {
      for (const v of Array.from(this.sustainedVoices)) {
        if (v.channel === channel) {
          this.sustainedVoices.delete(v);
          this.scheduleRelease(v, t);
        }
      }
    }
  }

  _forceStopVoice(voice, t) {
    if (!voice) return;
    voice.released = true;
    this.sustainedVoices.delete(voice);
    try {
      voice.env.gain.cancelScheduledValues(t);
      voice.env.gain.setValueAtTime(Math.max(0.0001, voice.env.gain.value), t);
      voice.env.gain.exponentialRampToValueAtTime(0.0001, t + 0.02);
      voice.osc1.stop(t + 0.03);
      voice.osc2.stop(t + 0.03);
      voice.osc3.stop(t + 0.03);
    } catch (_) {}
  }

  stopAll() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (const v of this.voices) {
      this._forceStopVoice(v, t);
    }
    this.voices = [];
    this.sustainedVoices.clear();
    this.sustainByChannel.clear();
  }

  playMetronomeClick(downbeat, when) {
    const ctx = this.ensureContext();
    const t = Math.max(ctx.currentTime, when);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(downbeat ? 1320 : 880, t);
    g.gain.setValueAtTime(downbeat ? 0.22 : 0.13, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
    osc.connect(g);
    g.connect(this.compressor);
    osc.start(t);
    osc.stop(t + 0.05);
  }
}

