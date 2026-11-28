/** The admin's bar, shown only when signed in: unpublished changes, Publish, a new note, and signing out. */

import { useEffect, useRef, useState } from "react";
import { CloudUpload, ExternalLink, GripVertical, LogOut, Plus, RotateCw, Undo2 } from "lucide-react";
import { Link } from "wouter";
import { useTranslation } from "@/i18n/LanguageContext";
import { adoptFaceOverrides, discardDrafts, draftCount, getDrafts, useDrafts } from "@/lib/admin/drafts";
import { useDeployState } from "@/lib/admin/deploy";
import { publishDrafts } from "@/lib/admin/publish";
import { ADMIN_CONFIG, signOut, useAdminSession } from "@/lib/admin/session";
import { clearFaceOverrides, useFaceOverrides } from "@/lib/portraitCrops";
import { ChangesReview } from "./ChangesReview";
import { NoteEditor, openNoteEditor } from "./NoteEditor";
import { TranslationEditor } from "./TranslationEditor";
import { RecordingsEditor } from "./RecordingsEditor";

const POSITION_KEY = "kirtan-guide.admin-bar-position";
type BarPosition = { left: number; top: number };

function readPosition(): BarPosition | null {
  try {
    const saved = JSON.parse(localStorage.getItem(POSITION_KEY) ?? "null");
    return saved && Number.isFinite(saved.left) && Number.isFinite(saved.top) ? saved : null;
  } catch {
    return null;
  }
}

/** Keeps the bar fully on screen. */
function clampPosition(position: BarPosition, bar: HTMLElement): BarPosition {
  const margin = 8;
  const maxLeft = Math.max(margin, window.innerWidth - bar.offsetWidth - margin);
  const maxTop = Math.max(margin, window.innerHeight - bar.offsetHeight - margin);
  return {
    left: Math.round(Math.min(Math.max(position.left, margin), maxLeft)),
    top: Math.round(Math.min(Math.max(position.top, margin), maxTop)),
  };
}

const COLLAPSED_KEY = "kirtan-guide.admin-bar-collapsed";

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * The bar is dragged by its grip to anywhere on screen, and a tap on the grip folds it into a round
 * button or opens it again. Both are remembered.
 */
function useDraggableBar() {
  const barRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<BarPosition | null>(readPosition);
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const dragRef = useRef<{ pointerId: number; dx: number; dy: number; startX: number; startY: number; moved: boolean } | null>(null);

  useEffect(() => {
    if (!position) return;
    const keepOnScreen = () => {
      const bar = barRef.current;
      if (!bar) return;
      setPosition((current) => {
        if (!current) return current;
        const next = clampPosition(current, bar);
        return next.left === current.left && next.top === current.top ? current : next;
      });
    };
    keepOnScreen();
    window.addEventListener("resize", keepOnScreen);
    return () => window.removeEventListener("resize", keepOnScreen);
  }, [position !== null, collapsed]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = (next: BarPosition | null) => {
    try {
      if (next) localStorage.setItem(POSITION_KEY, JSON.stringify(next));
      else localStorage.removeItem(POSITION_KEY);
    } catch { /* the place is just not remembered */ }
  };

  const toggleCollapsed = () => {
    setCollapsed((current) => {
      try { localStorage.setItem(COLLAPSED_KEY, current ? "0" : "1"); } catch { /* not remembered */ }
      return !current;
    });
  };

  const handleProps = {
    onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
      const bar = barRef.current;
      if (!bar || (event.pointerType === "mouse" && event.button !== 0)) return;
      const rect = bar.getBoundingClientRect();
      dragRef.current = { pointerId: event.pointerId, dx: event.clientX - rect.left, dy: event.clientY - rect.top, startX: event.clientX, startY: event.clientY, moved: false };
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove: (event: React.PointerEvent<HTMLElement>) => {
      const drag = dragRef.current;
      const bar = barRef.current;
      if (!drag || !bar || drag.pointerId !== event.pointerId) return;
      if (!drag.moved && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 6) return;
      drag.moved = true;
      setPosition(clampPosition({ left: event.clientX - drag.dx, top: event.clientY - drag.dy }, bar));
    },
    onPointerUp: (event: React.PointerEvent<HTMLElement>) => {
      const drag = dragRef.current;
      if (drag?.pointerId !== event.pointerId) return;
      dragRef.current = null;
      if (drag.moved) setPosition((current) => { save(current); return current; });
      else toggleCollapsed();
    },
    onPointerCancel: () => { dragRef.current = null; },
    // Keyboard: Enter or Space folds and opens the bar (a pointer tap is handled on pointer up).
    onClick: (event: React.MouseEvent<HTMLElement>) => { if (event.detail === 0) toggleCollapsed(); },
  };

  const style: React.CSSProperties | undefined = position
    ? { left: position.left, top: position.top, right: "auto", bottom: "auto" }
    : undefined;
  return { barRef, style, handleProps, collapsed };
}

export function AdminBar() {
  const { copy } = useTranslation();
  const t = copy.admin;
  const session = useAdminSession();
  const drafts = useDrafts();
  const overrides = useFaceOverrides();
  const [status, setStatus] = useState<{ text: string; error?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const deploy = useDeployState();
  const { barRef, style, handleProps, collapsed } = useDraggableBar();
  if (!session) return null;

  if (session.canPush !== true) {
    return (
      <div className="admin-bar is-limited" role="status">
        <span>{session.canPush === false ? t.noAccess.replace("{login}", session.login ?? "") : t.checking}</span>
        <button type="button" onClick={signOut}><LogOut size={15} aria-hidden="true" />{t.signOut}</button>
      </div>
    );
  }

  const pending = (drafts.dirty ? draftCount(drafts) : 0) + Object.keys(overrides).length;
  const waiting = !drafts.dirty && draftCount(drafts) > 0;

  const publish = async () => {
    setBusy(true);
    setStatus({ text: t.publishing });
    try {
      if (Object.keys(overrides).length) adoptFaceOverrides(overrides);
      await publishDrafts(getDrafts(), session.login);
      setStatus(null);
      setReviewing(false);
    } catch (error) {
      setStatus({ text: `${t.publishFailed} ${(error as Error).message}`, error: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className={`admin-bar${collapsed ? " is-collapsed" : ""}`} role="region" aria-label={t.barLabel} ref={barRef} style={style}>
        <button type="button" className="admin-bar-grip" title={collapsed ? t.expandBar : t.collapseBar} aria-label={collapsed ? t.expandBar : t.collapseBar} aria-expanded={!collapsed} {...handleProps}><GripVertical size={16} aria-hidden="true" />{collapsed && pending > 0 && <span className="admin-bar-badge">{pending}</span>}</button>
        {!collapsed && (<>
        <Link href="/admin" className="admin-bar-who" title={session.login}>
          {session.avatarUrl && <img src={session.avatarUrl} alt="" />}
          <span>{t.admin}</span>
        </Link>
        {pending > 0 && !busy && !status?.error ? (
          <button type="button" className="admin-bar-status is-link" onClick={() => setReviewing(true)} title={t.review}>{t.pending.replace("{count}", String(pending))}</button>
        ) : (
          <span className="admin-bar-status" role="status">{status?.text ?? (deploy === "live" ? t.live : deploy === "slow" ? t.deploySlow : deploy === "building" || waiting ? t.waiting : t.noPending)}</span>
        )}
        {!pending && !status && deploy === "live" && (
          <button type="button" onClick={() => window.location.reload()} title={t.reload} aria-label={t.reload}><RotateCw size={15} aria-hidden="true" /></button>
        )}
        {!pending && !status && deploy === "slow" && (
          <a className="admin-bar-link" href={`https://github.com/${ADMIN_CONFIG.repo}/actions`} target="_blank" rel="noreferrer" title={t.deployDetails} aria-label={t.deployDetails}><ExternalLink size={15} aria-hidden="true" /></a>
        )}
        <button type="button" onClick={() => openNoteEditor("")} title={t.newNote} aria-label={t.newNote}><Plus size={15} aria-hidden="true" /></button>
        {pending > 0 && (
          <>
            <button type="button" disabled={busy} title={t.discard} aria-label={t.discard} onClick={() => { if (window.confirm(t.discardConfirm)) { discardDrafts(); clearFaceOverrides(); setStatus(null); } }}><Undo2 size={15} aria-hidden="true" /></button>
            <button type="button" className="is-primary" disabled={busy} onClick={() => setReviewing(true)}><CloudUpload size={15} aria-hidden="true" />{t.publish}</button>
          </>
        )}
        </>)}
      </div>
      {reviewing && <ChangesReview busy={busy} status={status} onPublish={publish} onClose={() => setReviewing(false)} />}
      <NoteEditor />
      <TranslationEditor />
      <RecordingsEditor />
    </>
  );
}
