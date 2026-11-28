/**
 * The biography text of a Vaiṣṇava's page, as the admin types or pastes it.
 *
 * Stored as paragraphs (blocks). A block is one of:
 * - "## Heading", "### small caption", "> quotation";
 * - a list: lines all starting with "- " (bullets) or "1. " (numbered);
 * - a plain paragraph.
 * Inside any block **bold**, *italic* and [links](https://…) are kept.
 *
 * Pasted Markdown is tidied into these blocks: other bullet signs (•, *, +, –) become "- ",
 * "# " headings become "## ", hard-wrapped lines of a paragraph are joined, and rules (---) dropped.
 */

const BULLET = /^\s*(?:[-*+•◦▪‣–—])\s+(.*)$/;
const NUMBERED = /^\s*(\d{1,3})[.)]\s+(.*)$/;
const HEADING = /^\s*(#{1,6})\s+(.*?)\s*#*\s*$/;
const QUOTE = /^\s*>\s?(.*)$/;
const RULE = /^\s*(?:[-*_]\s*){3,}$/;

type Line =
  | { kind: "blank" }
  | { kind: "heading"; level: 2 | 3; text: string }
  | { kind: "quote"; text: string }
  | { kind: "bullet"; text: string; indented: boolean }
  | { kind: "numbered"; number: number; text: string; indented: boolean }
  | { kind: "text"; text: string; indented: boolean };

function classify(raw: string): Line {
  if (!raw.trim() || RULE.test(raw)) return { kind: "blank" };
  const indented = /^\s{2,}|^\t/.test(raw);
  const heading = HEADING.exec(raw);
  if (heading) return { kind: "heading", level: heading[1].length >= 3 ? 3 : 2, text: heading[2] };
  const quote = QUOTE.exec(raw);
  if (quote) return { kind: "quote", text: quote[1].trim() };
  // "**Bold**" starts with "*" too, but is not a bullet: a bullet sign is followed by a space.
  const bullet = BULLET.exec(raw);
  if (bullet) return { kind: "bullet", text: bullet[1].trim(), indented };
  const numbered = NUMBERED.exec(raw);
  if (numbered) return { kind: "numbered", number: Number(numbered[1]), text: numbered[2].trim(), indented };
  return { kind: "text", text: raw.trim(), indented };
}

/** Splits the admin's text into the stored blocks. */
export function normalizeBio(raw: string): string[] {
  const blocks: string[] = [];
  let current: { kind: "paragraph" | "quote" | "bullet" | "numbered"; lines: string[] } | null = null;
  const flush = () => {
    if (!current) return;
    const lines = current.lines.filter(Boolean);
    if (lines.length) {
      if (current.kind === "paragraph") blocks.push(lines.join(" "));
      else if (current.kind === "quote") blocks.push(`> ${lines.join(" ")}`);
      else blocks.push(lines.join("\n"));
    }
    current = null;
  };

  for (const rawLine of raw.replace(/\r\n?/g, "\n").replace(/\u00a0/g, " ").split("\n")) {
    const line = classify(rawLine);
    if (line.kind === "blank") {
      // A blank line between list items keeps the list together ("loose" Markdown lists).
      if (current?.kind !== "bullet" && current?.kind !== "numbered") flush();
      continue;
    }
    if (line.kind === "heading") {
      flush();
      blocks.push(`${"#".repeat(line.level)} ${line.text}`);
      continue;
    }
    if (line.kind === "quote") {
      if (current?.kind !== "quote") flush();
      current ??= { kind: "quote", lines: [] };
      current.lines.push(line.text);
      continue;
    }
    if (line.kind === "bullet" || line.kind === "numbered") {
      if (current?.kind !== line.kind) flush();
      current ??= { kind: line.kind, lines: [] };
      current.lines.push(line.kind === "bullet" ? `- ${line.text}` : `${current.lines.length + 1}. ${line.text}`);
      continue;
    }
    // Plain text: an indented line right after a list item continues that item; otherwise it is prose.
    if ((current?.kind === "bullet" || current?.kind === "numbered") && line.indented) {
      current.lines[current.lines.length - 1] += ` ${line.text}`;
      continue;
    }
    if (current?.kind !== "paragraph") flush();
    current ??= { kind: "paragraph", lines: [] };
    current.lines.push(line.text);
  }
  flush();
  return blocks;
}

/** Joins list items that were saved one per paragraph into one list block. */
export function joinBioLists(blocks: readonly string[]): string[] {
  return blocks.reduce<string[]>((joined, block) => {
    const previous = joined[joined.length - 1];
    const bothBullets = block.startsWith("- ") && previous?.startsWith("- ");
    const bothNumbered = NUMBERED.test(block) && previous !== undefined && NUMBERED.test(previous.split("\n")[0]);
    if (bothBullets || bothNumbered) joined[joined.length - 1] = `${previous}\n${block}`;
    else joined.push(block);
    return joined;
  }, []);
}

export type BioList = { ordered: boolean; items: string[] };

/** The items of a list block, or null when the block is not a list. */
export function parseBioList(block: string): BioList | null {
  const lines = block.split("\n");
  if (lines.every((line) => line.startsWith("- "))) return { ordered: false, items: lines.map((line) => line.slice(2)) };
  if (lines.every((line) => NUMBERED.test(line))) return { ordered: true, items: lines.map((line) => NUMBERED.exec(line)![2]) };
  return null;
}

export type InlinePart = { text: string; bold?: boolean; italic?: boolean; href?: string };

const INLINE = /\*\*(.+?)\*\*|__(.+?)__|(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])|(?<!\w)_(?!\s)(.+?)(?<!\s)_(?!\w)|\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g;

/** Splits a line into plain, bold, italic and linked parts. */
export function parseBioInline(text: string): InlinePart[] {
  const parts: InlinePart[] = [];
  let last = 0;
  const pattern = new RegExp(INLINE.source, "g");
  for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
    if (match.index! > last) parts.push({ text: text.slice(last, match.index) });
    const [, bold1, bold2, italic1, italic2, linkText, href] = match;
    if (bold1 ?? bold2) parts.push({ text: (bold1 ?? bold2)!, bold: true });
    else if (italic1 ?? italic2) parts.push({ text: (italic1 ?? italic2)!, italic: true });
    else parts.push({ text: linkText!, href });
    last = match.index! + match[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}

/** Turns pasted rich text (a web page, a document) into the Markdown the field understands. */
export function htmlToBioMarkdown(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const inline = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) return (node.textContent ?? "").replace(/\s+/g, " ");
    if (!(node instanceof HTMLElement)) return "";
    const inner = Array.from(node.childNodes).map(inline).join("");
    const tag = node.tagName;
    if (tag === "BR") return "\n";
    if (!inner.trim()) return inner;
    const weight = node.style.fontWeight;
    // The marks hug the words; spaces around them stay outside.
    const wrap = (mark: string) => `${/^\s/.test(inner) ? " " : ""}${mark}${inner.trim()}${mark}${/\s$/.test(inner) ? " " : ""}`;
    if (tag === "STRONG" || tag === "B" || weight === "bold" || Number(weight) >= 600) return wrap("**");
    if (tag === "EM" || tag === "I" || node.style.fontStyle === "italic") return wrap("*");
    if (tag === "A") {
      const href = node.getAttribute("href") ?? "";
      return /^https?:\/\//.test(href) ? `[${inner.trim()}](${href})` : inner;
    }
    return inner;
  };
  const out: string[] = [];
  const block = (node: Node, listDepth = 0) => {
    if (!(node instanceof HTMLElement)) {
      const text = inline(node).trim();
      if (text) out.push(text, "");
      return;
    }
    const tag = node.tagName;
    if (tag === "SCRIPT" || tag === "STYLE") return;
    if (/^H[1-6]$/.test(tag)) {
      const text = node.textContent?.replace(/\s+/g, " ").trim();
      if (text) out.push(`${Number(tag[1]) >= 3 ? "###" : "##"} ${text}`, "");
      return;
    }
    if (tag === "UL" || tag === "OL") {
      let number = 0;
      for (const item of Array.from(node.children)) {
        if (item.tagName !== "LI") continue;
        number += 1;
        const nested = Array.from(item.children).filter((child) => child.tagName === "UL" || child.tagName === "OL");
        const own = Array.from(item.childNodes).filter((child) => !nested.includes(child as Element)).map(inline).join("").replace(/\s+/g, " ").trim();
        if (own) out.push(`${"  ".repeat(listDepth)}${tag === "OL" ? `${number}.` : "-"} ${own}`);
        nested.forEach((list) => block(list, listDepth + 1));
      }
      if (listDepth === 0) out.push("");
      return;
    }
    if (tag === "BLOCKQUOTE") {
      const text = inline(node).replace(/\s+/g, " ").trim();
      if (text) out.push(`> ${text}`, "");
      return;
    }
    if (tag === "P" || tag === "LI") {
      const text = inline(node).split("\n").map((line) => line.trim()).join("\n").trim();
      if (text) out.push(text, "");
      return;
    }
    const hasBlocks = Array.from(node.children).some((child) => /^(P|DIV|H[1-6]|UL|OL|BLOCKQUOTE|SECTION|ARTICLE|TABLE)$/.test(child.tagName));
    if (!hasBlocks) {
      const text = inline(node).trim();
      if (text) out.push(text, "");
      return;
    }
    node.childNodes.forEach((child) => block(child, listDepth));
  };
  doc.body.childNodes.forEach((child) => block(child));
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
