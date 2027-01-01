/** The letters the verses are shown in. The stored text, the glossary and the search stay Latin. */

import { toCyrillic } from "./cyrillic";
import { thaiPhinthuUnits, thaiUnits, type ThaiUnit } from "./thai";

export type VerseScript = "latin" | "cyrillic" | "thai" | "thai-phinthu";

/** Invisible: browsers guess where Thai words end, and would break a line inside a Sanskrit one. */
const WORD_JOINER = "\u2060";
const isThai = (text: string) => /[ก-๛]/.test(text);

export type VerseDisplay = {
  /** How the part of a line from `start` to `end` is shown; the parts of a line add up to the whole. */
  slice: (line: string, start: number, end: number) => string;
  /** Widens a found stretch to whole syllables, where the script cannot be cut finer. */
  snap: (line: string, start: number, end: number) => readonly [number, number];
};

const LATIN: VerseDisplay = {
  slice: (line, start, end) => line.slice(start, end),
  snap: (_line, start, end) => [start, end],
};

function thaiDisplay(unitsOf: (line: string) => ThaiUnit[]): VerseDisplay {
  return {
    slice: (line, start, end) => {
      const units = unitsOf(line);
      return units.map((unit, index) => {
        if (unit.start < start || unit.start >= end) return "";
        return unit.thai + (isThai(unit.thai) && units[index + 1] && isThai(units[index + 1].thai) ? WORD_JOINER : "");
      }).join("");
    },
    snap: (line, start, end) => {
      const touched = unitsOf(line).filter((unit) => unit.end > start && unit.start < end);
      return touched.length ? [touched[0].start, touched[touched.length - 1].end] : [start, end];
    },
  };
}

export const VERSE_DISPLAYS: Record<VerseScript, VerseDisplay> = {
  latin: LATIN,
  cyrillic: { ...LATIN, slice: (line, start, end) => toCyrillic(line.slice(start, end)) },
  thai: thaiDisplay(thaiUnits),
  "thai-phinthu": thaiDisplay(thaiPhinthuUnits),
};

/** What a tap on the Thai button leads to: off, simple, phinthu, and off again. */
export function nextThaiScript(current: VerseScript): VerseScript {
  return current === "thai" ? "thai-phinthu" : current === "thai-phinthu" ? "latin" : "thai";
}

/** BCP 47 script subtag. */
export const VERSE_SCRIPT_TAGS: Record<VerseScript, string> = { latin: "Latn", cyrillic: "Cyrl", thai: "Thai", "thai-phinthu": "Thai" };

export function parseVerseScript(value: unknown): VerseScript {
  return value === "cyrillic" || value === "thai" || value === "thai-phinthu" ? value : "latin";
}

/** The ends of consecutive parts of a text, moved so that found parts hold whole syllables. */
export function snapParts(display: VerseDisplay, line: string, offset: number, parts: { text: string; isMatch: boolean }[]): { start: number; end: number }[] {
  let position = offset;
  const ranges = parts.map((part) => {
    const start = position;
    position += part.text.length;
    return { start, end: position };
  });
  const last = position;
  parts.forEach((part, index) => {
    if (!part.isMatch) return;
    const [start, end] = display.snap(line, ranges[index].start, ranges[index].end);
    const range = ranges[index];
    range.start = Math.max(start, offset, index > 1 && parts[index - 2].isMatch ? ranges[index - 2].end : offset);
    range.end = Math.min(end, last);
  });
  // The parts between take what is left.
  ranges.forEach((range, index) => {
    if (parts[index].isMatch) return;
    range.start = index ? ranges[index - 1].end : offset;
    range.end = Math.max(range.start, index < ranges.length - 1 ? ranges[index + 1].start : last);
  });
  return ranges;
}
