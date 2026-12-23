"use client";

import {
  adminCardClass as cardClass,
  adminInputClass as inputClass,
  adminLabelClass as labelClass
} from "@/lib/admin-ui";

type AlbumForm = { title: string; slug: string; description: string };

type AlbumDetailsSectionProps = {
  form: AlbumForm;
  saving: boolean;
  error: string;
  onFormChange: (update: (form: AlbumForm) => AlbumForm) => void;
  onSave: () => void;
};

export default function AlbumDetailsSection({
  form,
  saving,
  error,
  onFormChange,
  onSave
}: AlbumDetailsSectionProps) {
  return (
    <section className={`${cardClass} flex flex-col gap-6`}>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="m-0 border-none text-chestnut dark:text-dark-text">Album Details</h2>
        <button
          type="button"
          className="rounded-lg bg-chestnut px-4 py-2.5 font-semibold text-desert-tan transition hover:bg-chestnut-dark disabled:opacity-60 dark:text-dark-text"
          disabled={saving}
          onClick={onSave}
        >
          {saving ? "Saving..." : "Save details"}
        </button>
      </header>

      <form className="flex flex-col gap-4" onSubmit={(event) => event.preventDefault()}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={labelClass}>Title</label>
            <input
              className={inputClass}
              value={form.title}
              onChange={(event) => onFormChange((current) => ({ ...current, title: event.target.value }))}
              placeholder="Album title"
            />
          </div>
          <div>
            <label className={labelClass}>Slug</label>
            <input
              className={inputClass}
              value={form.slug}
              onChange={(event) => onFormChange((current) => ({ ...current, slug: event.target.value }))}
              placeholder="album-url-slug"
            />
          </div>
        </div>
        <div>
          <label className={labelClass}>Description</label>
          <textarea
            className={inputClass}
            value={form.description}
            onChange={(event) => onFormChange((current) => ({ ...current, description: event.target.value }))}
            placeholder="Brief description"
            rows={2}
          />
        </div>
        {error && <p className="text-copper text-sm">{error}</p>}
      </form>
    </section>
  );
}
