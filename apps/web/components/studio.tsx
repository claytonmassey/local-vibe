"use client";

import { useEffect, useRef, useState } from "react";
import { cleanPostBody, formatCivilDate } from "@marketmap/domain";
import { CopyButton } from "./actions";
import { DraftPostButton, FacebookPreview } from "./draft-post-modal";
import { IconClose } from "./icons";
import { uploadDraftImageFile } from "@/lib/upload-draft-image";

type DraftModeration = { allowed: boolean; summary: string; issues: string[]; source: "agent" | "rules" };
type Draft = {
  id: string;
  title: string;
  body: string;
  reminders: string[];
  revision: number;
  groupId: string | null;
  groupUrl: string | null;
  groupName: string | null;
  date: string;
  version: number;
  imageUrl: string | null;
  createdAt: string;
  updatedAt: string;
  moderation: DraftModeration | null;
};

async function send(path: string, init?: RequestInit) {
  const headers = new Headers(init?.headers);
  if (init?.body && !(init.body instanceof FormData) && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  const response = await fetch(path, { ...init, credentials: "same-origin", headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error?.message || "Try again.");
  return data;
}

function formatWhen(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function wasEdited(item: Draft) {
  return Boolean(item.updatedAt && item.createdAt && item.updatedAt !== item.createdAt);
}

function postSnippet(body: string) {
  return cleanPostBody(body).replace(/\s+/g, " ").trim() || "Untitled post";
}

export function Studio({
  date,
  themeName,
  tone,
  initial,
  businessName,
  hasBusiness,
}: {
  date: string;
  themeName: string;
  tone: string;
  initial: Draft[];
  businessName: string;
  hasBusiness: boolean;
}) {
  const previewDialog = useRef<HTMLDialogElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [posts, setPosts] = useState<Draft[]>(initial);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [body, setBody] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [localImage, setLocalImage] = useState<string | null>(null);
  const [imageStamp, setImageStamp] = useState(0);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const active = posts.find((item) => item.id === activeId) ?? null;
  const previewImage = localImage || (active?.imageUrl ? `${active.imageUrl}?v=${imageStamp}` : null);

  async function load(keepId?: string | null) {
    const result = await send("/api/v1/drafts/all");
    const items = (result.items ?? []) as Draft[];
    setPosts(items);
    if (keepId) {
      const latest = items.find((item) => item.id === keepId) ?? null;
      setActiveId(latest?.id ?? null);
      setBody(cleanPostBody(latest?.body ?? ""));
      setSaved(false);
      setLocalImage(null);
    }
  }

  useEffect(() => {
    if (!active?.groupId || active.moderation) return;
    void send(`/api/v1/drafts/${active.id}/moderate`, { method: "POST" })
      .then((next) => setPosts((current) => current.map((item) => item.id === active.id ? { ...item, moderation: next.moderation ?? null } : item)))
      .catch((err) => setError(err instanceof Error ? err.message : "The rules check could not finish."));
  }, [active?.id, active?.groupId, active?.moderation]);

  function openPost(item: Draft) {
    setActiveId(item.id);
    setBody(cleanPostBody(item.body));
    setSaved(false);
    setLocalImage(null);
    setError(null);
  }

  async function save() {
    if (!active) return;
    setPending(true);
    setError(null);
    try {
      const next = await send(`/api/v1/drafts/${active.id}`, {
        method: "PATCH",
        body: JSON.stringify({ body, revision: active.revision }),
      });
      setPosts((current) => current.map((item) => item.id === active.id ? { ...item, body: next.body, revision: next.revision, updatedAt: next.updatedAt || new Date().toISOString(), moderation: next.moderation ?? item.moderation } : item));
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed. Your text is still in the box.");
    } finally {
      setPending(false);
    }
  }

  async function uploadImage(file: File) {
    if (!active) return;
    setPending(true);
    setUploadProgress(1);
    setError(null);
    try {
      const { prepared, saved: next } = await uploadDraftImageFile(active.id, file, setUploadProgress);
      setLocalImage(URL.createObjectURL(prepared));
      setImageStamp(Date.now());
      setPosts((current) => current.map((item) => item.id === active.id ? { ...item, imageUrl: next.imageUrl } : item));
    } catch (err) {
      setError(err instanceof Error ? err.message : "The image could not be saved.");
    } finally {
      setPending(false);
      setUploadProgress(null);
    }
  }

  async function removeImage() {
    if (!active) return;
    setPending(true);
    setError(null);
    try {
      await send(`/api/v1/drafts/${active.id}/image`, { method: "DELETE" });
      setLocalImage(null);
      setPosts((current) => current.map((item) => item.id === active.id ? { ...item, imageUrl: null } : item));
    } catch (err) {
      setError(err instanceof Error ? err.message : "The image could not be removed.");
    } finally {
      setPending(false);
    }
  }

  async function removePost() {
    if (!active) return;
    if (!window.confirm("Remove this post?")) return;
    setPending(true);
    setError(null);
    try {
      await send(`/api/v1/drafts/${active.id}`, { method: "DELETE" });
      setActiveId(null);
      setBody("");
      setLocalImage(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "The post could not be removed.");
    } finally {
      setPending(false);
    }
  }

  if (!hasBusiness) {
    return <div className="empty"><p>Add a business profile before drafting.</p></div>;
  }

  return (
    <div className="studio-library">
      <div className="studio-library-bar">
        <DraftPostButton
          date={date}
          themeName={themeName}
          tone={tone}
          businessName={businessName}
          hasBusiness={hasBusiness}
          chooseDays
          buttonLabel="Create new"
          onChanged={() => { void load(activeId).catch(() => undefined); }}
        />
      </div>
      {active ? (
        <section className="card stack studio-draft">
          <button type="button" className="btn quiet" onClick={() => { setActiveId(null); setLocalImage(null); void load(); }}>Back to posts</button>
          <p className="eyebrow">{formatCivilDate(active.date)}</p>
          <h2>{postSnippet(active.body)}</h2>
          <p className="meta">{active.groupName || "No group"} · Created {formatWhen(active.createdAt)}{wasEdited(active) ? ` · Edited ${formatWhen(active.updatedAt)}` : ""}</p>
          <div className="draft-image-card">
            {previewImage ? <img className="draft-image-thumb" src={previewImage} alt="Post image" /> : <span className="draft-image-empty" aria-hidden="true" />}
            <div className="draft-image-copy">
              <strong>{previewImage ? "Post image" : "No image yet"}</strong>
              <div className="draft-image-actions">
                <label className="draft-image-action">
                  {previewImage ? "Replace" : "Upload"}
                  <input
                    ref={fileInput}
                    type="file"
                    accept="image/*"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = "";
                      if (file) void uploadImage(file);
                    }}
                  />
                </label>
                {previewImage ? <button type="button" className="draft-image-remove" disabled={pending} onClick={() => void removeImage()}>Remove</button> : null}
              </div>
              {uploadProgress != null ? (
                <>
                  <div className="draft-image-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={uploadProgress} aria-label="Image upload progress">
                    <span style={{ width: `${uploadProgress}%` }} />
                  </div>
                  <p className="draft-image-progress-label">Uploading {uploadProgress}%</p>
                </>
              ) : null}
            </div>
          </div>
          <FacebookPreview businessName={businessName} groupName={active.groupName} body={body} imageSrc={previewImage} editable onChangeBody={(value) => { setBody(value); setSaved(false); }} />
          {active.moderation ? (
            <div className={active.moderation.allowed ? "draft-moderation pass" : "draft-moderation fail"} role="status">
              <strong>{active.moderation.allowed ? "Rules check passed" : "Rules check found issues"}</strong>
              <p>{active.moderation.summary}</p>
              {active.moderation.issues.length ? <ul>{active.moderation.issues.map((issue) => <li key={issue}>{issue}</li>)}</ul> : null}
            </div>
          ) : active.groupId ? <p className="meta">Checking this post against the group rules…</p> : null}
          <div className="btn-row">
            <button type="button" className="btn primary" onClick={() => previewDialog.current?.showModal()}>Preview post</button>
            <button type="button" className="btn ghost" disabled={pending} onClick={() => void save()}>{saved ? "Saved" : "Save edits"}</button>
            <CopyButton text={body} />
            <a className="btn ghost" href={active.groupUrl || "https://www.facebook.com/"} target="_blank" rel="noreferrer">Open Facebook</a>
            <button type="button" className="btn danger" disabled={pending} onClick={() => void removePost()}>Remove post</button>
          </div>
        </section>
      ) : posts.length ? (
        <div className="draft-post-list">
          {posts.map((item) => (
            <button key={item.id} type="button" className="draft-post-row" onClick={() => openPost(item)}>
              {item.imageUrl ? (
                <img className="draft-post-avatar" src={item.imageUrl} alt="" />
              ) : (
                <span className="draft-post-avatar empty" aria-hidden="true" />
              )}
              <span className="draft-post-copy">
                <strong>{postSnippet(item.body)}</strong>
                <span>{formatCivilDate(item.date)} · {item.groupName || "No group"}</span>
                <span className="draft-post-times">Created {formatWhen(item.createdAt)}{wasEdited(item) ? ` · Edited ${formatWhen(item.updatedAt)}` : ""}</span>
              </span>
            </button>
          ))}
        </div>
      ) : (
        <div className="empty">
          <h2>No posts yet</h2>
          <p className="muted">Create a post, pick the days it should run, then review it here.</p>
        </div>
      )}
      {error ? <p className="error" role="alert">{error}</p> : null}
      <dialog className="fb-preview-screen" ref={previewDialog} aria-labelledby="studio-preview-title">
        <div className="fb-preview-stage">
          <header className="fb-preview-bar">
            <p id="studio-preview-title">Facebook</p>
            <button type="button" className="icon-btn" aria-label="Close preview" onClick={() => previewDialog.current?.close()}>
              <IconClose />
            </button>
          </header>
          <FacebookPreview businessName={businessName} groupName={active?.groupName ?? null} body={body} imageSrc={previewImage} />
        </div>
      </dialog>
    </div>
  );
}
