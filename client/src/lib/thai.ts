/**
 * The verses' Latin transliteration (IAST, with the Bengali "ch") in Thai letters, in two styles.
 *
 * Simple (`thaiUnits`) is spelled the way Thai chanting books spell Pali and Sanskrit for reading aloud (นะโม ตัสสะ): the consonants keep
 * their conventional Thai counterparts, every short "a" is written, and no dots (พินทุ) are used.
 *  - open "a" → ะ, "a" before a closing consonant → ั, "ar" before a consonant → รร (ธรรมะ)
 *  - ṁ → ง; ḥ → ห์; a second closing consonant is silenced with ์
 *  - of several consonants between vowels, the first closes the syllable before them
 *
 * Phinthu (`thaiPhinthuUnits`) is the exact, letter-for-letter convention: short "a" is not written,
 * a consonant without a vowel has the dot (ฺ), ṁ → ํ, ḥ → ะ.
 *
 * Thai writes e, o and ai before their consonant, so letters are converted a syllable at a time.
 */

const CONSONANTS: Record<string, string> = {
  chh: "ฉ", kh: "ข", gh: "ฆ", ch: "จ", jh: "ฌ", "ṭh": "ฐ", "ḍh": "ฒ", th: "ถ", dh: "ธ", ph: "ผ", bh: "ภ",
  k: "ก", g: "ค", "ṅ": "ง", c: "จ", j: "ช", "ñ": "ญ", "ṭ": "ฏ", "ḍ": "ฑ", "ṇ": "ณ", t: "ต", d: "ท", n: "น",
  p: "ป", b: "พ", m: "ม", y: "ย", r: "ร", l: "ล", v: "ว", w: "ว", "ś": "ศ", "ṣ": "ษ", s: "ส", h: "ห",
};
/** What is written before and after the consonant; "a" depends on what follows it. */
const VOWELS: Record<string, readonly [string, string]> = {
  ai: ["ไ", ""], au: ["เ", "า"], a: ["", "ะ"], "ā": ["", "า"], i: ["", "ิ"], "ī": ["", "ี"], u: ["", "ุ"], "ū": ["", "ู"],
  "ṛ": ["", "ฤ"], "ṝ": ["", "ฤๅ"], "ḷ": ["", "ฦ"], e: ["เ", ""], o: ["โ", ""],
};
const VOCALIC_LIQUIDS = new Set(["ṛ", "ṝ", "ḷ"]);
const NASAL = /^[ṁṃ\u0310]$/;
const TOKEN = /chh|[kgcjtdpbṭḍ]h|a[iu]|[\s\S]/gi;
/** Consonants a Thai reader takes as one sound, so the vowel sign goes before both. */
const BLEND = /^(?:(?:kh?|gh?|ph?|bh?|th?|dh?|ṭ|ḍ|ś|s)r|(?:kh?|gh?|ph?|b)l|(?:kh?|gh?)v|kṣ)$/;

type Kind = "consonant" | "vowel" | "nasal" | "visarga" | "other";
type Token = { text: string; kind: Kind; start: number; end: number };
/** A stretch of the Latin text and the Thai it becomes; Thai cannot be cut any finer. */
export type ThaiUnit = { start: number; end: number; thai: string };

function tokenize(latin: string): Token[] {
  return Array.from(latin.matchAll(TOKEN), (match) => {
    const text = match[0].toLowerCase();
    const kind: Kind = text in CONSONANTS ? "consonant" : text in VOWELS ? "vowel" : NASAL.test(text) ? "nasal" : text === "ḥ" ? "visarga" : "other";
    return { text, kind, start: match.index, end: match.index + match[0].length };
  });
}

function writeSyllable(onset: string[], vowel: string, coda: Token[]): string {
  const letters = onset.map((sound) => CONSONANTS[sound]);
  const closing = coda.map((token, index) => {
    if (token.kind === "visarga") return "ห์";
    return (token.kind === "nasal" ? "ง" : CONSONANTS[token.text]) + (index > 0 ? "์" : "");
  });
  let [before, after] = VOWELS[vowel];
  if (vowel === "a" && coda.length && coda[0].kind !== "visarga") {
    // "av" keeps ะ, since ัว would be read "ua".
    if (coda[0].text === "r" && onset.length && onset[onset.length - 1] !== "r") {
      after = "ร";
    } else if (coda[0].text !== "v" && coda[0].text !== "w") after = "ั";
  }
  if (!letters.length && !VOCALIC_LIQUIDS.has(vowel)) letters.push("อ");
  if (before) {
    const last = letters.length - 1;
    const at = last > 0 && BLEND.test(onset.slice(-2).join("")) ? last - 1 : Math.max(0, last);
    letters.splice(at, 0, before);
  }
  return letters.join("") + after + closing.join("");
}

const cache = new Map<string, ThaiUnit[]>();

/** The text cut into syllables (and single other characters), each with its Thai spelling. */
export function thaiUnits(latin: string): ThaiUnit[] {
  const cached = cache.get(latin);
  if (cached) return cached;
  const tokens = tokenize(latin);
  const units: ThaiUnit[] = [];
  let index = 0;
  while (index < tokens.length) {
    const first = index;
    const onset: string[] = [];
    while (tokens[index]?.kind === "consonant") onset.push(tokens[index++].text);
    const vowel = tokens[index];
    if (vowel?.kind !== "vowel") {
      // Consonants with no vowel at all, or a character that is kept as it is.
      if (index === first) {
        const { text, kind, start, end } = tokens[index++];
        units.push({ start, end, thai: kind === "nasal" ? "ง" : kind === "visarga" ? "ห์" : latin.slice(start, end) || text });
      } else {
        units.push({ start: tokens[first].start, end: tokens[index - 1].end, thai: onset.map((sound) => CONSONANTS[sound]).join("") });
      }
      continue;
    }
    index += 1;
    const coda: Token[] = [];
    while (tokens[index]?.kind === "nasal" || tokens[index]?.kind === "visarga") coda.push(tokens[index++]);
    let cluster = index;
    while (tokens[cluster]?.kind === "consonant") cluster += 1;
    const isFinal = tokens[cluster]?.kind !== "vowel";
    // At the end of a word all the consonants close it; inside, only the first, unless ṁ or ḥ already does.
    const closers = isFinal ? cluster - index : cluster - index > 1 && !coda.length ? 1 : 0;
    for (let count = 0; count < closers; count += 1) coda.push(tokens[index++]);
    units.push({ start: tokens[first].start, end: tokens[index - 1].end, thai: writeSyllable(onset, vowel.text, coda) });
  }
  if (cache.size > 5000) cache.clear();
  cache.set(latin, units);
  return units;
}

const PHINTHU = "\u0e3a";
const phinthuCache = new Map<string, ThaiUnit[]>();

/** The text cut into single consonants with their vowel, in the exact style with phinthu. */
export function thaiPhinthuUnits(latin: string): ThaiUnit[] {
  const cached = phinthuCache.get(latin);
  if (cached) return cached;
  const tokens = tokenize(latin);
  const units: ThaiUnit[] = [];
  let index = 0;
  while (index < tokens.length) {
    const first = tokens[index];
    const consonant = first.kind === "consonant" ? CONSONANTS[first.text] : null;
    if (consonant) index += 1;
    let thai: string;
    const vowel = tokens[index]?.kind === "vowel" ? tokens[index].text : null;
    if (vowel) {
      index += 1;
      const [before, after] = VOWELS[vowel];
      if (VOCALIC_LIQUIDS.has(vowel)) thai = (consonant ? consonant + PHINTHU : "") + after;
      else thai = before + (consonant ?? "อ") + (vowel === "a" ? "" : after);
    } else if (consonant) {
      thai = consonant + PHINTHU;
    } else {
      index += 1;
      thai = first.kind === "nasal" ? "ํ" : first.kind === "visarga" ? "ะ" : latin.slice(first.start, first.end);
    }
    // ṁ and ḥ are marks on the vowel before them.
    while (vowel && (tokens[index]?.kind === "nasal" || tokens[index]?.kind === "visarga")) thai += tokens[index++].kind === "nasal" ? "ํ" : "ะ";
    units.push({ start: first.start, end: tokens[index - 1].end, thai });
  }
  if (phinthuCache.size > 5000) phinthuCache.clear();
  phinthuCache.set(latin, units);
  return units;
}

export function toThaiPhinthu(latin: string): string {
  return thaiPhinthuUnits(latin).map((unit) => unit.thai).join("");
}

export function toThai(latin: string): string {
  return thaiUnits(latin).map((unit) => unit.thai).join("");
}
