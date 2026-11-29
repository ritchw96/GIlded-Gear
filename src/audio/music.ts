import { audio, buses, midiHz, onAudioReady } from './engine';

/**
 * A small generative score. Each mood has a tempo, a chord progression and a voice for each beat;
 * melodies are made up phrase by phrase from the chord tones, then repeated with variations, so the music
 * never quite loops but always sounds like itself.
 */
export type Mood = 'title' | 'shop' | 'delve' | 'raid' | 'fair';

interface Chord {
  /** Root, as semitones above the key. */
  root: number;
  /** Chord tones, semitones above the chord root. */
  tones: number[];
}

interface MoodDef {
  bpm: number;
  beats: number;
  /** Steps per beat (2 = quavers). */
  sub: number;
  key: number;
  scale: number[];
  progression: Chord[];
  /** Schedules everything for one step. */
  step(v: Voices, s: StepInfo): void;
}

interface StepInfo {
  t: number;
  /** Step within the bar. */
  i: number;
  bar: number;
  chord: Chord;
  key: number;
  stepDur: number;
  melody: (number | null)[];
}

const MAJ = [0, 2, 4, 5, 7, 9, 11];
const MIN = [0, 2, 3, 5, 7, 8, 10];
const I = { root: 0, tones: [0, 4, 7] }, ii = { root: 2, tones: [0, 3, 7] }, iii = { root: 4, tones: [0, 3, 7] };
const IV = { root: 5, tones: [0, 4, 7] }, V = { root: 7, tones: [0, 4, 7, 10] }, vi = { root: 9, tones: [0, 3, 7] };
const i_ = { root: 0, tones: [0, 3, 7] }, VI = { root: 8, tones: [0, 4, 7] }, VII = { root: 10, tones: [0, 4, 7] }, iv = { root: 5, tones: [0, 3, 7] };

class Voices {
  constructor(private out: GainNode) {}

  private env(t: number, dur: number, vol: number, attack = 0.005): GainNode {
    const ac = audio()!;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(this.out);
    return g;
  }

  /** A music-box tine: a sine with a quiet, bright overtone. */
  box(m: number, t: number, dur = 1.2, vol = 0.18): void {
    const ac = audio()!;
    const g = this.env(t, dur, vol, 0.003);
    for (const [r, v] of [[1, 1], [4.01, 0.12], [2, 0.18]] as const) {
      const o = ac.createOscillator();
      const gg = ac.createGain();
      gg.gain.value = v;
      o.frequency.value = midiHz(m) * r;
      o.connect(gg).connect(g);
      o.start(t);
      o.stop(t + dur + 0.05);
    }
  }

  pluck(m: number, t: number, dur: number, vol = 0.2, type: OscillatorType = 'triangle', cutoff = 1400): void {
    const ac = audio()!;
    const g = this.env(t, dur, vol, 0.004);
    const f = ac.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(cutoff, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(120, cutoff * 0.3), t + dur);
    f.connect(g);
    const o = ac.createOscillator();
    o.type = type;
    o.frequency.value = midiHz(m);
    o.connect(f);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  pad(ms: number[], t: number, dur: number, vol = 0.05, cutoff = 900): void {
    const ac = audio()!;
    const g = this.env(t, dur, vol, Math.min(0.6, dur * 0.3));
    const f = ac.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = cutoff;
    f.connect(g);
    for (const m of ms) {
      for (const d of [-7, 7]) {
        const o = ac.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = midiHz(m);
        o.detune.value = d;
        o.connect(f);
        o.start(t);
        o.stop(t + dur + 0.05);
      }
    }
  }

  kick(t: number, vol = 0.5): void {
    const ac = audio()!;
    const g = this.env(t, 0.3, vol, 0.002);
    const o = ac.createOscillator();
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.2);
    o.connect(g);
    o.start(t);
    o.stop(t + 0.35);
  }

  hat(t: number, vol = 0.05, dur = 0.04, freq = 7000): void {
    const ac = audio()!;
    const src = ac.createBufferSource();
    src.buffer = buses().noise;
    const f = ac.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = freq;
    src.connect(f).connect(this.env(t, dur, vol, 0.002));
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.05);
  }

  snare(t: number, vol = 0.18): void {
    this.hat(t, vol, 0.16, 1500);
    this.pluck(50, t, 0.08, vol * 0.5, 'triangle', 800);
  }
}

/** Builds a melody for one bar: chord tones on strong steps, passing notes between, with rests. */
function phrase(def: MoodDef, chord: Chord, density: number, low: number): (number | null)[] {
  const n = def.beats * def.sub;
  const out: (number | null)[] = [];
  let prev = low + 7;
  for (let i = 0; i < n; i++) {
    const strong = i % def.sub === 0;
    if (Math.random() > (strong ? density + 0.25 : density)) {
      out.push(null);
      continue;
    }
    let m: number;
    if (strong) {
      const tone = chord.tones[Math.floor(Math.random() * chord.tones.length)];
      m = low + ((chord.root + tone) % 12);
      if (Math.abs(m + 12 - prev) < Math.abs(m - prev)) m += 12;
    } else {
      const deg = def.scale.map((s) => low + s).concat(def.scale.map((s) => low + 12 + s));
      const near = deg.filter((d) => Math.abs(d - prev) <= 4 && d !== prev);
      m = near[Math.floor(Math.random() * near.length)] ?? prev;
    }
    out.push(m);
    prev = m;
  }
  return out;
}

const MOODS: Record<Mood, MoodDef> = {
  // A music-box waltz for the shop.
  shop: {
    bpm: 92, beats: 3, sub: 2, key: 62, scale: MAJ, progression: [I, vi, IV, V, I, iii, ii, V],
    step(v, s) {
      const root = s.key - 24 + s.chord.root;
      if (s.i === 0) v.pluck(root, s.t, 1.4, 0.22, 'triangle', 700);
      if (s.i === 2 || s.i === 4) for (const tn of s.chord.tones.slice(0, 3)) v.pluck(root + 12 + tn, s.t, 0.5, 0.045, 'triangle', 1600);
      const m = s.melody[s.i];
      if (m !== null) v.box(m, s.t, 1.3, 0.13);
    },
  },
  title: {
    bpm: 76, beats: 3, sub: 2, key: 62, scale: MAJ, progression: [I, IV, vi, V],
    step(v, s) {
      const root = s.key - 24 + s.chord.root;
      if (s.i === 0) {
        v.pluck(root, s.t, 2.2, 0.2, 'triangle', 600);
        v.pad(s.chord.tones.map((tn) => root + 12 + tn), s.t, s.stepDur * 6, 0.025, 700);
      }
      const m = s.melody[s.i];
      if (m !== null) v.box(m, s.t, 1.8, 0.12);
    },
  },
  // Slow, dark and sparse for the Undercroft.
  delve: {
    bpm: 58, beats: 4, sub: 2, key: 50, scale: [0, 2, 3, 5, 7, 9, 10], progression: [i_, i_, VI, VII, i_, iv, VI, VII],
    step(v, s) {
      const root = s.key - 12 + s.chord.root;
      if (s.i === 0) v.pad([root, root + 7, root + 12 + s.chord.tones[1]], s.t, s.stepDur * 8.5, 0.05, 500);
      if (s.i === 0 || s.i === 5) v.pluck(root - 12, s.t, 1.6, 0.16, 'sine', 300);
      const m = s.melody[s.i];
      if (m !== null && Math.random() < 0.55) v.box(m + 12, s.t, 2.6, 0.08);
    },
  },
  // Driving and percussive for the horde.
  raid: {
    bpm: 140, beats: 4, sub: 2, key: 52, scale: MIN, progression: [i_, i_, VI, VII, i_, i_, iv, V],
    step(v, s) {
      const root = s.key - 24 + s.chord.root;
      v.pluck(root + (s.i % 2 ? 12 : 0), s.t, s.stepDur * 0.9, 0.16, 'sawtooth', 900);
      if (s.i === 0 || s.i === 4) v.kick(s.t, 0.45);
      if (s.i === 2 || s.i === 6) v.snare(s.t, 0.16);
      v.hat(s.t, s.i % 2 ? 0.03 : 0.05);
      const m = s.melody[s.i];
      if (m !== null) v.pluck(m + 12, s.t, s.stepDur * 1.6, 0.07, 'square', 2400);
    },
  },
  // A bright oom-pah for the Grand Aether Fair.
  fair: {
    bpm: 118, beats: 4, sub: 2, key: 55, scale: MAJ, progression: [I, IV, V, I, vi, ii, V, I],
    step(v, s) {
      const root = s.key - 24 + s.chord.root;
      if (s.i === 0 || s.i === 4) v.pluck(s.i === 0 ? root : root + 7, s.t, 0.45, 0.22, 'triangle', 600);
      if (s.i === 2 || s.i === 6) for (const tn of s.chord.tones.slice(0, 3)) v.pluck(root + 12 + tn, s.t, 0.25, 0.05, 'square', 1400);
      if (s.i % 2 === 1) v.hat(s.t, 0.025);
      const m = s.melody[s.i];
      if (m !== null) v.box(m, s.t, 0.8, 0.12);
    },
  },
};

const DENSITY: Record<Mood, number> = { title: 0.35, shop: 0.45, delve: 0.3, raid: 0.4, fair: 0.6 };

class Player {
  private gain: GainNode;
  private voices: Voices;
  private next = 0;
  private stepN = 0;
  private motifs: (number | null)[][] = [];

  constructor(public readonly mood: Mood) {
    const ac = audio()!;
    this.gain = ac.createGain();
    this.gain.gain.setValueAtTime(0.0001, ac.currentTime);
    this.gain.gain.exponentialRampToValueAtTime(1, ac.currentTime + 1.5);
    this.gain.connect(buses().music);
    this.voices = new Voices(this.gain);
    this.next = ac.currentTime + 0.1;
  }

  schedule(until: number): void {
    const def = MOODS[this.mood];
    const stepDur = 60 / def.bpm / def.sub;
    const perBar = def.beats * def.sub;
    const ac = audio()!;
    if (this.next < ac.currentTime - 0.1) this.next = ac.currentTime + 0.05;
    while (this.next < until) {
      const bar = Math.floor(this.stepN / perBar);
      const i = this.stepN % perBar;
      const slot = bar % def.progression.length;
      const chord = def.progression[slot];
      // A new phrase every few passes through the progression; otherwise vary the remembered one.
      if (i === 0 && (!this.motifs[slot] || (bar % (def.progression.length * 2) === slot && Math.random() < 0.5))) {
        this.motifs[slot] = phrase(def, chord, DENSITY[this.mood], def.key);
      }
      const melody = this.motifs[slot] ?? [];
      def.step(this.voices, { t: this.next, i, bar, chord, key: def.key, stepDur, melody });
      this.next += stepDur;
      this.stepN++;
    }
  }

  stop(): void {
    const ac = audio();
    if (!ac) return;
    const g = this.gain;
    g.gain.cancelScheduledValues(ac.currentTime);
    g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 1.2);
    setTimeout(() => g.disconnect(), 1600);
  }
}

let wanted: Mood | null = null;
let player: Player | null = null;
let timer: number | undefined;

function tick(): void {
  const ac = audio();
  if (!ac) return;
  if (player?.mood !== wanted) {
    player?.stop();
    player = wanted ? new Player(wanted) : null;
  }
  player?.schedule(ac.currentTime + 0.3);
}

/** Switches the background music (crossfading), or stops it with null. Safe to call every scene start. */
export function playMusic(mood: Mood | null): void {
  wanted = mood;
  if (timer === undefined) {
    timer = window.setInterval(tick, 60);
    onAudioReady(tick);
  }
  tick();
}
