// Cuckoo Composer's music: a melody for every hour of every day, the same on every bar, never twice the same.
// Everything here is plain integer arithmetic on a seed made from the day, the hour and the style, so a melody
// can be found again (to replay it, browse to it or keep it as a favourite) without storing its notes.

export const STYLES = ["calm", "happy", "mysterious", "dreamy"] as const;
export type Style = (typeof STYLES)[number];

/** A note: MIDI pitch, start and length in eighth notes. */
export type Note = { p: number; s: number; d: number };
export type Melody = {
  day: number; // days since 1970 (local)
  hour: number; // 0..23
  style: Style;
  tonic: number; // MIDI
  notes: Note[];
  units: number; // its length in eighth notes
  unitMs: number; // how long an eighth note lasts
  title: [number, number]; // indices of the title's two words (texts.ts makes the words)
};

// The notes the app has: C3 (48) to C6 (84), one music-box file each (tools/make_sounds.py).
export const LOW = 48;
export const HIGH = 84;

const SCALES: Record<Style, number[]> = {
  calm: [0, 2, 4, 7, 9], // major pentatonic: nothing can clash
  happy: [0, 2, 4, 5, 7, 9, 11], // major
  mysterious: [0, 2, 3, 5, 7, 8, 11], // harmonic minor
  dreamy: [0, 2, 4, 6, 7, 9, 11], // lydian
};
const UNIT_MS: Record<Style, number> = { calm: 380, happy: 310, mysterious: 360, dreamy: 400 };
// Keys whose names need no sharp or flat, in the music box's sweet range: C4, D4, F4, G4.
export const TONICS = [60, 62, 65, 67];
// Rhythms of one bar, in eighth notes (8 to a bar). The last bar always ends on a long note.
const BARS = [
  [2, 2, 2, 2],
  [1, 1, 2, 2, 2],
  [2, 1, 1, 2, 2],
  [3, 1, 2, 2],
  [2, 2, 4],
  [1, 1, 1, 1, 2, 2],
  [2, 2, 1, 1, 2],
  [4, 2, 2],
  [2, 1, 1, 4],
];
const ENDINGS = [
  [2, 2, 4],
  [2, 1, 1, 4],
  [4, 4],
  [3, 1, 4],
];
export const TITLE_WORDS = 14; // words of each kind in texts.ts

/** A small, fast generator: the same seed always gives the same numbers. */
export function rng(seed: number): () => number {
  let x = seed >>> 0 || 0x9e3779b9;
  return () => {
    x ^= x << 13;
    x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5;
    x >>>= 0;
    return x / 4294967296;
  };
}
export function seedOf(day: number, hour: number, style: Style): number {
  let h = 2166136261;
  for (const v of [day, hour, STYLES.indexOf(style) + 1]) {
    h ^= v & 0xffff;
    h = Math.imul(h, 16777619) >>> 0;
    h ^= (v >>> 16) & 0xffff;
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}
/** The style of an hour when the setting is "surprise": each hour its own. */
export function surpriseStyle(day: number, hour: number): Style {
  const r = rng(seedOf(day, hour, "calm") ^ 0x51ed27);
  r();
  return STYLES[Math.floor(r() * STYLES.length)];
}

/**
 * The melody of an hour: four bars, A A' B A'' (the second and last answer the first), ending on the tonic.
 * Steps mostly, sometimes a leap; on strong beats it prefers the notes of the tonic chord.
 */
export function compose(day: number, hour: number, style: Style): Melody {
  const r = rng(seedOf(day, hour, style));
  const scale = SCALES[style];
  const n = scale.length;
  const tonic = TONICS[Math.floor(r() * TONICS.length)];
  // scale degree -> pitch (degree 0 = the tonic; negative degrees go below it)
  const pitch = (deg: number) => tonic + 12 * Math.floor(deg / n) + scale[((deg % n) + n) % n];
  const lowDeg = -Math.floor(n / 2), highDeg = Math.floor(n * 1.3); // about a fifth below to a ninth above
  const chordDegs = n === 5 ? [0, 2, 3] : [0, 2, 4]; // 1-3-5 (pentatonic: 1-3-5 are degrees 0, 2, 3)
  const isChord = (deg: number) => chordDegs.includes(((deg % n) + n) % n);
  const clampDeg = (d: number) => Math.max(lowDeg, Math.min(highDeg, d));

  /** A bar's pitches on a rhythm: a walk from `from`, ending near `target` when given. */
  const walk = (rhythm: number[], from: number, target: number | null): number[] => {
    const out: number[] = [];
    let deg = from;
    let pos = 0;
    rhythm.forEach((len, i) => {
      if (i > 0) {
        const x = r();
        let step = x < 0.62 ? (r() < 0.5 ? 1 : -1) : x < 0.85 ? (r() < 0.5 ? 2 : -2) : x < 0.93 ? 0 : r() < 0.5 ? 3 : -3;
        // lean back towards the middle when far from the tonic
        if (deg > n + 1 && step > 0) step = -step;
        if (deg < -1 && step < 0) step = -step;
        deg = clampDeg(deg + step);
        // strong beats (1 and 3 of the bar) prefer a note of the chord
        if (pos % 4 === 0 && !isChord(deg)) deg = clampDeg(deg + (isChord(deg + 1) ? 1 : -1));
      }
      if (target !== null && i === rhythm.length - 1) deg = target;
      out.push(deg);
      pos += len;
    });
    return out;
  };

  const rhythmA = BARS[Math.floor(r() * BARS.length)];
  const rhythmB = BARS[Math.floor(r() * BARS.length)];
  const ending = ENDINGS[Math.floor(r() * ENDINGS.length)];
  const start = r() < 0.5 ? 0 : chordDegs[1 + Math.floor(r() * 2)];
  const dominant = n === 5 ? 3 : 4;
  const a = walk(rhythmA, start, dominant); // ends on the fifth: a question...
  const a2 = walk(rhythmA, start, null); // ...the same start, another ending
  for (let i = 0; i < Math.min(2, a.length); i++) a2[i] = a[i]; // it opens like A
  const b = walk(rhythmB, clampDeg(a[a.length - 1] + (r() < 0.5 ? 1 : 2)), null);
  const endBar = walk(ending, a[0], 0); // ...and the answer: home on the tonic
  for (let i = 0; i < Math.min(ending.length - 1, a.length - 1, 2); i++) endBar[i] = a[i];

  const notes: Note[] = [];
  let s = 0;
  const put = (rhythm: number[], degs: number[]) =>
    rhythm.forEach((len, i) => {
      const p = Math.max(LOW, Math.min(HIGH, pitch(degs[i])));
      notes.push({ p, s, d: len });
      s += len;
    });
  put(rhythmA, a);
  put(rhythmA, a2);
  put(rhythmB, b);
  put(ending, endBar);
  // the title: a different one for each hour of a day (37 has no factor in common with 14 x 14)
  const all = TITLE_WORDS * TITLE_WORDS;
  const k = (seedOf(day, 0, "calm") % all + hour * 37) % all; // the hour's title, whatever the style
  const title: [number, number] = [k % TITLE_WORDS, Math.floor(k / TITLE_WORDS)];
  return { day, hour, style, tonic, notes, units: s, unitMs: UNIT_MS[style], title };
}

/** The cuckoo's call (its two notes in one file, 0.74 s)... */
export const CUCKOO_FILE = "sounds/cuckoo.snd";
export const CUCKOO_EVERY_MS = 1100; // between two calls
/** ...as many times as the hour on a 12-hour dial. */
export const cuckooCount = (hour: number) => hour % 12 || 12;
export const noteFile = (p: number) => `sounds/n${Math.max(LOW, Math.min(HIGH, p))}.snd`;
