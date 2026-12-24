"use client";

import { useEffect, useRef, useState } from "react";
import { cleanPostBody } from "@marketmap/domain";
import { CopyButton } from "@/components/actions";
import { IconClose } from "@/components/icons";

type GroupOption = {
  id: string;
  name: string;
  ruleSummary: string;
  statusLabel: string;
  promotionStatus: string;
  postingLabel: string;
  postingFrequency: string;
  conditions: string;
  approvalRequired: boolean | null;
};
type DraftModeration = { allowed: boolean; summary: string; issues: string[]; source: "agent" | "rules" };
type DraftVersion = {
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
  rules: GroupOption | null;
  moderation: DraftModeration | null;
};

async function send(path: string, init?: RequestInit) {
  const headers = new Headers(init?.headers);
  if (init?.body && !(init.body instanceof FormData) && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  const response = await fetch(path, {
    ...init,
    credentials: "same-origin",
    headers,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error?.message || "Try again.");
  return data;
}

function initials(name: string) {
  return name.split(/\s+/).map((word) => word.replace(/[^A-Za-z]/g, "")[0] ?? "").filter(Boolean).slice(0, 2).join("").toUpperCase() || "PL";
}

function postLabel(item: DraftVersion, items: DraftVersion[]) {
  const name = item.groupName || "No group";
  const same = items.filter((entry) => (entry.groupName || "No group") === name);
  return same.length > 1 ? `${name} · ${item.version}` : name;
}

function selectedGroupsLabel(count: number) {
  if (!count) return "Choose";
  return count === 1 ? "1 selected" : `${count} selected`;
}

function formatWhen(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function wasEdited(item: DraftVersion) {
  return Boolean(item.updatedAt && item.createdAt && item.updatedAt !== item.createdAt);
}

function postSnippet(body: string) {
  return cleanPostBody(body).replace(/\s+/g, " ").trim() || "Untitled post";
}

export function FacebookPreview({ businessName, groupName, body, imageSrc }: { businessName: string; groupName: string | null; body: string; imageSrc: string | null }) {
  return (
    <article className="fb-preview" aria-label="Facebook post mockup">
      <header className="fb-preview-head">
        <span className="fb-preview-avatar" aria-hidden="true">{initials(businessName)}</span>
        <div>
          <strong>{businessName}</strong>
          <span>{groupName ? `${groupName} · Just now` : "Just now · Facebook"}</span>
        </div>
      </header>
      <p className="fb-preview-copy">{cleanPostBody(body) || "Your post text will show here."}</p>
      {imageSrc ? <img src={imageSrc} alt="" /> : null}
      <div className="fb-preview-actions" aria-hidden="true">
        <span>Like</span>
        <span>Comment</span>
        <span>Share</span>
      </div>
    </article>
  );
}

export function DraftPostButton({
  date,
  themeName,
  tone,
  businessName = "Your business",
  hasBusiness,
  autoOpen = false,
}: {
  date: string;
  themeName: string;
  tone: string;
  businessName?: string;
  hasBusiness: boolean;
  autoOpen?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const groupsDialog = useRef<HTMLDialogElement>(null);
  const rulesDialog = useRef<HTMLDialogElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const reviewBodyInput = useRef<HTMLTextAreaElement>(null);
  const [groups, setGroups] = useState<GroupOption[]>([]);
  const [versions, setVersions] = useState<DraftVersion[]>([]);
  const [groupIds, setGroupIds] = useState<string[]>([]);
  const [talkingPoints, setTalkingPoints] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wrote, setWrote] = useState(false);
  const [localImage, setLocalImage] = useState<string | null>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [reviewIds, setReviewIds] = useState<string[]>([]);
  const [reviewIndex, setReviewIndex] = useState(0);
  const [reviewBody, setReviewBody] = useState("");
  const [editingReview, setEditingReview] = useState(false);
  const reviewing = reviewIds.length > 0;
  const reviewPost = versions.find((item) => item.id === reviewIds[reviewIndex]) ?? null;

  async function load() {
    const [result, available] = await Promise.all([
      send(`/api/v1/drafts/day?date=${encodeURIComponent(date)}`),
      send(`/api/v1/drafts/groups?date=${encodeURIComponent(date)}`),
    ]);
    const items = (result.items ?? []) as DraftVersion[];
    const nextGroups = (available.items ?? []) as GroupOption[];
    setGroups(nextGroups);
    setGroupIds((current) => current.filter((id) => nextGroups.some((group) => group.id === id)));
    setVersions(items);
    return items;
  }

  function open() {
    setError(null);
    setWrote(false);
    setReviewIds([]);
    setReviewIndex(0);
    setEditingReview(false);
    dialog.current?.showModal();
    if (!hasBusiness) return;
    void load().catch((err) => setError(err instanceof Error ? err.message : "Could not load drafts."));
  }

  function closeDraft() {
    groupsDialog.current?.close();
    rulesDialog.current?.close();
    dialog.current?.close();
  }

  function startReview(ids: string[], items: DraftVersion[]) {
    const first = items.find((item) => item.id === ids[0]) ?? null;
    setReviewIds(ids);
    setReviewIndex(0);
    setReviewBody(cleanPostBody(first?.body ?? ""));
    setEditingReview(false);
    setWrote(false);
  }

  function finishReview() {
    setReviewIds([]);
    setReviewIndex(0);
    setReviewBody("");
    setEditingReview(false);
    setWrote(true);
  }

  function showReviewAt(ids: string[], index: number, items: DraftVersion[]) {
    if (!ids.length || index >= ids.length) {
      finishReview();
      return;
    }
    const next = items.find((item) => item.id === ids[index]) ?? null;
    setReviewIds(ids);
    setReviewIndex(index);
    setReviewBody(cleanPostBody(next?.body ?? ""));
    setEditingReview(false);
  }

  useEffect(() => {
    if (autoOpen) open();
    // Open once when Home sends the planner here with the modal requested.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpen, date]);

  useEffect(() => {
    if (!editingReview || !reviewBodyInput.current) return;
    reviewBodyInput.current.scrollTop = 0;
    reviewBodyInput.current.setSelectionRange(0, 0);
    reviewBodyInput.current.focus();
  }, [editingReview]);

  function toggleGroup(id: string) {
    setGroupIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  }

  async function generate() {
    setPending(true);
    setError(null);
    setWrote(false);
    try {
      const createdIds: string[] = [];
      const targets = groupIds.length ? groupIds : [undefined];
      for (const groupId of targets) {
        const created = await send("/api/v1/drafts/generate", {
          method: "POST",
          body: JSON.stringify({ date, tone, talkingPoints, groupId }),
        });
        if (pendingFile && created.id) {
          const form = new FormData();
          form.append("file", pendingFile);
          await send(`/api/v1/drafts/${created.id}/image`, {
            method: "POST",
            body: form,
          });
        }
        if (created.id) createdIds.push(created.id);
      }
      const items = await load();
      setLocalImage(null);
      setPendingFile(null);
      startReview(createdIds, items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The draft could not be written.");
    } finally {
      setPending(false);
    }
  }

  async function saveReviewEdits() {
    if (!reviewPost) return;
    if (reviewBody === reviewPost.body) return;
    const next = await send(`/api/v1/drafts/${reviewPost.id}`, {
      method: "PATCH",
      body: JSON.stringify({ body: reviewBody, revision: reviewPost.revision }),
    });
    setVersions((current) => current.map((item) => item.id === reviewPost.id ? { ...item, body: next.body, revision: next.revision, updatedAt: next.updatedAt || new Date().toISOString(), moderation: next.moderation ?? item.moderation } : item));
  }

  async function approveReview() {
    if (!reviewPost) return;
    setPending(true);
    setError(null);
    try {
      await saveReviewEdits();
      const items = await load();
      showReviewAt(reviewIds, reviewIndex + 1, items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The post could not be approved.");
    } finally {
      setPending(false);
    }
  }

  async function removeReview() {
    if (!reviewPost) return;
    if (!window.confirm("Remove this post?")) return;
    setPending(true);
    setError(null);
    try {
      await send(`/api/v1/drafts/${reviewPost.id}`, { method: "DELETE" });
      const remaining = reviewIds.filter((id) => id !== reviewPost.id);
      const items = await load();
      showReviewAt(remaining, reviewIndex, items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The post could not be removed.");
    } finally {
      setPending(false);
    }
  }

  async function uploadImage(file: File) {
    if (file.size > 5_000_000) {
      setError("Choose an image under 5 MB.");
      return;
    }
    setLocalImage(URL.createObjectURL(file));
    setPendingFile(file);
    setError(null);
  }

  const selectedGroups = groups.filter((group) => groupIds.includes(group.id));
  const ruleCards = selectedGroups;
  const writeLabel = pending
    ? (groupIds.length > 1 ? "Creating the posts…" : "Creating the post…")
    : groupIds.length > 1
      ? `Create ${groupIds.length} posts`
      : "Create post";

  return (
    <>
      <button type="button" className="btn primary" onClick={open}>Draft a post</button>
      <dialog className="modal group-modal draft-post-modal" ref={dialog} aria-labelledby="draft-post-title">
        <div className="draft-post">
          <header className="draft-post-head">
            <div>
              <p className="eyebrow">{themeName}</p>
              <h2 id="draft-post-title">{reviewing ? "Review post" : "Draft a post"}</h2>
              {reviewing && reviewIds.length > 1 ? <p className="meta">{reviewIndex + 1} of {reviewIds.length}</p> : null}
            </div>
            <button type="button" className="icon-btn" aria-label="Close" onClick={closeDraft}>
              <IconClose />
            </button>
          </header>
          {!hasBusiness ? <p className="notice">Add a business profile before drafting.</p> : reviewing && reviewPost ? (
            <div className="draft-review">
              <p className="draft-review-ask">Approve this post, edit it, or remove it.</p>
              <FacebookPreview businessName={businessName} groupName={reviewPost.groupName} body={reviewBody} imageSrc={reviewPost.imageUrl} />
              {editingReview ? (
                <textarea
                  ref={reviewBodyInput}
                  value={reviewBody}
                  onChange={(event) => setReviewBody(event.target.value)}
                  aria-label="Draft text"
                />
              ) : null}
              <div className="btn-row">
                <button type="button" className="btn primary" disabled={pending} onClick={() => void approveReview()}>Approve</button>
                <button
                  type="button"
                  className="btn ghost"
                  disabled={pending}
                  onClick={() => setEditingReview(true)}
                >
                  Edit
                </button>
                <button type="button" className="btn danger" disabled={pending} onClick={() => void removeReview()}>Remove</button>
              </div>
            </div>
          ) : (
            <>
              <div className="draft-group-tools">
                <button type="button" className="draft-group-trigger" onClick={() => groupsDialog.current?.showModal()}>
                  <strong>Groups</strong>
                  <span>{selectedGroups.length || "Choose"}</span>
                </button>
                {ruleCards.length ? (
                  <button type="button" className="draft-group-trigger" onClick={() => rulesDialog.current?.showModal()}>
                    <strong>Rules</strong>
                  </button>
                ) : null}
              </div>
              <label className="field">
                <span>Talking points</span>
                <textarea value={talkingPoints} onChange={(event) => setTalkingPoints(event.target.value)} placeholder="A detail you want included." />
              </label>
              <div className="draft-image-card">
                {localImage ? <img className="draft-image-thumb" src={localImage} alt="Post image" /> : <span className="draft-image-empty" aria-hidden="true" />}
                <div className="draft-image-copy">
                  <strong>{localImage ? "Post image" : "No image yet"}</strong>
                  <div className="draft-image-actions">
                    <label className="draft-image-action">
                      {localImage ? "Replace" : "Upload"}
                      <input
                        ref={fileInput}
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          event.target.value = "";
                          if (file) void uploadImage(file).catch((err) => setError(err instanceof Error ? err.message : "The image could not be read."));
                        }}
                      />
                    </label>
                    {localImage ? <button type="button" className="draft-image-remove" disabled={pending} onClick={() => { setLocalImage(null); setPendingFile(null); }}>Remove</button> : null}
                  </div>
                </div>
              </div>
              <button type="button" className="btn primary" disabled={pending} onClick={() => void generate()}>
                {writeLabel}
              </button>
              {wrote ? <p className="meta">Post approved. Open Post to copy it or share it.</p> : (
                <p className="meta">Write a post for each group you want to share with today, then review the preview.</p>
              )}
            </>
          )}
          {error ? <p className="error" role="alert">{error}</p> : null}
        </div>
      </dialog>
      <dialog className="modal group-modal draft-groups-modal" ref={groupsDialog} aria-labelledby="draft-groups-title">
        <div className="draft-post">
          <header className="draft-post-head">
            <div>
              <h2 id="draft-groups-title">Groups</h2>
              <p className="meta">{groups.length ? `${selectedGroupsLabel(groupIds.length)} · posting available today` : "Only groups with posting available today."}</p>
            </div>
            <button type="button" className="icon-btn" aria-label="Close groups" onClick={() => groupsDialog.current?.close()}>
              <IconClose />
            </button>
          </header>
          {groups.length ? (
            <div className="draft-group-pick-list">
              {groups.map((group) => (
                <button
                  key={group.id}
                  type="button"
                  className={groupIds.includes(group.id) ? "draft-group-pick on" : "draft-group-pick"}
                  aria-pressed={groupIds.includes(group.id)}
                  onClick={() => toggleGroup(group.id)}
                >
                  <span className="draft-group-pick-copy">
                    <strong>{group.name}</strong>
                    <span>{group.postingLabel} · {group.statusLabel}</span>
                  </span>
                  <span className="draft-group-check" aria-hidden="true">{groupIds.includes(group.id) ? "✓" : ""}</span>
                </button>
              ))}
            </div>
          ) : <p className="meta">None of your groups have posting available today.</p>}
          <button type="button" className="btn primary" onClick={() => groupsDialog.current?.close()}>Done</button>
        </div>
      </dialog>
      <dialog className="modal group-modal draft-groups-modal" ref={rulesDialog} aria-labelledby="draft-rules-title">
        <div className="draft-post">
          <header className="draft-post-head">
            <div>
              <h2 id="draft-rules-title">Rules</h2>
              <p className="meta">Broken down by group.</p>
            </div>
            <button type="button" className="icon-btn" aria-label="Close rules" onClick={() => rulesDialog.current?.close()}>
              <IconClose />
            </button>
          </header>
          <div className="draft-rules">
            {ruleCards.map((group) => (
              <div className="draft-rule-card" key={group.id}>
                <strong>{group.name}</strong>
                <p>{group.statusLabel} · {group.postingLabel}</p>
                <p>{group.conditions || group.ruleSummary}</p>
                {group.postingFrequency !== "Not stated" ? <p>Frequency: {group.postingFrequency}</p> : null}
              </div>
            ))}
          </div>
          <button type="button" className="btn primary" onClick={() => rulesDialog.current?.close()}>Done</button>
        </div>
      </dialog>
    </>
  );
}

export function PostsButton({
  date,
  businessName,
  hasBusiness,
}: {
  date: string;
  businessName: string;
  hasBusiness: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const previewDialog = useRef<HTMLDialogElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const bodyInput = useRef<HTMLTextAreaElement>(null);
  const [versions, setVersions] = useState<DraftVersion[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [body, setBody] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [localImage, setLocalImage] = useState<string | null>(null);
  const [imageStamp, setImageStamp] = useState(0);
  const active = versions.find((item) => item.id === activeId) ?? null;
  const previewImage = localImage || (active?.imageUrl ? `${active.imageUrl}?v=${imageStamp}` : null);
  const listed = [...versions].reverse();

  async function load(keepId?: string | null) {
    const result = await send(`/api/v1/drafts/day?date=${encodeURIComponent(date)}`);
    const items = (result.items ?? []) as DraftVersion[];
    setVersions(items);
    if (keepId) {
      const latest = items.find((item) => item.id === keepId) ?? null;
      setActiveId(latest?.id ?? null);
      setBody(cleanPostBody(latest?.body ?? ""));
      setSaved(false);
      setLocalImage(null);
      if (latest?.groupId && !latest.moderation) void checkRules(latest.id);
    }
  }

  async function checkRules(id: string) {
    try {
      const next = await send(`/api/v1/drafts/${id}/moderate`, { method: "POST" });
      setVersions((current) => current.map((item) => item.id === id ? { ...item, moderation: next.moderation ?? null } : item));
    } catch (err) {
      setError(err instanceof Error ? err.message : "The rules check could not finish.");
    }
  }

  function open() {
    setError(null);
    setActiveId(null);
    setBody("");
    setSaved(false);
    setLocalImage(null);
    dialog.current?.showModal();
    if (!hasBusiness) return;
    void load().catch((err) => setError(err instanceof Error ? err.message : "Could not load posts."));
  }

  function closePosts() {
    previewDialog.current?.close();
    dialog.current?.close();
  }

  function openPost(item: DraftVersion) {
    setActiveId(item.id);
    setBody(cleanPostBody(item.body));
    setSaved(false);
    setLocalImage(null);
    setError(null);
    if (item.groupId && !item.moderation) void checkRules(item.id);
    requestAnimationFrame(() => {
      if (!bodyInput.current) return;
      bodyInput.current.scrollTop = 0;
      bodyInput.current.setSelectionRange(0, 0);
    });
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
      setVersions((current) => current.map((item) => item.id === active.id ? { ...item, body: next.body, revision: next.revision, updatedAt: next.updatedAt || new Date().toISOString(), moderation: next.moderation ?? item.moderation } : item));
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed. Your text is still in the box.");
    } finally {
      setPending(false);
    }
  }

  async function uploadImage(file: File) {
    if (!active) return;
    if (file.size > 5_000_000) {
      setError("Choose an image under 5 MB.");
      return;
    }
    const preview = URL.createObjectURL(file);
    setLocalImage(preview);
    setError(null);
    setPending(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const next = await send(`/api/v1/drafts/${active.id}/image`, {
        method: "POST",
        body: form,
      });
      setVersions((current) => current.map((item) => item.id === active.id ? { ...item, imageUrl: next.imageUrl, updatedAt: next.updatedAt || new Date().toISOString() } : item));
      setImageStamp(Date.now());
    } catch (err) {
      setError(err instanceof Error ? err.message : "The image could not be saved.");
    } finally {
      setPending(false);
    }
  }

  async function removeImage() {
    if (!active) return;
    setLocalImage(null);
    if (!active.imageUrl) return;
    setPending(true);
    setError(null);
    try {
      const next = await send(`/api/v1/drafts/${active.id}/image`, { method: "DELETE" });
      setVersions((current) => current.map((item) => item.id === active.id ? { ...item, imageUrl: null, updatedAt: next.updatedAt || new Date().toISOString() } : item));
      setImageStamp(Date.now());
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
      previewDialog.current?.close();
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

  const facebookUrl = active?.groupUrl || "https://www.facebook.com/";

  return (
    <>
      <button type="button" className="btn ghost" onClick={open}>Post</button>
      <dialog className="modal group-modal draft-post-modal" ref={dialog} aria-labelledby="posts-title">
        <div className="draft-post">
          <header className="draft-post-head">
            <div>
              {active ? (
                <button type="button" className="btn quiet" onClick={() => { setActiveId(null); setLocalImage(null); void load(); }}>Back to posts</button>
              ) : null}
              <h2 id="posts-title">{active ? active.title : "Posts"}</h2>
              <p className="meta">{active ? `${postLabel(active, versions)} · Created ${formatWhen(active.createdAt)}${wasEdited(active) ? ` · Edited ${formatWhen(active.updatedAt)}` : ""}` : "Created and edited posts for this day."}</p>
            </div>
            <button type="button" className="icon-btn" aria-label="Close posts" onClick={closePosts}>
              <IconClose />
            </button>
          </header>
          {!hasBusiness ? <p className="notice">Add a business profile before opening posts.</p> : active ? (
            <div className="draft-post-body">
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
                        accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          event.target.value = "";
                          if (file) void uploadImage(file).catch((err) => setError(err instanceof Error ? err.message : "The image could not be read."));
                        }}
                      />
                    </label>
                    {previewImage ? <button type="button" className="draft-image-remove" disabled={pending} onClick={() => void removeImage()}>Remove</button> : null}
                  </div>
                </div>
              </div>
              <textarea ref={bodyInput} value={body} onChange={(event) => { setBody(event.target.value); setSaved(false); }} aria-label="Draft text" />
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
                <a className="btn ghost" href={facebookUrl} target="_blank" rel="noreferrer">Open Facebook</a>
                <button type="button" className="btn danger" disabled={pending} onClick={() => void removePost()}>Remove post</button>
              </div>
            </div>
          ) : listed.length ? (
            <div className="draft-post-list">
              {listed.map((item) => (
                <button key={item.id} type="button" className="draft-post-row" onClick={() => openPost(item)}>
                  {item.imageUrl ? (
                    <img className="draft-post-avatar" src={item.imageUrl} alt="" />
                  ) : (
                    <span className="draft-post-avatar empty" aria-hidden="true" />
                  )}
                  <span className="draft-post-copy">
                    <strong>{postSnippet(item.body)}</strong>
                    <span className="draft-post-times">Created {formatWhen(item.createdAt)}{wasEdited(item) ? ` · Edited ${formatWhen(item.updatedAt)}` : ""}</span>
                  </span>
                </button>
              ))}
            </div>
          ) : <p className="meta">No posts for this day yet. Draft a post, then open it here.</p>}
          {error ? <p className="error" role="alert">{error}</p> : null}
        </div>
      </dialog>
      <dialog className="fb-preview-screen" ref={previewDialog} aria-labelledby="fb-preview-title">
        <div className="fb-preview-stage">
          <header className="fb-preview-bar">
            <p id="fb-preview-title">Facebook</p>
            <button type="button" className="icon-btn" aria-label="Close preview" onClick={() => previewDialog.current?.close()}>
              <IconClose />
            </button>
          </header>
          <FacebookPreview businessName={businessName} groupName={active?.groupName ?? null} body={body} imageSrc={previewImage} />
        </div>
      </dialog>
    </>
  );
}
