// Cuckoo Composer's words in five languages. The bar's own fonts have no accents: these texts are plain ASCII, except
// the titles of the melodies, which the app draws with its pixel font (src/pixfont.ts) and which keep theirs.

import type { Style } from "./music";

export const LANGS = ["en", "fr", "es", "de", "it"] as const;
export type Lang = (typeof LANGS)[number];

const T: Record<string, [string, string, string, string, string]> = {
  now: ["Now", "Maintenant", "Ahora", "Jetzt", "Ora"],
  chime_off: ["Chime off", "Sans carillon", "Sin campanada", "Glocke aus", "Senza cucu"],
  cuckoo: ["Cuckoo!", "Coucou !", "Cucu!", "Kuckuck!", "Cucu!"],
  saved: ["Saved", "Gardee", "Guardada", "Gemerkt", "Salvata"],
  favs: ["saved", "gardees", "guardadas", "gemerkt", "salvate"],
  hint: ["START: play  OK: save  Wheel: hours", "START: jouer  OK: garder  Molette: heures", "START: tocar  OK: guardar  Rueda: horas", "START: spielen  OK: merken  Rad: Stunden", "START: suona  OK: salva  Rotella: ore"],
  hint_play: ["START: stop  OK: save", "START: arreter  OK: garder", "START: parar  OK: guardar", "START: stopp  OK: merken", "START: ferma  OK: salva"],
  hint_away: ["BACK: now", "BACK: maintenant", "BACK: ahora", "BACK: jetzt", "BACK: ora"],
  yesterday: ["Yesterday", "Hier", "Ayer", "Gestern", "Ieri"],
  tomorrow: ["Tomorrow", "Demain", "Manana", "Morgen", "Domani"],
  calm: ["Calm", "Calme", "Tranquila", "Ruhig", "Calma"],
  happy: ["Happy", "Joyeuse", "Alegre", "Froehlich", "Allegra"],
  mysterious: ["Mysterious", "Mysterieuse", "Misteriosa", "Geheimnisvoll", "Misteriosa"],
  dreamy: ["Dreamy", "Reveuse", "Sonadora", "Vertraeumt", "Sognante"],
  no_sound: ["No sound: check the volume", "Pas de son : volume ?", "Sin sonido: volumen?", "Kein Ton: Lautstaerke?", "Nessun suono: volume?"],
};

export function tr(key: string, lang: Lang): string {
  const row = T[key];
  if (!row) return key;
  return row[LANGS.indexOf(lang)] || row[0];
}

// --- Keys: "D major", "Re majeur", "D-Dur"... ----------------------------------------------------------------------------
const NOTE_NAMES: Record<Lang, Record<number, string>> = {
  en: { 0: "C", 2: "D", 4: "E", 5: "F", 7: "G", 9: "A", 11: "B" },
  fr: { 0: "Do", 2: "Re", 4: "Mi", 5: "Fa", 7: "Sol", 9: "La", 11: "Si" },
  es: { 0: "Do", 2: "Re", 4: "Mi", 5: "Fa", 7: "Sol", 9: "La", 11: "Si" },
  de: { 0: "C", 2: "D", 4: "E", 5: "F", 7: "G", 9: "A", 11: "H" },
  it: { 0: "Do", 2: "Re", 4: "Mi", 5: "Fa", 7: "Sol", 9: "La", 11: "Si" },
};
// the scale of each style: major (pentatonic or not), harmonic minor, lydian
const MODE_WORDS: Record<Lang, Record<string, string>> = {
  en: { major: "major", minor: "minor", lydian: "lydian" },
  fr: { major: "majeur", minor: "mineur", lydian: "lydien" },
  es: { major: "mayor", minor: "menor", lydian: "lidio" },
  de: { major: "Dur", minor: "Moll", lydian: "lydisch" },
  it: { major: "maggiore", minor: "minore", lydian: "lidio" },
};
export function keyName(tonic: number, style: Style, lang: Lang): string {
  const mode = style === "mysterious" ? "minor" : style === "dreamy" ? "lydian" : "major";
  const name = NOTE_NAMES[lang][tonic % 12] || "?";
  const word = MODE_WORDS[lang][mode];
  if (lang === "de") return mode === "lydian" ? `${name} lydisch` : `${mode === "minor" ? name.toLowerCase() : name}-${word}`;
  return `${name} ${word}`;
}

// --- Titles: an adjective and a noun, agreeing in each language ------------------------------------------------------------
// Fourteen of each (music.ts TITLE_WORDS). Nouns carry their gender (m, f, n); adjectives their forms.
const EN_ADJ = ["Amber", "Quiet", "Silver", "Golden", "Velvet", "Hidden", "Sleepy", "Distant", "Gentle", "Wandering", "Midnight", "Paper", "Blue", "Morning"];
const EN_NOUN = ["Harbor", "Garden", "Lantern", "River", "Window", "Meadow", "Comet", "Orchard", "Lighthouse", "Kite", "Fox", "Island", "Clockwork", "Snowfall"];

const FR_NOUN: Array<[string, "m" | "f"]> = [["Port", "m"], ["Jardin", "m"], ["Lanterne", "f"], ["Rivière", "f"], ["Fenêtre", "f"], ["Prairie", "f"], ["Comète", "f"], ["Verger", "m"], ["Phare", "m"], ["Cerf-volant", "m"], ["Renard", "m"], ["Île", "f"], ["Horloge", "f"], ["Neige", "f"]];
const FR_ADJ: Array<[string, string]> = [["ambré", "ambrée"], ["tranquille", "tranquille"], ["argenté", "argentée"], ["doré", "dorée"], ["de velours", "de velours"], ["caché", "cachée"], ["endormi", "endormie"], ["lointain", "lointaine"], ["doux", "douce"], ["vagabond", "vagabonde"], ["de minuit", "de minuit"], ["de papier", "de papier"], ["bleu", "bleue"], ["du matin", "du matin"]];

const ES_NOUN: Array<[string, "m" | "f"]> = [["Puerto", "m"], ["Jardín", "m"], ["Linterna", "f"], ["Río", "m"], ["Ventana", "f"], ["Pradera", "f"], ["Cometa", "m"], ["Huerto", "m"], ["Faro", "m"], ["Zorro", "m"], ["Isla", "f"], ["Reloj", "m"], ["Nevada", "f"], ["Luna", "f"]];
const ES_ADJ: Array<[string, string]> = [["ámbar", "ámbar"], ["tranquilo", "tranquila"], ["plateado", "plateada"], ["dorado", "dorada"], ["de terciopelo", "de terciopelo"], ["escondido", "escondida"], ["dormido", "dormida"], ["lejano", "lejana"], ["suave", "suave"], ["errante", "errante"], ["de medianoche", "de medianoche"], ["de papel", "de papel"], ["azul", "azul"], ["del alba", "del alba"]];

// German: no article, so strong endings: -er (m), -e (f), -es (n), on the adjective's stem
const DE_NOUN: Array<[string, "m" | "f" | "n"]> = [["Hafen", "m"], ["Garten", "m"], ["Laterne", "f"], ["Fluss", "m"], ["Fenster", "n"], ["Wiese", "f"], ["Komet", "m"], ["Obstgarten", "m"], ["Leuchtturm", "m"], ["Drachen", "m"], ["Fuchs", "m"], ["Insel", "f"], ["Uhrwerk", "n"], ["Schneefall", "m"]];
const DE_ADJ = ["Kupfern", "Still", "Silbern", "Golden", "Samten", "Verborgen", "Schläfrig", "Fern", "Sanft", "Wandernd", "Leis", "Klein", "Blau", "Hell"];
const DE_END = { m: "er", f: "e", n: "es" };

const IT_NOUN: Array<[string, "m" | "f"]> = [["Porto", "m"], ["Giardino", "m"], ["Lanterna", "f"], ["Fiume", "m"], ["Finestra", "f"], ["Prato", "m"], ["Cometa", "f"], ["Frutteto", "m"], ["Faro", "m"], ["Aquilone", "m"], ["Volpe", "f"], ["Isola", "f"], ["Orologio", "m"], ["Nevicata", "f"]];
const IT_ADJ: Array<[string, string]> = [["ambrato", "ambrata"], ["quieto", "quieta"], ["argentato", "argentata"], ["dorato", "dorata"], ["di velluto", "di velluto"], ["nascosto", "nascosta"], ["assopito", "assopita"], ["lontano", "lontana"], ["dolce", "dolce"], ["errante", "errante"], ["di mezzanotte", "di mezzanotte"], ["di carta", "di carta"], ["blu", "blu"], ["del mattino", "del mattino"]];

export function titleOf(words: [number, number], lang: Lang): string {
  const [a, n] = [words[0] % 14, words[1] % 14];
  if (lang === "en") return `${EN_ADJ[a]} ${EN_NOUN[n]}`;
  if (lang === "de") {
    const [noun, g] = DE_NOUN[n];
    return `${DE_ADJ[a]}${DE_END[g]} ${noun}`;
  }
  const [nouns, adjs] = lang === "fr" ? [FR_NOUN, FR_ADJ] : lang === "es" ? [ES_NOUN, ES_ADJ] : [IT_NOUN, IT_ADJ];
  const [noun, g] = nouns[n];
  return `${noun} ${adjs[a][g === "f" ? 1 : 0]}`;
}
