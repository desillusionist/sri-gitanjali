#!/usr/bin/env node
/**
 * GitHub Pages has no fallback for the app's routes: /song/…, /author/… were served from 404.html with an
 * HTTP 404, so link previews and search engines saw an error. After the Pages build this writes a copy of
 * index.html for every route the app knows in advance (songs, Vaiṣṇavas, books and the fixed pages), as
 * "song/<id>.html" and so on, which Pages serves for "/song/<id>" with a 200. Each copy carries the page's
 * own title, description and preview image; the app takes over from there as before.
 *
 * Usage: node scripts/pages-routes.mjs <dist dir> <base path> [origin]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const [distArg = "dist/pages", baseArg = "/sri-gitanjali/", originArg = "https://desillusionist.github.io"] = process.argv.slice(2);
const dist = path.resolve(root, distArg);
const base = baseArg.endsWith("/") ? baseArg : `${baseArg}/`;
const origin = originArg.replace(/\/$/, "");
const siteName = "Kīrtan Guide";

const readJson = (file) => JSON.parse(fs.readFileSync(path.join(root, file), "utf8"));
const sources = fs.readFileSync(path.join(root, "client/src/data/sources.ts"), "utf8");
const songsFile = /SONGS_JSON_URL = STORAGE \+ "([^"]+)"/.exec(sources)?.[1];
if (!songsFile) throw new Error("pages-routes: songs file not found in sources.ts");
const songs = readJson(path.join("local-storage", songsFile));
const authors = readJson("client/src/data/authors.json").authors;
const books = readJson("client/src/data/holy-names.json").entries.filter((entry) => entry.kind === "book");

const escape = (value) => String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const clip = (text, length = 200) => {
  const plain = String(text ?? "").replace(/\s+/g, " ").trim();
  return plain.length > length ? `${plain.slice(0, length - 1).replace(/\s+\S*$/, "")}…` : plain;
};
const storageUrl = (file) => `${origin}${base}manus-storage/${file}`;
const defaultImage = storageUrl("nabadwip-temple02-hero-720_14e93d5b.webp");

const template = fs.readFileSync(path.join(dist, "index.html"), "utf8");
if (!template.includes("<title>")) throw new Error("pages-routes: index.html has no <title>");

function page({ title, description, image, urlPath, type = "website" }) {
  const fullTitle = title ? `${title} · ${siteName}` : siteName;
  const url = `${origin}${base}${urlPath}`;
  const tags = [
    `<meta property="og:site_name" content="${escape(siteName)}" />`,
    `<meta property="og:type" content="${type}" />`,
    `<meta property="og:title" content="${escape(title || siteName)}" />`,
    `<meta property="og:description" content="${escape(description)}" />`,
    `<meta property="og:url" content="${escape(url)}" />`,
    `<meta property="og:image" content="${escape(image ?? defaultImage)}" />`,
    `<meta name="twitter:card" content="summary" />`,
    `<link rel="canonical" href="${escape(url)}" />`,
  ].join("\n    ");
  return template
    .replace(/<title>[^<]*<\/title>/, `<title>${escape(fullTitle)}</title>\n    ${tags}`)
    .replace(/<meta name="description" content="[^"]*"\s*\/>/, `<meta name="description" content="${escape(description)}" />`);
}

function write(urlPath, html) {
  // "song/x" is written as "song/x.html", which Pages serves at "/song/x" without a redirect.
  const file = path.join(dist, `${urlPath}.html`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
}

const authorByPoet = new Map();
for (const author of authors) for (const name of author.names ?? []) authorByPoet.set(name.normalize("NFC").trim(), author);
const portraitOf = (author) => (author?.portrait ? storageUrl(author.portrait) : undefined);

let count = 0;
for (const song of songs) {
  const firstLine = song.verses?.[0]?.lines?.[0]?.transliteration ?? "";
  const author = song.poet ? authorByPoet.get(song.poet.normalize("NFC").trim()) : undefined;
  const description = clip([firstLine && `“${firstLine}”`, song.poet, song.category].filter(Boolean).join(" · "));
  write(`song/${song.id}`, page({ title: song.title, description, image: portraitOf(author), urlPath: `song/${song.id}`, type: "article" }));
  count += 1;
}
for (const author of authors) {
  const description = clip(author.summary || [author.role, author.dates].filter(Boolean).join(" · "));
  write(`author/${author.id}`, page({ title: author.name, description, image: portraitOf(author), urlPath: `author/${author.id}`, type: "profile" }));
  count += 1;
}
for (const book of books) {
  write(`book/${book.id}`, page({ title: book.name, description: clip(book.about), urlPath: `book/${book.id}` }));
  count += 1;
}
const fixed = {
  favorites: "Favorites",
  playlist: "Playlist",
  vaisnavas: "Vaiṣṇavas",
  notes: "Notes",
  admin: "Admin",
};
for (const [urlPath, title] of Object.entries(fixed)) {
  write(urlPath, page({ title, description: "A portable song library for practice and leading kīrtan.", urlPath }));
  count += 1;
}
// The start page gets the preview tags too.
fs.writeFileSync(path.join(dist, "index.html"), page({ title: "", description: "Kīrtan Guide — a portable song library for practice and leading kīrtan.", urlPath: "" }));
console.log(`pages-routes: wrote ${count} route pages`);
