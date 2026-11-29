/**
 * The shared Web Audio graph: one context, a master gain, and separate buses for music and effects.
 * Everything is synthesised in code (no audio files). The context is created lazily and unlocked on the
 * first tap or key press, as browsers require.
 */

const PREFS_KEY = 'gilded-gear-audio';

interface Prefs {
  /** Volumes, 0..1. */
  music: number;
  sfx: number;
  muted: boolean;
}

const MUSIC_BASE = 0.4;
const SFX_BASE = 0.875;
const DEFAULTS: Prefs = { music: 0.8, sfx: 0.8, muted: false };

let ctx: AudioContext | null = null;
let master: GainNode;
let musicBus: GainNode;
let sfxBus: GainNode;
let noiseBuf: AudioBuffer;
let prefs: Prefs = loadPrefs();
const listeners = new Set<() => void>();

function loadPrefs(): Prefs {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}') as Record<string, unknown>;
    // Older saves stored on/off switches.
    if (typeof p.music === 'boolean') return { ...DEFAULTS, muted: !p.music && !p.sfx };
    const num = (v: unknown, d: number) => (typeof v === 'number' && v >= 0 && v <= 1 ? v : d);
    return { music: num(p.music, DEFAULTS.music), sfx: num(p.sfx, DEFAULTS.sfx), muted: p.muted === true };
  } catch {
    return { ...DEFAULTS };
  }
}

const musicLevel = () => (prefs.muted ? 0 : prefs.music * MUSIC_BASE);
const sfxLevel = () => (prefs.muted ? 0 : prefs.sfx * SFX_BASE);

function savePrefs(): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    /* storage unavailable */
  }
}

/** Returns the audio context once it exists and is running (null before the first user gesture). */
export function audio(): AudioContext | null {
  return ctx && ctx.state === 'running' ? ctx : null;
}

export function buses(): { music: GainNode; sfx: GainNode; noise: AudioBuffer } {
  return { music: musicBus, sfx: sfxBus, noise: noiseBuf };
}

function create(): void {
  if (ctx) return;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.8;
  // A gentle compressor keeps stacked effects from clipping.
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.ratio.value = 4;
  master.connect(comp).connect(ctx.destination);
  musicBus = ctx.createGain();
  musicBus.gain.value = musicLevel();
  musicBus.connect(master);
  sfxBus = ctx.createGain();
  sfxBus.gain.value = sfxLevel();
  sfxBus.connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}

/** Hooks the first user gesture to create/resume the context. Call once at startup. */
export function initAudio(): void {
  const unlock = () => {
    create();
    void ctx?.resume().then(() => listeners.forEach((f) => f()));
  };
  for (const ev of ['pointerdown', 'keydown', 'touchend']) window.addEventListener(ev, unlock, { capture: true });
  // Silence everything while the app is in the background (mobile shells, hidden tabs).
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) void ctx.suspend();
    else void ctx.resume();
  });
  window.addEventListener('keydown', (e) => {
    if (typingIn(e)) return;
    if (e.key === 'm' || e.key === 'M') toggleAll();
  });
}

/** Called whenever the context becomes ready (so music can start). */
export function onAudioReady(f: () => void): void {
  listeners.add(f);
}

export function audioPrefs(): Readonly<Prefs> {
  return prefs;
}

export function setPrefs(p: Partial<Prefs>): void {
  prefs = { ...prefs, ...p };
  savePrefs();
  if (!ctx) return;
  const t = ctx.currentTime;
  musicBus.gain.setTargetAtTime(musicLevel(), t, 0.1);
  sfxBus.gain.setTargetAtTime(sfxLevel(), t, 0.05);
}

/** Mutes or unmutes everything. Returns true if sound is now on. */
export function toggleAll(): boolean {
  setPrefs({ muted: !prefs.muted });
  return !prefs.muted;
}

/** True when a key press is going into a text field (so M doesn't mute while typing). */
export function typingIn(e: KeyboardEvent): boolean {
  const t = e.target as HTMLElement | null;
  return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
}

export const midiHz = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);
