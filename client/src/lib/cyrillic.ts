/**
 * The verses' Latin transliteration (IAST, with the Bengali "ch") in scholarly Russian Cyrillic,
 * as the proof-read Russian package writes Sanskrit: one Latin sound, one Cyrillic letter,
 * diacritics kept (ā → а̄, ṣ → ш̣, ś → ш́, ṁ → м̇, ḥ → х̣), y → й (never я), e → е (never э).
 * Aspirates are single sounds (kh → кх), and "chh" is read before "ch".
 * Anything else (hyphens, ’, candrabindu, punctuation) is kept as it is.
 */

const MAP: ReadonlyArray<readonly [string, string]> = [
  ["chh", "чх"],
  ["kh", "кх"], ["gh", "гх"], ["ch", "ч"], ["jh", "джх"], ["ṭh", "т̣х"], ["ḍh", "д̣х"],
  ["th", "тх"], ["dh", "дх"], ["ph", "пх"], ["bh", "бх"],
  ["ā", "а̄"], ["ī", "ӣ"], ["ū", "ӯ"], ["ṛ", "р̣"], ["ṝ", "р̣̄"], ["ḷ", "л̣"],
  ["ṁ", "м̇"], ["ṃ", "м̇"], ["ḥ", "х̣"],
  ["ṅ", "н̇"], ["ñ", "н̃"], ["ṭ", "т̣"], ["ḍ", "д̣"], ["ṇ", "н̣"], ["ś", "ш́"], ["ṣ", "ш̣"],
  ["a", "а"], ["i", "и"], ["u", "у"], ["e", "е"], ["o", "о"],
  ["k", "к"], ["g", "г"], ["c", "ч"], ["j", "дж"], ["t", "т"], ["d", "д"], ["n", "н"],
  ["p", "п"], ["b", "б"], ["m", "м"], ["y", "й"], ["r", "р"], ["l", "л"], ["v", "в"], ["w", "в"],
  ["s", "с"], ["h", "х"],
];

const BY_FIRST = new Map<string, Array<readonly [string, string]>>();
for (const pair of MAP) {
  const list = BY_FIRST.get(pair[0][0]) ?? [];
  list.push(pair);
  BY_FIRST.set(pair[0][0], list);
}

const cache = new Map<string, string>();

/** The text in Cyrillic; capitals stay capitals. */
export function toCyrillic(latin: string): string {
  const cached = cache.get(latin);
  if (cached !== undefined) return cached;
  const text = latin.normalize("NFC");
  let out = "";
  for (let index = 0; index < text.length;) {
    const lower = text[index].toLowerCase();
    const pair = BY_FIRST.get(lower)?.find(([from]) => text.slice(index, index + from.length).toLowerCase() === from);
    if (!pair) {
      out += text[index];
      index += 1;
      continue;
    }
    const [from, to] = pair;
    out += text[index] !== lower ? to[0].toUpperCase() + to.slice(1) : to;
    index += from.length;
  }
  const result = out.normalize("NFC");
  if (cache.size > 5000) cache.clear();
  cache.set(latin, result);
  return result;
}

export type VerseScript = "latin" | "cyrillic";
