import { describe, expect, it } from "vitest";
import authors from "@/data/authors.json";
import { normalizeBio, parseBioInline, parseBioList } from "./bioText";

describe("normalizeBio", () => {
  it("keeps every published biography as it is, but for list items saved one per paragraph, which join", () => {
    for (const author of (authors as unknown as { authors: { bio: string[] }[] }).authors) {
      const expected = author.bio.reduce<string[]>((blocks, paragraph) => {
        const previous = blocks[blocks.length - 1];
        if (paragraph.startsWith("- ") && previous?.startsWith("- ")) blocks[blocks.length - 1] = `${previous}\n${paragraph}`;
        else blocks.push(paragraph);
        return blocks;
      }, []);
      const saved = normalizeBio(author.bio.join("\n\n"));
      expect(saved).toEqual(expected);
      expect(normalizeBio(saved.join("\n\n"))).toEqual(saved);
    }
  });

  it("keeps a bullet list as a list, apart from the paragraphs around it", () => {
    expect(normalizeBio("His books:\n• Kṛṣṇa-saṁhitā\n• Jaiva Dharma\n• Śaraṇāgati\nAll in Bengali.")).toEqual([
      "His books:",
      "- Kṛṣṇa-saṁhitā\n- Jaiva Dharma\n- Śaraṇāgati",
      "All in Bengali.",
    ]);
  });

  it("reads pasted Markdown", () => {
    const markdown = [
      "# Early life",
      "",
      "He was born in",
      "Bengal in **1838**.",
      "",
      "* first",
      "* second, which goes",
      "  on to a second line",
      "",
      "* third",
      "",
      "1) one",
      "2) two",
      "",
      "---",
      "> A quotation",
      "> over two lines",
      "#### A note",
    ].join("\n");
    expect(normalizeBio(markdown)).toEqual([
      "## Early life",
      "He was born in Bengal in **1838**.",
      "- first\n- second, which goes on to a second line\n- third",
      "1. one\n2. two",
      "> A quotation over two lines",
      "### A note",
    ]);
  });

  it("does not take bold at the start of a line for a bullet", () => {
    expect(normalizeBio("**Note:** a paragraph")).toEqual(["**Note:** a paragraph"]);
  });
});

describe("parseBioList", () => {
  it("finds bullet and numbered lists only", () => {
    expect(parseBioList("- a\n- b")).toEqual({ ordered: false, items: ["a", "b"] });
    expect(parseBioList("1. a\n2. b")).toEqual({ ordered: true, items: ["a", "b"] });
    expect(parseBioList("In 1911 he wrote")).toBeNull();
  });
});

describe("parseBioInline", () => {
  it("splits bold, italic and links", () => {
    expect(parseBioInline("A **bold** and *italic* [site](https://scsmath.com) end")).toEqual([
      { text: "A " },
      { text: "bold", bold: true },
      { text: " and " },
      { text: "italic", italic: true },
      { text: " " },
      { text: "site", href: "https://scsmath.com" },
      { text: " end" },
    ]);
  });

  it("leaves lone asterisks and snake_case alone", () => {
    expect(parseBioInline("5 * 3 and a_b_c")).toEqual([{ text: "5 * 3 and a_b_c" }]);
  });
});
