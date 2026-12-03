/** The Vaiṣṇavas named in the guide: its poets and the personalities its songs honour, grouped by era. */

import { useState } from "react";
import { AppShell } from "@/components/AppShell";
import { NewAuthorEditor } from "@/components/admin/NewAuthorEditor";
import { AuthorPortrait } from "@/components/AuthorPortrait";
import { useTranslation } from "@/i18n/LanguageContext";
import { allAuthors, authorHref, isPublishedAuthor, VAISNAVA_GROUPS } from "@/lib/authors";
import { useDrafts } from "@/lib/admin/drafts";
import { useIsAdmin } from "@/lib/admin/session";
import { ChevronRight, Plus, Users } from "lucide-react";
import { usePageMeta } from "@/lib/pageMeta";
import { Link } from "wouter";

function VaisnavasContent() {
  const { copy } = useTranslation();
  usePageMeta(copy.vaisnavas.title);
  const isAdmin = useIsAdmin();
  const [adding, setAdding] = useState(false);
  // Read the drafts so new Vaiṣṇavas added here show at once.
  const drafts = useDrafts();
  void drafts;
  const authors = allAuthors();
  return (
    <div className="favorites-page vaisnavas-page">
      <header className="favorites-header">
        <span className="eyebrow">{copy.vaisnavas.eyebrow}</span>
        <h1>{copy.vaisnavas.title}<br /><em>{copy.vaisnavas.titleEmphasis}</em></h1>
        <p>{copy.vaisnavas.lede}</p>
        <div className="favorites-count">
          <Users size={18} aria-hidden="true" />
          <strong>{authors.length}</strong>
          <span>{copy.vaisnavas.count}</span>
        </div>
        {isAdmin && <button type="button" className="text-action vaisnavas-add" onClick={() => setAdding(true)}><Plus size={16} aria-hidden="true" />{copy.admin.newVaisnava}</button>}
      </header>
      {VAISNAVA_GROUPS.map((group) => {
        const people = authors.filter((author) => author.group === group);
        if (!people.length) return null;
        return (
          <section className="vaisnava-group" key={group} aria-labelledby={`vaisnava-group-${group}`}>
            <h2 id={`vaisnava-group-${group}`} className="eyebrow">{copy.vaisnavas.groups[group]}</h2>
            <ul className="vaisnava-list">
              {people.map((person) => (
                <li key={person.id}>
                  <Link href={authorHref(person)} className="vaisnava-row">
                    <AuthorPortrait author={person} />
                    <span className="vaisnava-row-text">
                      <strong translate="no">{person.name}</strong>
                      <small>{[person.role, person.dates].filter(Boolean).join(" · ")}{!isPublishedAuthor(person.id) && <em className="vaisnava-row-draft"> · {copy.admin.newVaisnavaDraft}</em>}</small>
                    </span>
                    <ChevronRight size={16} aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {adding && <NewAuthorEditor onClose={() => setAdding(false)} />}
      <p className="vaisnavas-adjust"><Link href="/portraits">{copy.portraitCrops.link}</Link> · <Link href="/admin">{copy.portraitCrops.adminLink}</Link></p>
    </div>
  );
}

export default function VaisnavasPage() {
  return <AppShell><VaisnavasContent /></AppShell>;
}
