import { audio, buses, midiHz } from './engine';

/** Every sound effect in the game, synthesised on demand. */
export type SfxName =
  | 'click' | 'coin' | 'sell' | 'bell' | 'paper' | 'error' | 'good' | 'ring' | 'thunk' | 'tick'
  | 'gavel' | 'bid' | 'hit' | 'heavy' | 'hurt' | 'block' | 'chest' | 'pick' | 'snap' | 'trap'
  | 'drink' | 'shrine' | 'stairs' | 'levelup' | 'pickup' | 'boss' | 'victory' | 'defeat' | 'fanfare' | 'doom' | 'craft' | 'upgrade';

interface Tone {
  type?: OscillatorType;
  freq: number;
  /** Frequency at the end of the note (a slide). */
  to?: number;
  at?: number;
  dur: number;
  vol?: number;
  attack?: number;
  /** Partial detune in cents. */
  detune?: number;
}

function tone(t0: number, o: Tone): void {
  const ac = audio()!;
  const { sfx } = buses();
  const t = t0 + (o.at ?? 0);
  const osc = ac.createOscillator();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(o.freq, t);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + o.dur);
  if (o.detune) osc.detune.value = o.detune;
  const g = ac.createGain();
  const v = o.vol ?? 0.3;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(v, t + (o.attack ?? 0.005));
  g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
  osc.connect(g).connect(sfx);
  osc.start(t);
  osc.stop(t + o.dur + 0.05);
}

function noise(t0: number, o: { at?: number; dur: number; vol?: number; freq?: number; q?: number; type?: BiquadFilterType; to?: number }): void {
  const ac = audio()!;
  const { sfx, noise: buf } = buses();
  const t = t0 + (o.at ?? 0);
  const src = ac.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  const f = ac.createBiquadFilter();
  f.type = o.type ?? 'bandpass';
  f.frequency.setValueAtTime(o.freq ?? 1200, t);
  if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + o.dur);
  f.Q.value = o.q ?? 1;
  const g = ac.createGain();
  g.gain.setValueAtTime(o.vol ?? 0.3, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
  src.connect(f).connect(g).connect(sfx);
  src.start(t, Math.random() * 0.5);
  src.stop(t + o.dur + 0.05);
}

/** A bright metallic strike: a few inharmonic partials (bells, coins, forks). */
function metal(t0: number, base: number, dur: number, vol = 0.2, at = 0): void {
  for (const [ratio, v] of [[1, 1], [2.76, 0.5], [5.4, 0.25], [8.93, 0.12]] as const) {
    tone(t0, { freq: base * ratio, dur: dur / Math.sqrt(ratio), vol: vol * v, at });
  }
}

const last = new Map<SfxName, number>();

export function sfx(name: SfxName): void {
  const ac = audio();
  if (!ac) return;
  // Don't let rapid repeats (raid hits, ticking) pile up into a roar.
  const now = ac.currentTime;
  if (now - (last.get(name) ?? -1) < 0.035) return;
  last.set(name, now);
  const t = now + 0.005;
  switch (name) {
    case 'click':
      tone(t, { type: 'triangle', freq: 1800, to: 900, dur: 0.05, vol: 0.12 });
      noise(t, { dur: 0.03, freq: 3000, vol: 0.06 });
      break;
    case 'coin':
      metal(t, 1900, 0.35, 0.14);
      metal(t, 2550, 0.45, 0.12, 0.07);
      break;
    case 'sell':
      metal(t, 1900, 0.3, 0.12);
      metal(t, 2550, 0.35, 0.11, 0.06);
      metal(t, 3200, 0.5, 0.1, 0.12);
      break;
    case 'bell':
      metal(t, 1320, 1.1, 0.1);
      metal(t, 1320, 0.9, 0.06, 0.16);
      break;
    case 'paper':
      noise(t, { dur: 0.22, freq: 2500, q: 0.6, vol: 0.12, to: 5000 });
      noise(t, { at: 0.12, dur: 0.18, freq: 3500, q: 0.6, vol: 0.08 });
      break;
    case 'error':
      tone(t, { type: 'square', freq: 220, dur: 0.16, vol: 0.11 });
      tone(t, { type: 'square', freq: 185, dur: 0.24, vol: 0.11, at: 0.12 });
      break;
    case 'good':
      [72, 76, 79].forEach((m, i) => tone(t, { type: 'triangle', freq: midiHz(m), dur: 0.3, vol: 0.14, at: i * 0.07 }));
      break;
    case 'ring':
      tone(t, { freq: 880, dur: 2.4, vol: 0.13, attack: 0.002 });
      tone(t, { freq: 880 * 2.003, dur: 1.2, vol: 0.05 });
      tone(t, { freq: 883, dur: 2.4, vol: 0.06 });
      break;
    case 'thunk':
      tone(t, { type: 'triangle', freq: 180, to: 90, dur: 0.18, vol: 0.22 });
      noise(t, { dur: 0.1, freq: 600, q: 1.5, vol: 0.25 });
      break;
    case 'tick':
      for (let i = 0; i < 8; i++) noise(t, { at: i * 0.16, dur: 0.025, freq: 4200, q: 4, vol: 0.18 });
      break;
    case 'gavel':
      tone(t, { type: 'triangle', freq: 140, to: 70, dur: 0.25, vol: 0.28 });
      noise(t, { dur: 0.08, freq: 1200, q: 1, vol: 0.24 });
      break;
    case 'bid':
      tone(t, { type: 'triangle', freq: 660, dur: 0.08, vol: 0.1 });
      break;
    case 'hit':
      noise(t, { dur: 0.12, freq: 900, q: 0.8, vol: 0.35, to: 300 });
      tone(t, { type: 'square', freq: 160, to: 60, dur: 0.12, vol: 0.12 });
      break;
    case 'heavy':
      noise(t, { dur: 0.3, freq: 600, q: 0.7, vol: 0.45, to: 120 });
      tone(t, { type: 'sawtooth', freq: 110, to: 40, dur: 0.3, vol: 0.18 });
      break;
    case 'hurt':
      tone(t, { type: 'sawtooth', freq: 300, to: 120, dur: 0.22, vol: 0.12 });
      noise(t, { dur: 0.15, freq: 500, vol: 0.2 });
      break;
    case 'block':
      metal(t, 520, 0.35, 0.18);
      noise(t, { dur: 0.06, freq: 2500, vol: 0.2 });
      break;
    case 'chest':
      tone(t, { type: 'sawtooth', freq: 90, to: 140, dur: 0.4, vol: 0.06 });
      noise(t, { dur: 0.35, freq: 400, q: 3, vol: 0.15, to: 900 });
      [76, 79, 84].forEach((m, i) => metal(t, midiHz(m), 0.6, 0.06, 0.3 + i * 0.08));
      break;
    case 'pick':
      noise(t, { dur: 0.03, freq: 5000, q: 6, vol: 0.25 });
      tone(t, { type: 'square', freq: 2400, dur: 0.03, vol: 0.04 });
      break;
    case 'snap':
      noise(t, { dur: 0.08, freq: 3000, q: 2, vol: 0.4 });
      tone(t, { type: 'square', freq: 900, to: 300, dur: 0.08, vol: 0.08 });
      break;
    case 'trap':
      noise(t, { dur: 0.4, freq: 1500, q: 0.5, vol: 0.25, to: 200 });
      metal(t, 300, 0.4, 0.15);
      break;
    case 'drink':
      for (let i = 0; i < 4; i++) tone(t, { freq: 300 + i * 70, to: 600 + i * 90, dur: 0.08, vol: 0.12, at: i * 0.09 });
      break;
    case 'shrine':
      [67, 71, 74, 79, 83].forEach((m, i) => tone(t, { freq: midiHz(m), dur: 1.6, vol: 0.08, at: i * 0.08, attack: 0.05 }));
      break;
    case 'stairs':
      [55, 52, 48, 45].forEach((m, i) => tone(t, { type: 'triangle', freq: midiHz(m), dur: 0.25, vol: 0.12, at: i * 0.14 }));
      break;
    case 'levelup':
      [67, 72, 76, 79, 84].forEach((m, i) => tone(t, { type: 'square', freq: midiHz(m), dur: 0.16, vol: 0.06, at: i * 0.06 }));
      break;
    case 'pickup':
      tone(t, { type: 'triangle', freq: 1200, to: 1800, dur: 0.06, vol: 0.09 });
      break;
    case 'boss':
      tone(t, { type: 'sawtooth', freq: 55, dur: 2.2, vol: 0.2, attack: 0.3 });
      tone(t, { type: 'sawtooth', freq: 58.3, dur: 2.2, vol: 0.15, attack: 0.3 });
      noise(t, { dur: 1.5, freq: 200, q: 0.5, vol: 0.2 });
      break;
    case 'victory':
    case 'fanfare': {
      const seq = name === 'fanfare' ? [60, 64, 67, 72, 67, 72, 76] : [67, 72, 76, 79];
      seq.forEach((m, i) => {
        tone(t, { type: 'square', freq: midiHz(m), dur: 0.22, vol: 0.06, at: i * 0.13 });
        tone(t, { type: 'triangle', freq: midiHz(m - 12), dur: 0.26, vol: 0.12, at: i * 0.13 });
      });
      break;
    }
    case 'defeat':
    case 'doom':
      [62, 61, 58, 55].forEach((m, i) => tone(t, { type: 'triangle', freq: midiHz(m - 12), dur: 0.55, vol: 0.16, at: i * 0.32 }));
      break;
    case 'craft':
      for (let i = 0; i < 3; i++) metal(t, 700 + i * 40, 0.3, 0.12, i * 0.18);
      [72, 79].forEach((m, i) => tone(t, { freq: midiHz(m), dur: 0.6, vol: 0.1, at: 0.6 + i * 0.1 }));
      break;
    case 'upgrade':
      [60, 67, 72, 76].forEach((m, i) => tone(t, { type: 'triangle', freq: midiHz(m), dur: 0.4, vol: 0.12, at: i * 0.08 }));
      metal(t, 2100, 0.6, 0.08, 0.32);
      break;
  }
}
