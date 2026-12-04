"use client";

// Little game sounds, made on the fly with Web Audio: no files, no dependency, nothing to
// download. Off when the person turns sound off (saved on this device).

let ctx: AudioContext | null = null;
const KEY = "movie-club-sound";

export function soundOn(): boolean {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem(KEY) !== "off";
}

export function setSoundOn(on: boolean) {
  window.localStorage.setItem(KEY, on ? "on" : "off");
}

function audio(): AudioContext | null {
  if (typeof window === "undefined" || !soundOn()) return null;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx ??= new AC();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function tone(freq: number, at: number, dur: number, type: OscillatorType = "square", gain = 0.06, slideTo?: number) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + at;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

const semis = (base: number, n: number) => base * 2 ** (n / 12);

/** One star (or half) landing: a coin blip that climbs with each step. */
export function starBlip(step: number) {
  const f = semis(660, step * 2);
  tone(f, 0, 0.07, "square", 0.05);
  tone(f * 1.5, 0.05, 0.09, "square", 0.04);
}

/** The score settles: a fanfare for love, a shrug for middling, a sad trombone for a pan. */
export function scoreFanfare(score: number) {
  if (score >= 4.5) {
    [0, 4, 7, 12, 16].forEach((n, i) => tone(semis(523, n), i * 0.08, 0.18, "square", 0.05));
    tone(semis(523, 24), 0.42, 0.4, "triangle", 0.06);
  } else if (score >= 3.5) {
    [0, 4, 7, 12].forEach((n, i) => tone(semis(523, n), i * 0.08, 0.16, "square", 0.045));
  } else if (score >= 2.5) {
    [0, 5, 7].forEach((n, i) => tone(semis(440, n), i * 0.09, 0.15, "triangle", 0.05));
  } else {
    [0, -1, -2].forEach((n, i) => tone(semis(220, n), i * 0.22, 0.24, "sawtooth", 0.035));
    tone(semis(220, -4), 0.66, 0.5, "sawtooth", 0.035, semis(220, -7));
  }
}

/** A card dropping onto the table in the reveal. */
export function thunk(i = 0) {
  tone(semis(180, i % 5), 0, 0.12, "triangle", 0.09, 90);
}

/** The big number. */
export function tada() {
  [0, 7, 12].forEach((n, i) => tone(semis(392, n), i * 0.07, 0.22, "square", 0.05));
  tone(semis(392, 19), 0.24, 0.5, "triangle", 0.06);
}

/** A light tick for small taps (steppers, toggles). */
export function tick() {
  tone(1200, 0, 0.03, "square", 0.025);
}
