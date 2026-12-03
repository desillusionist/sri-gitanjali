/** An author's page: portrait, bio, place in the line, and their songs in this book. */

import { AppShell } from "@/components/AppShell";
import { AuthorPortrait } from "@/components/AuthorPortrait";
import { HolyNameText } from "@/components/HolyNameText";
import { PortraitViewer } from "@/components/PortraitViewer";
import { SongListItem } from "@/components/SongListItem";
import { useSongLibrary } from "@/contexts/SongLibraryContext";
import { useTranslation } from "@/i18n/LanguageContext";
import { findAuthorById, type Author } from "@/lib/authors";
import { LibraryBig } from "lucide-react";
import { joinBioLists, parseBioInline, parseBioList } from "@/lib/bioText";
import { AuthorPicturesEditor } from "@/components/admin/AuthorPicturesEditor";
import { useDrafts, useLiveAuthor } from "@/lib/admin/drafts";
import { useIsAdmin } from "@/lib/admin/session";
import { useMemo } from "react";
import { usePageMeta } from "@/lib/pageMeta";
import { Link, useRoute } from "wouter";

/** A line of the bio with its **bold**, *italic* and [links](…); names keep their notes. */
function BioInline({ value, authorId }: { value: string; authorId: string }) {
  return (
    <>
      {parseBioInline(value).map((part, index) => {
        const text = <HolyNameText value={part.text} exceptAuthorId={authorId} />;
        if (part.href) return <a key={index} href={part.href} target="_blank" rel="noreferrer">{part.text}</a>;
        if (part.bold) return <strong key={index}>{text}</strong>;
        if (part.italic) return <em key={index}>{text}</em>;
        return <span key={index}>{text}</span>;
      })}
    </>
  );
}

/**
 * A bio paragraph; "## " starts a heading, "### " a small caption (a closing note when last), "> " a quotation,
 * and lines starting "- " or "1. " a list.
 * Personalities and holy places in the text carry the same notes as in the songs.
 */
function BioParagraph({ value, isLast, authorId }: { value: string; isLast: boolean; authorId: string }) {
  if (value.startsWith("## ")) return <h2 className="author-bio-heading">{value.slice(3)}</h2>;
  if (value.startsWith("### ")) return <p className={isLast ? "author-bio-note" : "author-bio-caption"}>{value.slice(4)}</p>;
  if (value.startsWith("> ")) return <blockquote className="author-bio-quote"><p><BioInline value={value.slice(2)} authorId={authorId} /></p></blockquote>;
  const list = parseBioList(value);
  if (list) {
    const items = list.items.map((item, index) => <li key={index}><BioInline value={item} authorId={authorId} /></li>);
    return list.ordered ? <ol className="author-bio-list">{items}</ol> : <ul className="author-bio-list">{items}</ul>;
  }
  return <p><BioInline value={value} authorId={authorId} /></p>;
}

function AuthorContent({ author: published }: { author: Author }) {
  const author = useLiveAuthor(published);
  const isAdmin = useIsAdmin();
  const { songs, status } = useSongLibrary();
  const { copy } = useTranslation();
  usePageMeta(author.name, author.summary);
  const bioBlocks = useMemo(() => joinBioLists(author.bio), [author.bio]);
  const names = useMemo(() => new Set(author.names.map((name) => name.normalize("NFC").trim())), [author]);
  const authorSongs = useMemo(() => songs.filter((song) => song.poet && names.has(song.poet.normalize("NFC").trim())), [names, songs]);
  const honourSongs = useMemo(() => (author.songIds ?? []).map((id) => songs.find((song) => song.id === id)).filter((song): song is NonNullable<typeof song> => Boolean(song)), [author, songs]);
  const isPoet = author.names.length > 0;
  const libraryHref = isPoet ? `/?author=${encodeURIComponent(author.names[0])}#search` : "/";
  const countLabel = authorSongs.length === 1 ? copy.author.songCountOne : copy.author.songCount.replace("{count}", String(authorSongs.length));

  return (
    <article className="author-page">
      <header className="author-header">
        {author.portrait ? <PortraitViewer author={author} /> : <AuthorPortrait author={author} variant="tall" />}
        <div className="author-header-copy">
          <Link href="/vaisnavas" className="eyebrow author-eyebrow-link">{isPoet ? copy.author.eyebrow : copy.author.vaisnavaEyebrow} · {copy.author.allVaisnavas}</Link>
          <h1 translate="no">{author.name}</h1>
          <p className="author-role">{author.role}</p>
          {(author.dates || author.place) && <p className="author-facts">{[author.dates, author.place].filter(Boolean).join(" · ")}</p>}
          <p className="author-summary">{author.summary}</p>
        </div>
      </header>

      {isAdmin && <AuthorPicturesEditor author={author} />}

      <section className="author-bio">
        {bioBlocks.map((paragraph, index) => <BioParagraph key={index} value={paragraph} isLast={index === bioBlocks.length - 1} authorId={author.id} />)}
        {author.sources.length > 0 && (
          <p className="author-sources">
            {copy.author.sources}:{" "}
            {author.sources.map((url, index) => (
              <span key={url}>{index > 0 && ", "}<a href={url} target="_blank" rel="noreferrer">{new URL(url).hostname.replace(/^www\./, "")}</a></span>
            ))}
          </p>
        )}
      </section>

      {isPoet && <section className="author-songs" aria-labelledby="author-songs-heading">
        <div className="section-heading">
          <div>
            <span className="eyebrow">{countLabel}</span>
            <h2 id="author-songs-heading">{copy.author.songsTitle}</h2>
          </div>
          <Link href={libraryHref} className="text-action">{copy.author.showInLibrary}</Link>
        </div>
        {status === "ready" ? (
          <div className="favorites-song-list">
            {authorSongs.map((song) => <SongListItem song={song} key={song.id} />)}
          </div>
        ) : (
          <div className="paper-spinner" aria-hidden="true" />
        )}
      </section>}

      {honourSongs.length > 0 && (
        <section className="author-songs" aria-labelledby="author-honour-heading">
          <div className="section-heading">
            <div>
              <span className="eyebrow">{honourSongs.length === 1 ? copy.author.songCountOne : copy.author.songCount.replace("{count}", String(honourSongs.length))}</span>
              <h2 id="author-honour-heading">{copy.author.honourTitle}</h2>
            </div>
          </div>
          <div className="favorites-song-list">
            {honourSongs.map((song) => <SongListItem song={song} key={song.id} />)}
          </div>
        </section>
      )}
    </article>
  );
}

export default function AuthorPage() {
  const [, params] = useRoute("/author/:id");
  const { copy } = useTranslation();
  // Read the drafts, so a Vaiṣṇava just added in the admin tools is found.
  useDrafts();
  const author = params ? findAuthorById(params.id) : undefined;
  return (
    <AppShell>
      {author ? <AuthorContent author={author} /> : (
        <section className="favorites-empty author-page">
          <LibraryBig size={23} aria-hidden="true" />
          <h2>{copy.author.notFoundTitle}</h2>
          <p>{copy.author.notFoundDetail}</p>
          <Link href="/" className="text-action">{copy.author.backToLibrary}</Link>
        </section>
      )}
    </AppShell>
  );
}
