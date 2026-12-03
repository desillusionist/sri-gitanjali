/** Publishing the admin's changes: one commit to the repository, after which the site rebuilds itself. */
import type { HolyNameEdits } from "@/lib/holyNames";
import { CIRCLE_SIZE, circleStem, DEFAULT_FACE } from "@/lib/authors";
import { STORAGE_URL } from "@/data/sources";
import { commitChanges, GitHubError, readRepoFile, type RepoChange } from "./github";
import { draftCount, getDraftFile, isTextField, markPublished, PICTURE_FIELDS, recordingCount, translationCount, type AuthorPictures, type Drafts } from "./drafts";
import { mergeRecordingEdits, type RecordingEdits } from "@/lib/recordingEdits";
import { prepareCircle } from "./images";

export const AUTHORS_PATH = "client/src/data/authors.json";
export const EDITS_PATH = "client/src/data/holy-names-edits.json";
export const TRANSLATION_EDITS_PATH = "client/src/data/translation-edits.json";
export const RECORDING_EDITS_PATH = "client/src/data/recording-edits.json";
const STORAGE_DIR = "local-storage/";

type AuthorsFile = { authors: (Record<string, unknown> & { id: string })[] };

/** The order of fields in an author's entry, as in the authors file. */
const FIELD_ORDER = ["id", "names", "name", "dates", "place", "role", "group", "portrait", "portraitLarge", "face", "circle", "portraitInfo", "gallery", "summary", "bio", "sources", "songIds"];

function inFieldOrder(entry: Record<string, unknown> & { id: string }) {
  const known = FIELD_ORDER.filter((key) => entry[key] !== undefined).map((key) => [key, entry[key]] as const);
  const rest = Object.entries(entry).filter(([key]) => !FIELD_ORDER.includes(key));
  return Object.fromEntries([...known, ...rest]) as Record<string, unknown> & { id: string };
}

/** The authors file with the new Vaiṣṇavas added, each after the last one of their group (or at the end). */
export function addNewAuthors(file: AuthorsFile, added: Record<string, Record<string, unknown> & { id: string }>): AuthorsFile {
  const authors = [...file.authors];
  for (const entry of Object.values(added)) {
    if (authors.some((author) => author.id === entry.id)) continue;
    const lastOfGroup = authors.map((author) => author.group).lastIndexOf(entry.group);
    authors.splice(lastOfGroup >= 0 ? lastOfGroup + 1 : authors.length, 0, inFieldOrder(entry));
  }
  return { ...file, authors };
}

/** The authors file with the picture changes applied, keeping each author's other fields and their order. */
export function applyAuthorPictures(file: AuthorsFile, changes: Record<string, AuthorPictures>): AuthorsFile {
  return {
    ...file,
    authors: file.authors.map((author) => {
      const pictures = changes[author.id];
      if (!pictures) return author;
      const next: Record<string, unknown> & { id: string } = { ...author };
      for (const field of PICTURE_FIELDS) {
        if (pictures[field] === undefined) { if (!isTextField(field)) delete next[field]; }
        else next[field] = pictures[field];
      }
      return next;
    }),
  };
}

export function applyNoteEdits(file: HolyNameEdits & Record<string, unknown>, drafts: Pick<Drafts, "notes" | "localNotes">): HolyNameEdits & Record<string, unknown> {
  const i18n = { ...file.i18n };
  for (const [language, edits] of Object.entries(drafts.localNotes)) i18n[language] = { ...i18n[language], ...edits };
  return { ...file, entries: { ...file.entries, ...drafts.notes }, i18n };
}

type TranslationEditsFile = Record<string, unknown> & { languages?: Record<string, Record<string, string>> };

/** The translation edits file with this device's verse translations laid over it, keeping the others. */
export function applyTranslationEdits(file: TranslationEditsFile, translations: Drafts["translations"]): TranslationEditsFile {
  const languages = { ...file.languages };
  for (const [language, edits] of Object.entries(translations)) languages[language] = { ...languages[language], ...edits };
  return { ...file, languages };
}

/** The recording edits file with this device's changes laid over it, keeping its note and the others. */
export function applyRecordingEdits(file: Record<string, unknown> & Partial<RecordingEdits>, recordings: RecordingEdits): Record<string, unknown> & RecordingEdits {
  const merged = mergeRecordingEdits({ songs: { ...file.songs }, tracks: { ...file.tracks }, singers: { ...file.singers } }, recordings);
  return { ...file, ...merged };
}

/** Every picture file the authors file uses. */
export function usedFiles(file: AuthorsFile): Set<string> {
  const used = new Set<string>();
  for (const author of file.authors) {
    for (const key of ["portrait", "portraitLarge", "circle"]) if (typeof author[key] === "string") used.add(author[key] as string);
    for (const image of (author.gallery as { src: string }[] | undefined) ?? []) used.add(image.src);
  }
  return used;
}

const indentOf = (text: string) => text.match(/^\{\n( +)/)?.[1].length ?? 2;

function describe(drafts: Drafts): string {
  const parts = [];
  const added = Object.keys(drafts.added ?? {}).length;
  const authors = Object.keys(drafts.authors).filter((id) => !(id in (drafts.added ?? {}))).length;
  const verses = translationCount(drafts);
  const recordings = recordingCount(drafts);
  const notes = draftCount({ ...drafts, added: {}, authors: {}, translations: {}, recordings: { songs: {}, tracks: {}, singers: {} } });
  if (added) parts.push(`${added} new Vaiṣṇava${added === 1 ? "" : "s"}`);
  if (authors) parts.push(`${authors} Vaiṣṇava page${authors === 1 ? "" : "s"}`);
  if (notes) parts.push(`${notes} note${notes === 1 ? "" : "s"}`);
  if (verses) parts.push(`${verses} verse translation${verses === 1 ? "" : "s"}`);
  if (recordings) parts.push(`recordings of ${recordings} song${recordings === 1 ? "" : "s"}`);
  return `Admin: ${parts.join(", ").replace(/, ([^,]*)$/, " and $1") || "changes"}`;
}

/**
 * Cuts a new circle picture for each changed author whose circle no longer matches their portrait
 * and face box. Returns the changes with the new circle names, and the new files.
 */
export async function cutCircles(authors: Record<string, AuthorPictures>): Promise<{ authors: Record<string, AuthorPictures>; files: Map<string, Blob> }> {
  const out: Record<string, AuthorPictures> = {};
  const files = new Map<string, Blob>();
  for (const [id, pictures] of Object.entries(authors)) {
    const next = { ...pictures };
    if (!next.portrait) delete next.circle;
    else {
      const stem = circleStem(next.portrait, next.face ?? DEFAULT_FACE);
      if (next.circle?.replace(/\.\w+$/, "") !== stem) {
        const fileUrl = (file: string) => getDraftFile(file) ?? STORAGE_URL + file;
        const sourceFile = next.portraitLarge ?? next.portrait;
        const image = await prepareCircle(fileUrl(sourceFile), next.face ?? DEFAULT_FACE, CIRCLE_SIZE, fileUrl(next.portrait));
        next.circle = `${stem}.${image.ext}`;
        files.set(next.circle, image.blob);
      }
    }
    out[id] = next;
  }
  return { authors: out, files };
}

/** Writes all drafts in one commit; tries again when someone else saved at the same moment. */
export async function publishDrafts(drafts: Drafts, login?: string): Promise<string> {
  const circles = await cutCircles(drafts.authors);
  for (let attempt = 0; ; attempt += 1) {
    try {
      const changes: RepoChange[] = [];
      if (Object.keys(drafts.authors).length || Object.keys(drafts.added ?? {}).length || drafts.removeFiles.length) {
        const text = await readRepoFile(AUTHORS_PATH);
        if (!text) throw new Error("The authors file is missing from the repository.");
        const before: AuthorsFile = JSON.parse(text);
        const applied = applyAuthorPictures(addNewAuthors(before, drafts.added ?? {}), circles.authors);
        // New entries keep the file's usual field order; published ones keep theirs untouched.
        const file = { ...applied, authors: applied.authors.map((author) => (author.id in (drafts.added ?? {}) ? inFieldOrder(author) : author)) };
        changes.push({ path: AUTHORS_PATH, text: `${JSON.stringify(file, null, indentOf(text))}\n` });
        const used = usedFiles(file);
        for (const name of Array.from(used)) {
          const blob = getDraftFile(name) ?? circles.files.get(name);
          if (blob) changes.push({ path: STORAGE_DIR + name, blob });
        }
        // Files no longer used: those the admin let go, and circles cut for an earlier portrait or face box.
        const formerCircles = before.authors.filter((author) => circles.authors[author.id]).map((author) => author.circle as string | undefined);
        for (const name of Array.from(new Set([...drafts.removeFiles, ...formerCircles]))) if (name && !used.has(name)) changes.push({ path: STORAGE_DIR + name, remove: true });
      }
      if (Object.keys(drafts.notes).length || Object.keys(drafts.localNotes).length) {
        const text = await readRepoFile(EDITS_PATH);
        const file = text ? JSON.parse(text) : { entries: {}, i18n: {} };
        changes.push({ path: EDITS_PATH, text: `${JSON.stringify(applyNoteEdits(file, drafts), null, 2)}\n` });
      }
      if (translationCount(drafts)) {
        const text = await readRepoFile(TRANSLATION_EDITS_PATH);
        const file = text ? JSON.parse(text) : { languages: {} };
        changes.push({ path: TRANSLATION_EDITS_PATH, text: `${JSON.stringify(applyTranslationEdits(file, drafts.translations), null, 2)}\n` });
      }
      if (recordingCount(drafts)) {
        const text = await readRepoFile(RECORDING_EDITS_PATH);
        const file = text ? JSON.parse(text) : {};
        changes.push({ path: RECORDING_EDITS_PATH, text: `${JSON.stringify(applyRecordingEdits(file, drafts.recordings), null, 2)}\n` });
      }
      if (!changes.length) return "";
      const sha = await commitChanges(`${describe(drafts)}${login ? `\n\nMade in the app's admin tools by ${login}.` : ""}`, changes);
      markPublished(sha);
      return sha;
    } catch (error) {
      if (error instanceof GitHubError && error.status === 409 && attempt < 2) continue;
      throw error;
    }
  }
}
