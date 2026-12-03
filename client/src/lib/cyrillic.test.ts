import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { toCyrillic } from "./cyrillic";

const root = path.resolve(__dirname, "../../..");
const songsFile = /SONGS_JSON_URL = STORAGE \+ "([^"]+)"/.exec(fs.readFileSync(path.join(root, "client/src/data/sources.ts"), "utf8"))![1];
const songs = JSON.parse(fs.readFileSync(path.join(root, "local-storage", songsFile), "utf8")) as { verses: { lines: { transliteration: string }[] }[] }[];

describe("toCyrillic", () => {
  it("writes a line as the proof-read Russian package does", () => {
    expect(toCyrillic("Śrī-rādhāyāḥ praṇaya-mahimā kīdṛśo")).toBe("Ш́рӣ-ра̄дха̄йа̄х̣ пран̣айа-махима̄ кӣдр̣ш́о".normalize("NFC"));
    expect(toCyrillic("paśyatyachakṣuḥ")).toBe("паш́йатйачакш̣ух̣".normalize("NFC"));
  });

  it("reads aspirates and chh as one sound, and keeps marks and punctuation", () => {
    expect(toCyrillic("vande ’haṁ śrī-guroḥ")).toBe("ванде ’хам̇ ш́рӣ-гурох̣".normalize("NFC"));
    expect(toCyrillic("gaurāchā̐da, chhatra; jhaṣa")).toBe("гаура̄ча̄̐да, чхатра; джхаш̣а".normalize("NFC"));
    expect(toCyrillic("kḷpta, Kṛṣṇa")).toBe("кл̣пта, Кр̣ш̣н̣а".normalize("NFC"));
  });

  it("leaves no Latin letter in any verse", () => {
    for (const song of songs) for (const verse of song.verses) for (const line of verse.lines) {
      expect(toCyrillic(line.transliteration)).not.toMatch(/[a-zA-ZÀ-ɏḀ-ỿ]/);
    }
  });
});
