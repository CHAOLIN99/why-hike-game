/**
 * All sound is generated with the Web Audio API: no audio files, so nothing to license.
 * Calm ambient music (slow chord pads and sparse bells), nature ambience (wind that grows
 * with altitude, rain, birdsong) and short sound effects.
 *
 * Browsers only allow audio after a user gesture, so start() is called on the first
 * key press or click.
 */

import { save } from '../game/save';

type Sfx = 'step' | 'click' | 'coin' | 'eat' | 'drink' | 'heal' | 'door' | 'rustle' | 'summit';

const MASTER = 0.8;
const midi = (n: number) => 440 * 2 ** ((n - 69) / 12);

// D major, slow: Dmaj9 → Bm7 → Gmaj7 → Asus. Each chord lasts CHORD_S seconds, longer as a session winds down.
const CHORDS = [
  [50, 57, 64, 66],
  [47, 54, 57, 62],
  [43, 50, 54, 59],
  [45, 52, 54, 59],
];
const BELLS = [74, 76, 78, 81, 83, 86]; // D major pentatonic, upper octave
const CHORD_S = 8;

class Sound {
  private ctx?: AudioContext;
  private master!: GainNode;
  private music!: GainNode;
  private sfxBus!: GainNode;
  private wind!: GainNode;
  private windFilter!: BiquadFilterNode;
  private rain!: GainNode;
  private noise!: AudioBuffer;
  private chord = 0;
  /** Seconds per chord: the music slows as the session winds down. */
  private chordS = CHORD_S;
  muted = false;

  start(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : MASTER;
    this.master.connect(ctx.destination);

    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    const reverb = ctx.createConvolver();
    reverb.buffer = this.impulse(3);
    const wet = ctx.createGain();
    wet.gain.value = 0.35;
    reverb.connect(wet).connect(this.master);

    this.music = ctx.createGain();
    this.music.gain.value = 0.2;
    this.music.connect(this.master);
    this.music.connect(reverb);
    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = 0.6;
    this.sfxBus.connect(this.master);
    this.sfxBus.connect(reverb);

    [this.wind, this.windFilter] = this.noiseLoop('bandpass', 400, 0.7);
    // Rain as a soft low hush with scattered drops: high-passed noise sounds like a shower.
    [this.rain] = this.noiseLoop('lowpass', 700, 0.3);
    this.playChord();
  }

  /** Wind-down `k` (0..1): chords stretch from 8 to 12 s and the music grows softer. */
  setWindDown(k: number): void {
    this.chordS = CHORD_S * (1 + 0.5 * k);
    if (this.ctx) this.music.gain.setTargetAtTime(0.2 * (1 - 0.4 * k), this.ctx.currentTime, 2);
  }

  /** Goodnight: everything fades to silence over several seconds, then the audio sleeps. */
  fadeOut(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    this.master.gain.setTargetAtTime(0, ctx.currentTime, 2);
    setTimeout(() => void ctx.suspend(), 10_000);
  }

  setHidden(hidden: boolean): void {
    if (this.ctx) void (hidden ? this.ctx.suspend() : this.ctx.resume());
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx) this.master.gain.setTargetAtTime(muted ? 0 : MASTER, this.ctx.currentTime, 0.1);
  }

  /** Called every frame during a climb: wind rises with altitude, rain when raining, birds down low. */
  setEnvironment(e: { altitudeM: number; rain: boolean; birds: boolean }): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const high = Math.min(1, Math.max(0, (e.altitudeM - 2300) / 1500));
    const gust = 0.5 + 0.5 * Math.sin(t * 0.21) * Math.sin(t * 0.13);
    this.wind.gain.setTargetAtTime((0.03 + high * 0.1) * (0.6 + 0.4 * gust), t, 0.5);
    this.windFilter.frequency.setTargetAtTime(300 + gust * 500, t, 0.5);
    this.rain.gain.setTargetAtTime(e.rain ? 0.05 : 0, t, 0.8);
    if (e.rain && Math.random() < 0.12) this.burst(t, 0.03, 'bandpass', 1800 + Math.random() * 1600, 0.05);
    if (e.birds && Math.random() < 0.004) this.chirp(t);
  }

  /** Stops the climb's ambience (indoors, back at base camp or on the result screen). */
  quiet(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.wind.gain.setTargetAtTime(0, t, 0.5);
    this.rain.gain.setTargetAtTime(0, t, 0.5);
  }

  sfx(name: Sfx): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    switch (name) {
      case 'step':
        this.burst(t, 0.06, 'lowpass', 700 + Math.random() * 300, 0.25);
        break;
      case 'rustle':
        this.burst(t, 0.4, 'bandpass', 1500, 0.15);
        break;
      case 'eat':
        for (let i = 0; i < 3; i++) this.burst(t + i * 0.12, 0.05, 'highpass', 2000, 0.25);
        break;
      case 'drink':
        this.tone(t, 0.18, 320, 0.25, 180);
        this.tone(t + 0.25, 0.18, 300, 0.25, 170);
        break;
      case 'heal':
        this.burst(t, 0.25, 'bandpass', 3000, 0.2, 5000);
        break;
      case 'door':
        this.tone(t, 0.12, 110, 0.5);
        this.tone(t + 0.15, 0.12, 90, 0.5);
        break;
      case 'click':
        this.tone(t, 0.03, 1200, 0.15);
        break;
      case 'coin':
        this.bell(t, 83, 0.3);
        this.bell(t + 0.12, 88, 0.3);
        break;
      case 'summit':
        [74, 78, 81, 86].forEach((n, i) => this.bell(t + i * 0.22, n, 0.4));
        break;
    }
  }

  private playChord(): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime + 0.05;
    for (const n of CHORDS[this.chord]) this.pad(t, midi(n));
    this.chord = (this.chord + 1) % CHORDS.length;
    // One or two bells at unhurried moments within the chord.
    const bells = 1 + Math.floor(Math.random() * 2);
    for (let i = 0; i < bells; i++) this.bell(t + 1.5 + Math.random() * (this.chordS - 3), BELLS[Math.floor(Math.random() * BELLS.length)], 0.12, this.music);
    // Paced by the audio clock, so chords don't pile up while a hidden tab holds back timers.
    setTimeout(() => this.playChord(), Math.max(0, (t + this.chordS - ctx.currentTime) * 1000));
  }

  private pad(t: number, freq: number): void {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1100;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.12, t + 2.5);
    g.gain.setValueAtTime(0.12, t + this.chordS - 1);
    g.gain.linearRampToValueAtTime(0, t + this.chordS + 2);
    for (const detune of [-6, 6]) {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = freq;
      o.detune.value = detune;
      o.connect(lp);
      o.start(t);
      o.stop(t + this.chordS + 2.1);
    }
    lp.connect(g).connect(this.music);
  }

  private bell(t: number, note: number, vol: number, bus: GainNode = this.sfxBus): void {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 2.5);
    for (const [mul, level] of [[1, 1], [2.76, 0.25]]) {
      const o = ctx.createOscillator();
      const og = ctx.createGain();
      o.frequency.value = midi(note) * mul;
      og.gain.value = level;
      o.connect(og).connect(g);
      o.start(t);
      o.stop(t + 2.6);
    }
    g.connect(bus);
  }

  private tone(t: number, dur: number, freq: number, vol: number, endFreq = freq): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.sfxBus);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  /** A short burst of filtered noise; sweeps the filter to endFreq if given. */
  private burst(t: number, dur: number, type: BiquadFilterType, freq: number, vol: number, endFreq = freq): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    f.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.sfxBus);
    src.start(t, Math.random());
    src.stop(t + dur + 0.05);
  }

  private chirp(t: number): void {
    const n = 2 + Math.floor(Math.random() * 3);
    const base = 2800 + Math.random() * 1200;
    for (let i = 0; i < n; i++) this.tone(t + i * 0.11, 0.07, base, 0.06, base * 1.5);
  }

  private noiseLoop(type: BiquadFilterType, freq: number, q: number): [GainNode, BiquadFilterNode] {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.value = 0;
    src.connect(f).connect(g).connect(this.master);
    src.start();
    return [g, f];
  }

  /** A decaying noise impulse: a cheap, soft reverb. */
  private impulse(seconds: number): AudioBuffer {
    const ctx = this.ctx!;
    const len = ctx.sampleRate * seconds;
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
    }
    return buf;
  }
}

export const sound = new Sound();

/** M, or the sound button at base camp: the choice holds for the visit. */
export function toggleSound(): void {
  save.muted = !save.muted;
  sound.setMuted(save.muted);
}
