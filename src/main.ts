import { device } from "@shared/device";
import { loadValues, type SettingsValues } from "@shared/settings";
import { generateXpm2 } from "@busy-app/busy-lib";
import manifest from "./appmeta/manifest.json";
import { LANGS, tr, keyName, titleOf, type Lang } from "./texts";
import { pixGrid } from "./pixfont";
import { STYLES, compose, surpriseStyle, cuckooCount, noteFile, CUCKOO_FILE, CUCKOO_EVERY_MS, type Melody, type Style } from "./music";

/*
 * Cuckoo Composer: a cuckoo clock that composes a new melody every hour.
 *
 * - On the hour, the bar plays that hour's melody on a music box, then the cuckoo calls the hour (3 calls at 3 o'clock).
 * - Each melody is made from the day, the hour and the style: the same on every bar, never twice the same. It has a
 *   title ("Silver Harbor"), a key ("D major") and a piano roll that lights up note by note as it plays.
 * - The wheel browses the hours before and after (yesterday's, tomorrow's...); START plays the one shown; OK keeps
 *   it in the saved melodies; holding OK opens them. The hourly chime can play the saved ones in turn.
 * - Settings: language, style (or a surprise each hour), chime every hour or half hour or off, the cuckoo's count,
 *   quiet hours at night, 12 or 24-hour clock.
 *
 * Sound: the BUSY Bar plays one .snd at a time (a new one cuts the one playing), so a melody is one note file after
 * another, like a music box's comb. Requests are capped (two on their way at most): each takes memory on the bar.
 */

const APP = manifest.id;
const STORE_KEY = "cuckoo_state";
const MIN = 60000;
const HOUR = 60 * MIN;
const TIME_CHECK_MS = 10 * MIN;
const SETTINGS_MS = 30000; // the settings are read again this often (changed in the app, on the phone)
const MAX_FAVS = 24;
const MAX_IN_FLIGHT = 4; // a slow bar answers a sound in up to ~1 s: 4 on their way keeps every note of a melody
const BROWSE_LIMIT = 24 * 366; // hours the wheel can go from now, either way

type Fav = { d: number; h: number; s: Style };
type Play = { mel: Melody | null; idx: number; calls: number; call: number; phase: "melody" | "cuckoo"; lastAt: number };

const state = {
  lang: "en" as Lang,
  style: "surprise" as Style | "surprise",
  chime: "hour" as "hour" | "half" | "off",
  cuckoo: true,
  quiet: "22-7",
  source: "new" as "new" | "saved",
  h24: true,
  view: 0, // hours from now of the melody shown (0: this hour)
  favMode: false, // the saved melodies are shown instead of the hours
  favCursor: 0,
  favs: [] as Fav[],
  favTurn: 0, // the next saved melody the chime plays
  playing: null as Play | null,
  off: NaN, // the bar's offset from UTC, minutes
  soundFailed: false,
};

const t = (key: string) => tr(key, state.lang);

// --- Time ---------------------------------------------------------------------------------------------------------------
function offsetOf(stamp: unknown): number | null {
  if (typeof stamp !== "string") return null;
  const m = /(Z|([+-])(\d\d):?(\d\d))$/.exec(stamp.trim());
  if (!m) return null;
  return m[1] === "Z" ? 0 : (m[2] === "-" ? -1 : 1) * (Number(m[3]) * 60 + Number(m[4]));
}
function localNow(): number {
  const off = isNaN(state.off) ? -new Date().getTimezoneOffset() : state.off;
  return Date.now() + off * MIN;
}
/** The local day (since 1970), hour and minute of a moment `hours` from now. */
function timeAt(hours = 0): { day: number; hour: number; minute: number } {
  const ms = localNow() + hours * HOUR;
  const day = Math.floor(ms / 86400000);
  const inDay = ms - day * 86400000;
  return { day, hour: Math.floor(inDay / HOUR), minute: Math.floor((inDay % HOUR) / MIN) };
}
function hhmm(hour: number, minute: number): string {
  const mm = String(minute).padStart(2, "0");
  if (state.h24) return `${String(hour).padStart(2, "0")}:${mm}`;
  const h = hour % 12 || 12;
  return `${h}:${mm}${hour < 12 ? "am" : "pm"}`;
}
/** A day as the bar's language writes it short: "Dec 1" (en), "1/12" (others). */
function dateText(day: number): string {
  const d = new Date(day * 86400000);
  const dd = d.getUTCDate(), mm = d.getUTCMonth() + 1;
  if (state.lang === "en") return `${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][mm - 1]} ${dd}`;
  return `${dd}/${mm}`;
}
/** Quiet hours: no chime from the first hour to the second (22-7: from 22:00 to 6:59). */
function isQuiet(hour: number): boolean {
  const m = /^(\d+)-(\d+)$/.exec(state.quiet);
  if (!m) return false;
  const a = Number(m[1]), b = Number(m[2]);
  return a <= b ? hour >= a && hour < b : hour >= a || hour < b;
}

// --- Melodies -----------------------------------------------------------------------------------------------------------
function styleAt(day: number, hour: number): Style {
  return state.style === "surprise" ? surpriseStyle(day, hour) : state.style;
}
let melCache: Melody[] = [];
function melodyOf(day: number, hour: number, style: Style): Melody {
  const hit = melCache.find((m) => m.day === day && m.hour === hour && m.style === style);
  if (hit) return hit;
  const m = compose(day, hour, style);
  melCache = [m, ...melCache].slice(0, 3);
  return m;
}
/** The melody on screen: the saved one under the cursor, the one playing, or the hour shown. */
function shownMelody(): Melody {
  if (state.playing && state.playing.mel) return state.playing.mel;
  if (state.favMode && state.favs.length) {
    const f = state.favs[Math.min(state.favCursor, state.favs.length - 1)];
    return melodyOf(f.d, f.h, f.s);
  }
  const c = timeAt(state.view);
  return melodyOf(c.day, c.hour, styleAt(c.day, c.hour));
}
const favIndex = (m: Melody) => state.favs.findIndex((f) => f.d === m.day && f.h === m.hour && f.s === m.style);
function toggleFav(m: Melody): void {
  const i = favIndex(m);
  if (i >= 0) {
    state.favs.splice(i, 1);
    if (state.favCursor >= state.favs.length) state.favCursor = Math.max(0, state.favs.length - 1);
  } else {
    state.favs.push({ d: m.day, h: m.hour, s: m.style });
    if (state.favs.length > MAX_FAVS) state.favs.shift();
  }
  save();
}

// --- Sound --------------------------------------------------------------------------------------------------------------
let playToken = 0;
let lastPlay = -Infinity;
let inFlight = 0;
// Timers of notes still to play. A timer leaves the list when it fires: the bar logs an error for clearing one twice.
const timers: ReturnType<typeof setTimeout>[] = [];
function later(fn: () => void, ms: number): void {
  const id = setTimeout(() => {
    const i = timers.indexOf(id);
    if (i >= 0) timers.splice(i, 1);
    fn();
  }, ms);
  timers.push(id);
}
function stopTimers(): void {
  playToken++;
  while (timers.length) clearTimeout(timers.pop() as ReturnType<typeof setTimeout>);
}
/** Sends one sound, unless four are already on their way (then this note is skipped: each request takes memory). */
function sendSound(path: string): void {
  if (stopped || inFlight >= MAX_IN_FLIGHT) return;
  inFlight++;
  let call: Promise<unknown>;
  try {
    lastPlay = Date.now();
    call = device.AudioPlay({ application_name: APP, path } as never);
  } catch (e) {
    call = Promise.reject(e);
  }
  // a request that never answers frees its place after 3 s
  let done = false;
  const free = () => {
    if (!done) {
      done = true;
      inFlight = Math.max(0, inFlight - 1);
    }
  };
  setTimeout(free, 3000);
  Promise.resolve(call)
    .then(
      () => {
        if (state.soundFailed) {
          state.soundFailed = false;
          redraw();
        }
      },
      (e: unknown) => {
        report(e);
        state.soundFailed = true;
        redraw();
      },
    )
    .then(free);
}
function stop(): void {
  stopTimers();
  state.playing = null;
}
/** Plays a melody (or none), then the cuckoo `calls` times. */
function play(mel: Melody | null, calls: number): void {
  stopTimers();
  const token = playToken;
  const last = mel ? mel.notes[mel.notes.length - 1] : null;
  // when the last note starts: after it, START plays the melody again instead of stopping a ringing note
  const p: Play = { mel, idx: -1, calls, call: 0, phase: mel ? "melody" : "cuckoo", lastAt: Date.now() + (mel && last ? last.s * mel.unitMs : 0) };
  state.playing = p;
  let end = 0;
  if (mel) {
    mel.notes.forEach((n, i) => {
      later(() => {
        if (token !== playToken) return;
        p.idx = i;
        sendSound(noteFile(n.p));
        redraw();
      }, n.s * mel.unitMs);
    });
    end = mel.units * mel.unitMs + 500;
  }
  for (let k = 0; k < calls; k++) {
    later(() => {
      if (token !== playToken) return;
      p.phase = "cuckoo";
      p.call = k + 1;
      sendSound(CUCKOO_FILE);
      redraw();
    }, end + k * CUCKOO_EVERY_MS);
  }
  later(() => {
    if (token !== playToken) return;
    state.playing = null;
    redraw();
  }, end + (calls ? (calls - 1) * CUCKOO_EVERY_MS + 1000 : 0) + 200);
  redraw();
}

// --- The chime ----------------------------------------------------------------------------------------------------------
let lastMinute = "";
let lastChime = "";
/** Every second: a new minute redraws the clock; on the hour (and half hour) the chime plays. */
function tick(): void {
  const c = timeAt();
  const key = `${c.day}-${c.hour}-${c.minute}`;
  if (key === lastMinute) return;
  lastMinute = key;
  if (key !== lastChime && state.chime !== "off" && !isQuiet(c.hour) && (c.minute === 0 || (c.minute === 30 && state.chime === "half"))) {
    lastChime = key;
    if (c.minute === 30) play(null, 1);
    else {
      state.view = 0;
      state.favMode = false;
      let mel: Melody;
      if (state.source === "saved" && state.favs.length) {
        const f = state.favs[state.favTurn % state.favs.length];
        state.favTurn = (state.favTurn + 1) % state.favs.length;
        save();
        mel = melodyOf(f.d, f.h, f.s);
      } else mel = melodyOf(c.day, c.hour, styleAt(c.day, c.hour));
      play(mel, state.cuckoo ? cuckooCount(c.hour) : 0);
    }
  }
  redraw();
}
/** The next time the chime will play, as "15:00", or why it will not. */
/** The next time the chime will play, as "15:00", or "" when it will not (off). */
function nextChime(): string {
  if (state.chime === "off") return "";
  const c = timeAt();
  const slot = Math.floor(c.minute / 30) * 30; // the half hour we are in
  for (let k = 1; k <= 48; k++) {
    const at = timeAt((slot + k * 30 - c.minute) / 60);
    const minute = at.minute < 30 ? 0 : 30;
    if (minute === 30 && state.chime !== "half") continue;
    if (!isQuiet(at.hour)) return hhmm(at.hour, minute);
  }
  return "";
}

// --- Settings -----------------------------------------------------------------------------------------------------------
function applySettings(v: SettingsValues | null): void {
  if (!v) return;
  if (typeof v.language === "string" && (LANGS as readonly string[]).includes(v.language)) state.lang = v.language as Lang;
  if (v.style === "surprise" || (STYLES as readonly unknown[]).includes(v.style)) state.style = v.style as Style | "surprise";
  if (v.chime === "hour" || v.chime === "half" || v.chime === "off") state.chime = v.chime;
  if (typeof v.cuckoo === "boolean") state.cuckoo = v.cuckoo;
  if (v.quiet === "none" || v.quiet === "22-7" || v.quiet === "21-8" || v.quiet === "23-9" || v.quiet === "20-8") state.quiet = v.quiet;
  if (v.source === "new" || v.source === "saved") state.source = v.source;
  if (v.clock === "24" || v.clock === "12") state.h24 = v.clock === "24";
}

// --- Storage ------------------------------------------------------------------------------------------------------------
function save(): void {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({ favs: state.favs, turn: state.favTurn }));
  } catch {
    // the saved melodies would be lost at the next launch
  }
}
function restore(): void {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(STORE_KEY);
    if (raw === null) return;
    const d = JSON.parse(raw) as { favs?: unknown; turn?: unknown };
    const favs: Fav[] = [];
    if (Array.isArray(d.favs)) {
      for (const f of d.favs as Array<Record<string, unknown>>) {
        if (!f || typeof f !== "object") continue;
        const ok = Number.isInteger(f.d) && (f.d as number) >= 0 && (f.d as number) < 1e6 && Number.isInteger(f.h) && (f.h as number) >= 0 && (f.h as number) < 24;
        if (ok && (STYLES as readonly unknown[]).includes(f.s) && !favs.some((g) => g.d === f.d && g.h === f.h && g.s === f.s)) favs.push({ d: f.d as number, h: f.h as number, s: f.s as Style });
      }
    }
    state.favs = favs.slice(-MAX_FAVS);
    state.favTurn = Number.isInteger(d.turn) && (d.turn as number) >= 0 ? (d.turn as number) % Math.max(1, state.favs.length) : 0;
    save(); // a damaged save is written back clean at once
  } catch {
    if (raw !== null) save();
  }
}

// --- Drawing ------------------------------------------------------------------------------------------------------------
type El = Record<string, unknown> & { id: string };
const WHITE = "#FFFFFFFF";
const DIM = "#9A9A9AFF";
const FAINT = "#4A4A4AFF";
const RED = "#FF453AFF";
const GOLD = "#FFD60AFF";
const STYLE_COLOR: Record<Style, string> = { calm: "#64D2FFFF", happy: "#FFD60AFF", mysterious: "#BF5AF2FF", dreamy: "#FF6482FF" };
const B = "back";
const CX = 74; // the back's centre (the status bar takes the right 12 px)

/** About how many pixels a text takes in the bar's fonts: errs on the wide side. */
function pxWidth(s: string, font: string): number {
  if (font === "tiny") return s.length * 4;
  const k = font === "small" ? 1 : font === "large" ? 1.55 : font === "bold" ? 1.5 : 1.4;
  let w = 0;
  for (const ch of s) {
    if (ch === "M" || ch === "W" || ch === "m" || ch === "w") w += 6.5;
    else if ("iljI.,:;!'|".includes(ch)) w += 2.5;
    else if (ch === " ") w += 3;
    else if (ch >= "A" && ch <= "Z") w += 5.5;
    else if (ch >= "0" && ch <= "9") w += 5;
    else w += 4.5;
  }
  return Math.ceil(w * k);
}
function text(id: string, s: string, font: string, color: string, x: number, y: number, align = "top_left", room = 0, display = "front"): El {
  const e: El = { id, type: "text", text: s || " ", font, color, x, y, align, display };
  if (room > 0 && pxWidth(e.text as string, font) > room) {
    e.width = room;
    e.scroll_rate = 600;
    e.scroll_start_delay = 1500;
    e.scroll_repeat_delay = 2000;
    if (align === "top_mid") e.x = x - Math.floor(room / 2);
    if (align === "top_right") e.x = x - room;
    e.align = "top_left";
  }
  return e;
}
const rect = (id: string, x: number, y: number, w: number, h: number, color: string, display = "front"): El => ({
  id, type: "rectangle", x, y, width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)), fill: "solid", fill_colors: [color], border_width: 0, display,
});
const img = (id: string, data: string, x: number, y: number, display = "front"): El => ({ id, type: "xpmbitmap", data, x, y, align: "top_left", display });

// Pictures already made (the heap is small: a few at a time, the oldest dropped first).
const PICS_MAX = 8;
const pics: Record<string, { data: string; w: number }> = {};
const picOrder: string[] = [];
function keepPic(key: string, make: () => { data: string; w: number }): { data: string; w: number } {
  let p = pics[key];
  if (!p) {
    while (picOrder.length >= PICS_MAX) delete pics[picOrder.shift() as string];
    p = pics[key] = make();
    picOrder.push(key);
  }
  return p;
}
/** A title in the pixel font (accents kept), centred on x, cut to `room` pixels. Null for an empty one. */
function nameEl(id: string, s: string, color: string, x: number, y: number, room: number, display = B): El | null {
  const p = keepPic(`${color}:${s}:${room}`, () => {
    const grid = pixGrid(s, 1, room);
    return grid.length ? { data: generateXpm2({ palette: { "#": color.slice(0, 7), ".": "none" }, grid }), w: grid[0].length } : { data: "", w: 0 };
  });
  if (!p.w) return null;
  return img(id, p.data, Math.max(0, x - Math.floor(p.w / 2)), y, display);
}
// A cuckoo-clock house, the cuckoo, a star, a bell (12 x 12, 12 x 12, 7 x 7, 5 x 6).
const ICONS: Record<string, string[]> = {
  house: [".....##.....", "....#..#....", "...#....#...", "..#......#..", ".#........#.", "############", ".#........#.", ".#..####..#.", ".#..#..#..#.", ".#..####..#.", ".#........#.", ".##########."],
  bird: ["............", "......###...", ".....#####..", ".....#.###..", "....######..", "...#######..", "#########...", "..#######...", "...######...", "....####....", ".....#.#....", "....##.##..."],
  star: ["...#...", "...#...", "#######", ".#####.", "..###..", ".##.##.", "#.....#"],
  bell: ["..#..", ".###.", ".###.", ".###.", "#####", "..#.."],
};
/** An icon drawn twice as big (each pixel 2 x 2). */
const icon2 = (name: string, color: string) =>
  keepPic(`i2:${name}:${color}`, () => {
    const grid: string[] = [];
    for (const row of ICONS[name]) {
      const wide = row.replace(/./g, (c) => c + c);
      grid.push(wide, wide);
    }
    return { data: generateXpm2({ palette: { "#": color.slice(0, 7), ".": "none" }, grid }), w: grid[0].length };
  }).data;
const icon = (name: string, color: string) => keepPic(`i:${name}:${color}`, () => ({ data: generateXpm2({ palette: { "#": color.slice(0, 7), ".": "none" }, grid: ICONS[name] }), w: ICONS[name][0].length })).data;
const pushN = (els: El[], e: El | null) => {
  if (e) els.push(e);
};

/** A melody's notes as bars: x by time, y by pitch, the note playing in white. */
function rollEls(els: El[], prefix: string, m: Melody, x0: number, y0: number, w: number, h: number, noteH: number, display: string, playing: number): void {
  const px = Math.max(1, Math.floor(w / m.units));
  const left = x0 + Math.floor((w - px * m.units) / 2);
  let lo = 999, hi = 0;
  for (const n of m.notes) {
    lo = Math.min(lo, n.p);
    hi = Math.max(hi, n.p);
  }
  const span = Math.max(hi - lo, 12);
  const mid = (lo + hi) / 2;
  const color = STYLE_COLOR[m.style];
  m.notes.forEach((n, i) => {
    const y = y0 + Math.round((0.5 - (n.p - mid) / span) * (h - noteH));
    const c = playing < 0 ? color : i === playing ? WHITE : i < playing ? color : FAINT;
    els.push(rect(`${prefix}${i}`, left + n.s * px, Math.max(y0, Math.min(y0 + h - noteH, y)), Math.max(1, n.d * px - 1), noteH, c, display));
  });
}
/** "14:00  Now", "Yesterday 23:00", "Dec 3 08:00"... */
function whenText(m: Melody): string {
  const now = timeAt();
  const at = hhmm(m.hour, 0);
  if (m.day === now.day) return m.hour === now.hour ? `${at}  ${t("now")}` : at;
  if (m.day === now.day - 1) return `${t("yesterday")} ${at}`;
  if (m.day === now.day + 1) return `${t("tomorrow")} ${at}`;
  return `${dateText(m.day)} ${at}`;
}

function frontEls(): El[] {
  const els: El[] = [];
  const p = state.playing;
  if (p && p.phase === "melody" && p.mel) {
    rollEls(els, "f_r", p.mel, 2, 1, 68, 14, 2, "front", p.idx);
    return els;
  }
  if (p && p.phase === "cuckoo") {
    els.push(img("f_icon", icon("bird", GOLD), 2, 2));
    els.push(text("f_t", t("cuckoo"), "small", GOLD, 17, 0, "top_left", 55));
    els.push(text("f_s", p.calls > 1 ? `${p.call}/${p.calls}` : " ", "tiny", DIM, 17, 10, "top_left", 55));
    return els;
  }
  const c = timeAt();
  els.push(img("f_icon", icon("house", WHITE), 2, 2));
  els.push(text("f_t", hhmm(c.hour, c.minute), "bold", WHITE, 17, 0, "top_left", 55));
  // below the time: a bell and when the next chime comes (no words: it fits in every language)
  const next = nextChime();
  if (state.soundFailed) els.push(text("f_s", t("no_sound"), "tiny", RED, 17, 10, "top_left", 55));
  else if (next) {
    els.push(img("f_bell", icon("bell", DIM), 17, 10));
    els.push(text("f_s", next, "tiny", DIM, 24, 10, "top_left", 48));
  } else els.push(text("f_s", t("chime_off"), "tiny", DIM, 17, 10, "top_left", 55));
  return els;
}

function backEls(): El[] {
  const els: El[] = [];
  const p = state.playing;
  if (p && p.phase === "cuckoo") {
    // the cuckoo leans out a little at each call
    els.push(img("b_bird", icon2("bird", GOLD), CX - 12 + (p.call % 2 ? 0 : 3), 2, B));
    els.push(text("b_t", t("cuckoo"), "large", GOLD, CX, 30, "top_mid", 144, B));
    // a dot per call, lit as they come
    const n = p.calls;
    const gap = 9, x0 = CX - Math.floor((n * gap - 3) / 2);
    for (let i = 0; i < n; i++) els.push(rect(`b_d${i}`, x0 + i * gap, 56, 6, 6, i < p.call ? GOLD : FAINT, B));
    return els;
  }
  const m = shownMelody();
  const playingIdx = p && p.mel === m ? p.idx : -1;
  const saved = favIndex(m) >= 0;
  // top line: when (or which saved one), and the star when it is saved
  const head = state.favMode && !p ? `${t("saved")} ${Math.min(state.favCursor, state.favs.length - 1) + 1}/${state.favs.length}  ${whenText(m)}` : whenText(m);
  els.push(text("b_w", head, "tiny", DIM, 2, 1, "top_left", 132, B));
  if (saved) els.push(img("b_star", icon("star", GOLD), 139, 0, B));
  pushN(els, nameEl("b_n", titleOf(m.title, state.lang), WHITE, CX, 10, 144));
  els.push(text("b_k", `${keyName(m.tonic, m.style, state.lang)}  ${t(m.style)}`, "tiny", STYLE_COLOR[m.style], CX, 23, "top_mid", 144, B));
  rollEls(els, "b_r", m, 2, 31, 144, 30, 3, B, playingIdx);
  const hint = state.soundFailed ? t("no_sound") : p ? t("hint_play") : state.view !== 0 || state.favMode ? `${t("hint_away")}  ${t("hint")}` : t("hint");
  els.push(text("b_h", hint, "tiny", state.soundFailed ? RED : FAINT, 2, 70, "top_left", 144, B));
  return els;
}

// --- Display loop: only what changed, one request at a time --------------------------------------------------------------
const shown: Record<string, El> = {};
function same(a: El, b: El): boolean {
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return false;
  for (const k of ka) if (a[k] !== b[k]) return false;
  return true;
}
let drawing = false;
let again = false;
let stopped = false;
let ready = false;

function report(e: unknown): void {
  console.error(String((e as { message?: string })?.message ?? e));
}
async function flush(): Promise<void> {
  if (drawing) {
    again = true;
    return;
  }
  drawing = true;
  try {
    do {
      again = false;
      const els = [...frontEls(), ...backEls()];
      const ids: Record<string, true> = {};
      const changed: El[] = [];
      for (const e of els) {
        ids[e.id] = true;
        const was = shown[e.id];
        if (!was || !same(was, e)) changed.push(e);
      }
      const gone = Object.keys(shown).filter((id) => !ids[id]);
      for (const e of changed) if (shown[e.id] && shown[e.id].type !== e.type) gone.push(e.id);
      if (gone.length) {
        await device.DisplayClear({ application_name: APP, element_ids: gone } as never);
        for (const id of gone) delete shown[id];
      }
      if (stopped) return;
      if (changed.length) {
        await device.DisplayDraw({ application_name: APP, priority: 50, elements: changed as never });
        for (const e of changed) shown[e.id] = e;
      }
    } while (again && !stopped);
  } catch (e) {
    report(e);
    for (const k in shown) delete shown[k];
  } finally {
    drawing = false;
  }
}
const redraw = () => {
  if (!stopped && ready) void flush();
};

async function checkTime(): Promise<void> {
  try {
    const a = (await device.TimeGet()) as { timestamp?: unknown };
    const off = offsetOf(a && a.timestamp);
    if (off !== null && Math.abs(off) <= 14 * 60) state.off = off;
  } catch (e) {
    report(e);
  }
}
async function readSettings(): Promise<void> {
  try {
    applySettings((await loadValues()) as SettingsValues | null);
  } catch (e) {
    report(e);
  }
}

let wheelAt = -Infinity;
let wheelDir = 0;
let wheelPaired = false;

function main(): void {
  restore();
  const intervals: Array<ReturnType<typeof setInterval>> = [];
  let unbind: (() => void) | undefined;
  const quit = () => {
    stopped = true;
    stop();
    while (intervals.length) clearInterval(intervals.pop() as ReturnType<typeof setInterval>);
    if (unbind) unbind();
    unbind = undefined;
    save();
    try {
      // stop a sound still playing (the bar logs a warning for stopping when nothing plays)
      if (Math.abs(Date.now() - lastPlay) < 700) device.AudioStop().catch(() => undefined);
      device.DisplayClear({ application_name: APP }).catch(report);
    } catch (e) {
      report(e);
    }
  };
  const onInput = (event: unknown) => {
    if (!ready) return;
    const ev = (event && typeof event === "object" ? event : {}) as { key?: unknown; action?: unknown; delta?: unknown };
    const key = typeof ev.key === "string" ? ev.key : "";
    const long = key === "ok" && ev.action === "long";
    if (key !== "encoder" && ev.action !== "short" && !long) return;
    const d = typeof ev.delta === "number" && Number.isFinite(ev.delta) && ev.delta !== 0 ? ev.delta : ev.action === "counterclockwise" ? -1 : 1;
    let step = key === "encoder" ? (d > 0 ? 1 : -1) : 0;
    // A mouse wheel on the emulator often turns the knob twice per notch (50 to 270 ms apart): the second step of such
    // a pair is dropped. Slow turns (over 320 ms apart) count every step; a fast spin moves at half speed.
    if (step) {
      const now = Date.now(), gap = now - wheelAt;
      if (step === wheelDir && gap >= 0 && gap <= 320 && !wheelPaired) {
        wheelPaired = true;
        wheelAt = now;
        step = 0;
      } else {
        wheelPaired = false;
        wheelAt = now;
        wheelDir = step;
      }
      if (!step) return;
    }
    if (key === "back") {
      if (state.playing) stop();
      else if (state.favMode) state.favMode = false;
      else if (state.view !== 0) state.view = 0;
      else return quit();
    } else if (long) {
      // the saved melodies, or back to the hours
      stop();
      state.favMode = !state.favMode && state.favs.length > 0;
      state.favCursor = Math.max(0, state.favs.length - 1);
    } else if (key === "start") {
      const p = state.playing;
      const ending = p && p.phase === "melody" && p.calls === 0 && Date.now() >= p.lastAt;
      if (p && !ending) stop();
      else play(shownMelody(), 0);
    } else if (key === "ok") {
      toggleFav(shownMelody());
      if (state.favMode && !state.favs.length) state.favMode = false;
    } else if (step) {
      stop();
      if (state.favMode) state.favCursor = (state.favCursor + step + state.favs.length) % state.favs.length;
      else state.view = Math.max(-BROWSE_LIMIT, Math.min(BROWSE_LIMIT, state.view + step));
    }
    redraw();
  };
  unbind = listen("input", onInput);
  intervals.push(setInterval(() => void checkTime(), TIME_CHECK_MS));
  intervals.push(setInterval(() => void readSettings().then(redraw), SETTINGS_MS));
  Promise.all([readSettings(), checkTime()])
    .then(() => {
      if (stopped) return;
      // the minute the app starts in does not chime (only the next hour)
      const c = timeAt();
      lastMinute = lastChime = `${c.day}-${c.hour}-${c.minute}`;
      intervals.push(setInterval(tick, 1000));
      ready = true;
      redraw();
    })
    .catch(report);
}

main();
