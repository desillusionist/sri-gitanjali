import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { thaiPhinthuUnits, thaiUnits, toThai, toThaiPhinthu } from "./thai";
import { nextThaiScript, snapParts, VERSE_DISPLAYS } from "./verseScript";

const root = path.resolve(__dirname, "../../..");
const songsFile = /SONGS_JSON_URL = STORAGE \+ "([^"]+)"/.exec(fs.readFileSync(path.join(root, "client/src/data/sources.ts"), "utf8"))![1];
const songs = JSON.parse(fs.readFileSync(path.join(root, "local-storage", songsFile), "utf8")) as { verses: { lines: { transliteration: string }[] }[] }[];
const lines = songs.flatMap((song) => song.verses.flatMap((verse) => verse.lines.map((line) => line.transliteration)));

describe("toThai", () => {
  it("spells words as Thai chanting books do", () => {
    const words = {
      "namo": "นะโม", "kṛṣṇa": "กฤษณะ", "govinda": "โควินทะ", "hare": "หะเร", "rādhikā": "ราธิกา", "bhakti": "ภักติ",
      "dharma": "ธรรมะ", "karṇa": "กรรณะ", "prema": "เปรมะ", "śrī": "ศรี", "gaura": "เคาระ", "chaitanya": "ไจตันยะ",
      "saṅga": "สังคะ", "gachchhati": "คัจฉะติ", "jay": "ชัย", "ānanda": "อานันทะ", "pāibe": "ปาอิเพ", "Kṛṣṇa": "กฤษณะ",
    };
    for (const [latin, thai] of Object.entries(words)) expect(toThai(latin), latin).toBe(thai);
  });

  it("writes ṁ, ḥ and closing clusters, and keeps punctuation", () => {
    expect(toThai("vande ’haṁ śrī-guroḥ")).toBe("วันเท ’หัง ศรี-คุโรห์");
    expect(toThai("vaiṣṇavāṁś cha")).toBe("ไวษณะวางศ์ จะ");
    expect(toThai("tvaṁ, dveṣa!")).toBe("ตวัง, ทเวษะ!");
  });

  it("leaves no Latin letter, and loses no character, in any verse", () => {
    for (const line of lines) {
      expect(toThai(line)).not.toMatch(/[a-zA-ZÀ-ɏḀ-ỿ\u0300-\u036f]/);
      let position = 0;
      for (const unit of thaiUnits(line)) {
        expect(unit.start).toBe(position);
        position = unit.end;
      }
      expect(position).toBe(line.length);
    }
  });

  it("puts no vowel sign where Thai has no letter to carry it", () => {
    for (const line of lines) expect(toThai(line), line).not.toMatch(/(^|[^ก-ฮ])[ะ-ู]|[เโไ]([^ก-ฮ]|$)/);
  });
});

describe("toThaiPhinthu", () => {
  it("writes letter for letter, with a dot under consonants without a vowel", () => {
    expect(toThaiPhinthu("vande ’haṁ śrī-guroḥ śrī-yuta-pada-kamalaṁ")).toBe("วนฺเท ’หํ ศฺรี-คุโระ ศฺรี-ยุต-ปท-กมลํ");
    expect(toThaiPhinthu("Kṛṣṇa-chaitanya")).toBe("กฺฤษฺณ-ไจตนฺย");
    expect(toThaiPhinthu("vaiṣṇavāṁś cha, ānanda")).toBe("ไวษฺณวาํศฺ จ, อานนฺท");
  });

  it("covers every character of every verse and leaves no Latin letter", () => {
    for (const line of lines) {
      expect(toThaiPhinthu(line)).not.toMatch(/[a-zA-ZÀ-ɏḀ-ỿ\u0300-\u036f]/);
      const units = thaiPhinthuUnits(line);
      units.forEach((unit, index) => expect(unit.start).toBe(index ? units[index - 1].end : 0));
      expect(units.at(-1)?.end ?? 0).toBe(line.length);
      expect(toThaiPhinthu(line), line).not.toMatch(/(^|[^ก-ฮะ-ฺเ-ๅ])[ะ-ฺํ]|[เโไ]([^ก-ฮ]|$)/);
    }
  });
});

it("steps the Thai button through off, simple and phinthu", () => {
  expect(nextThaiScript("latin")).toBe("thai");
  expect(nextThaiScript("thai")).toBe("thai-phinthu");
  expect(nextThaiScript("thai-phinthu")).toBe("latin");
  expect(nextThaiScript("cyrillic")).toBe("thai");
});

describe("a line shown in parts", () => {
  const thai = VERSE_DISPLAYS.thai;
  const show = (line: string, parts: [string, boolean][]) => snapParts(thai, line, 0, parts.map(([text, isMatch]) => ({ text, isMatch }))).map(({ start, end }) => thai.slice(line, start, end).replaceAll("\u2060", ""));

  it("marks the whole syllables a found stretch touches", () => {
    expect(show("govinda", [["g", false], ["ov", true], ["inda", false]])).toEqual(["", "โควิน", "ทะ"]);
    expect(show("hare kṛṣṇa", [["hare ", false], ["kṛṣṇa", true]])).toEqual(["หะเร ", "กฤษณะ"]);
  });

  it("adds up to the whole line wherever it is cut", () => {
    for (const line of lines.slice(0, 400)) for (let cut = 1; cut < line.length - 2; cut += 3) {
      const parts = show(line, [[line.slice(0, cut), false], [line.slice(cut, cut + 2), true], [line.slice(cut + 2), false]]);
      expect(parts.join("")).toBe(toThai(line));
      expect(parts[1]).not.toBe("");
    }
  });
});
