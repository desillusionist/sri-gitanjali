/** The admin's form for a new Vaiṣṇava: the essentials first; pictures and biography follow on their page. */

import { useState } from "react";
import { X } from "lucide-react";
import { useLocation } from "wouter";
import { useTranslation } from "@/i18n/LanguageContext";
import { authorIdFromName, VAISNAVA_GROUPS, type VaisnavaGroup } from "@/lib/authors";
import { addAuthor } from "@/lib/admin/drafts";

export function NewAuthorEditor({ onClose }: { onClose: () => void }) {
  const { copy } = useTranslation();
  const t = copy.admin;
  const [, navigate] = useLocation();
  const [form, setForm] = useState({ name: "", group: "saraswat" as VaisnavaGroup, role: "", dates: "", place: "", summary: "", names: "" });
  const [problem, setProblem] = useState<string | null>(null);
  const field = (key: Exclude<keyof typeof form, "group">) => ({ value: form[key], onChange: (event: { target: { value: string } }) => setForm({ ...form, [key]: event.target.value }) });
  const id = form.name.trim() ? authorIdFromName(form.name) : "";

  const save = () => {
    if (!form.name.trim()) return setProblem(t.textNeedsName);
    addAuthor(id, {
      name: form.name.trim(),
      group: form.group,
      role: form.role.trim(),
      dates: form.dates.trim(),
      place: form.place.trim(),
      summary: form.summary.trim(),
      names: form.names.split("\n").map((line) => line.trim()).filter(Boolean),
    });
    onClose();
    navigate(`/author/${id}`);
  };

  return (
    <div className="crop-editor" role="dialog" aria-modal="true" aria-label={t.newVaisnava}>
      <form className="crop-editor-panel admin-pictures-info admin-text-editor" onSubmit={(event) => { event.preventDefault(); save(); }}>
        <header>
          <strong>{t.newVaisnava}</strong>
          <button type="button" className="crop-editor-icon" onClick={onClose} aria-label={copy.portraitCrops.cancel}><X size={18} /></button>
        </header>
        <label>{t.textName}<input {...field("name")} autoFocus placeholder="Śrīla …" /><small>{id ? t.newVaisnavaAddress.replace("{id}", id) : t.newVaisnavaHint}</small></label>
        <label>{t.newVaisnavaGroup}
          <select value={form.group} onChange={(event) => setForm({ ...form, group: event.target.value as VaisnavaGroup })}>
            {VAISNAVA_GROUPS.map((group) => <option key={group} value={group}>{copy.vaisnavas.groups[group]}</option>)}
          </select>
        </label>
        <label>{t.textRole}<input {...field("role")} /></label>
        <label>{t.textDates}<input {...field("dates")} /></label>
        <label>{t.textPlace}<input {...field("place")} /></label>
        <label>{t.textSummary}<textarea rows={3} {...field("summary")} /></label>
        <label>{t.newVaisnavaPoetNames}<textarea rows={2} {...field("names")} /><small>{t.newVaisnavaPoetNamesHint}</small></label>
        {problem && <p className="admin-pictures-note is-error" role="alert">{problem}</p>}
        <div className="crop-editor-actions">
          <button type="button" onClick={onClose}>{copy.portraitCrops.cancel}</button>
          <button type="submit" className="is-primary">{t.newVaisnavaCreate}</button>
        </div>
      </form>
    </div>
  );
}
