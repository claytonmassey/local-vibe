"use client";

import { useState } from "react";
import { cleanPostBody } from "@marketmap/domain";
import { CopyButton } from "./actions";
import { FacebookPreview } from "./draft-post-modal";

type GroupOption = { id: string; name: string };
type Draft = { id: string; title: string; body: string; reminders: string[]; revision: number; groupUrl: string | null; groupName?: string | null; writer?: "agent" | "template"; imageUrl?: string | null };

export function Studio({
  date,
  themeName,
  themePrompt,
  tone,
  groups,
  initialGroupId,
  planItemId,
  initial,
  businessName,
}: {
  date: string;
  themeName: string;
  themePrompt: string;
  tone: string;
  groups: GroupOption[];
  initialGroupId?: string;
  planItemId?: string;
  initial: Draft | null;
  businessName: string;
}) {
  const [draft, setDraft] = useState<Draft | null>(initial);
  const [body, setBody] = useState(cleanPostBody(initial?.body ?? ""));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [editing, setEditing] = useState(false);

  async function generate(form: FormData) {
    setPending(true);
    setError(null);
    setSaved(false);
    try {
      const response = await fetch("/api/v1/drafts/generate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          date,
          tone: form.get("tone"),
          talkingPoints: form.get("talkingPoints") || "",
          groupId: form.get("groupId") || undefined,
          planItemId,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || "The draft could not be written.");
      setDraft(data);
      setBody(cleanPostBody(data.body));
      setReviewing(true);
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Try again.");
    } finally {
      setPending(false);
    }
  }

  async function save() {
    if (!draft) return false;
    setPending(true);
    setError(null);
    try {
      const response = await fetch(`/api/v1/drafts/${draft.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ body, revision: draft.revision }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || "Save failed. Your text is still in the box.");
      setDraft({ ...draft, body: data.body, revision: data.revision });
      setSaved(true);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Try again.");
      return false;
    } finally {
      setPending(false);
    }
  }

  async function approve() {
    if (!draft) return;
    if (body !== draft.body && !(await save())) return;
    setReviewing(false);
    setEditing(false);
  }

  async function remove() {
    if (!draft) return;
    if (!window.confirm("Remove this post?")) return;
    setPending(true);
    setError(null);
    try {
      const response = await fetch(`/api/v1/drafts/${draft.id}`, { method: "DELETE" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error?.message || "The post could not be removed.");
      setDraft(null);
      setBody("");
      setReviewing(false);
      setEditing(false);
      setSaved(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The post could not be removed.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="studio">
      <form
        className="card stack studio-form"
        onSubmit={(event) => {
          event.preventDefault();
          void generate(new FormData(event.currentTarget));
        }}
      >
        <div className="studio-intro">
          <p className="eyebrow">{themeName}</p>
          <h2>Write the post</h2>
          <p className="muted">{themePrompt}</p>
        </div>
        <label className="field">
          <span>Group</span>
          <select name="groupId" defaultValue={groups.some((group) => group.id === initialGroupId) ? initialGroupId : ""}>
            <option value="">No group yet</option>
            {groups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
          </select>
          <p className="meta">{groups.length === 0 ? "Join a group and it will show here." : "The draft can follow that group’s rules."}</p>
        </label>
        <label className="field">
          <span>Tone</span>
          <select name="tone" defaultValue={tone}>
            {["Friendly", "Professional", "Warm", "Direct"].map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        <label className="field">
          <span>Talking points</span>
          <textarea name="talkingPoints" placeholder="A detail you want included." />
          <p className="meta">Optional. Leave this blank and no testimonial or offer will be invented.</p>
        </label>
        <button className="btn primary" disabled={pending}>{pending ? "Creating the post…" : "Create post"}</button>
        {error ? <p className="error" role="alert">{error}</p> : null}
      </form>
      <section className="card stack studio-draft">
        <p className="eyebrow">{reviewing ? "Review post" : "Draft"}</p>
        {draft && reviewing ? (
          <>
            <p>Approve this post, edit it, or remove it.</p>
            <FacebookPreview businessName={businessName} groupName={draft.groupName ?? null} body={body} imageSrc={draft.imageUrl ?? null} />
            {editing ? <textarea value={body} onChange={(event) => { setBody(event.target.value); setSaved(false); }} aria-label="Draft text" /> : null}
            <div className="btn-row">
              <button className="btn primary" type="button" disabled={pending} onClick={() => void approve()}>Approve</button>
              <button className="btn ghost" type="button" disabled={pending} onClick={() => setEditing(true)}>Edit</button>
              <button className="btn danger" type="button" disabled={pending} onClick={() => void remove()}>Remove</button>
            </div>
          </>
        ) : draft ? (
          <>
            <h2>{draft.title}</h2>
            {draft.groupName ? <p className="meta">{draft.groupName}</p> : null}
            {draft.writer === "agent" ? <p className="meta">Written by the agent.</p> : null}
            <textarea value={body} onChange={(event) => { setBody(event.target.value); setSaved(false); }} aria-label="Draft text" />
            <div className="btn-row">
              <button className="btn primary" type="button" disabled={pending} onClick={() => void save()}>{saved ? "Saved" : "Save edits"}</button>
              <CopyButton text={body} />
              {draft.groupUrl ? <a className="btn ghost" href={draft.groupUrl} target="_blank" rel="noreferrer">Open group</a> : null}
              <button className="btn danger" type="button" disabled={pending} onClick={() => void remove()}>Remove post</button>
            </div>
          </>
        ) : (
          <div className="empty">
            <h2>Nothing drafted yet</h2>
            <p className="muted">Write a post when you are ready. If it fails, what you typed stays in the form.</p>
          </div>
        )}
      </section>
    </div>
  );
}
