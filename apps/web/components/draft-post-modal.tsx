"use client";

import { useEffect, useRef, useState } from "react";
import { cleanPostBody, postHtml, postLinks, themeForDate, weekdayShort, weekDates } from "@marketmap/domain";
import { CopyButton } from "@/components/actions";
import { IconClose, IconSpark } from "@/components/icons";
import { preparePostImage } from "@/lib/prepare-post-image";
import { uploadDraftImageFile } from "@/lib/upload-draft-image";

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
  availableDates?: string[];
};

function studioDates(today: string) {
  return weekDates(today);
}

function selectedDaysLabel(dates: string[], choices: string[] = dates) {
  if (!dates.length) return "Choose";
  if (choices.length > 1 && choices.every((day) => dates.includes(day))) return "All days";
  if (dates.length === 1) return weekdayShort(dates[0]);
  return `${dates.length} days`;
}

function mergeDraftGroups(lists: GroupOption[][], dates: string[]) {
  const map = new Map<string, GroupOption>();
  lists.forEach((items, index) => {
    const date = dates[index];
    for (const group of items) {
      const current = map.get(group.id);
      if (current) current.availableDates = [...(current.availableDates ?? []), date];
      else map.set(group.id, { ...group, availableDates: [date] });
    }
  });
  return [...map.values()].sort((left, right) => left.name.localeCompare(right.name));
}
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

function linkHost(href: string) {
  try {
    return new URL(href).hostname.replace(/^www\./, "");
  } catch {
    return href;
  }
}

function PostLinkCards({ body }: { body: string }) {
  const links = postLinks(body);
  if (!links.length) return null;
  return (
    <div className="fb-preview-links">
      {links.map((href) => (
        <a key={href} className="fb-preview-link" href={href} target="_blank" rel="noreferrer">
          <span>{linkHost(href)}</span>
          <strong>{href}</strong>
        </a>
      ))}
    </div>
  );
}

function PostComposer({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange?: (value: string) => void;
  placeholder: string;
}) {
  return (
    <textarea
      className="fb-preview-input"
      value={value}
      onChange={(event) => onChange?.(event.target.value)}
      placeholder={placeholder}
      aria-label="Post text"
    />
  );
}

export function FacebookPreview({
  businessName,
  groupName,
  body,
  imageSrc,
  editable = false,
  onChangeBody,
  placeholder = "What's on your mind?",
}: {
  businessName: string;
  groupName: string | null;
  body: string;
  imageSrc: string | null;
  editable?: boolean;
  onChangeBody?: (value: string) => void;
  placeholder?: string;
}) {
  const text = editable ? body : cleanPostBody(body);
  return (
    <article className="fb-preview" aria-label="Facebook post mockup">
      <header className="fb-preview-head">
        <span className="fb-preview-avatar" aria-hidden="true">{initials(businessName)}</span>
        <div>
          <strong>{businessName}</strong>
          <span>{groupName ? `${groupName} · Just now` : "Just now · Facebook"}</span>
        </div>
      </header>
      {editable ? (
        <PostComposer value={body} onChange={onChangeBody} placeholder={placeholder} />
      ) : (
        <p className="fb-preview-copy" dangerouslySetInnerHTML={{ __html: text ? postHtml(text) : "Your post text will show here." }} />
      )}
      <PostLinkCards body={text} />
      {imageSrc ? <img src={imageSrc} alt="" /> : null}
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
  chooseDays = false,
  buttonLabel = "Draft a post",
  buttonClassName = "btn primary",
  onChanged,
}: {
  date: string;
  themeName: string;
  tone: string;
  businessName?: string;
  hasBusiness: boolean;
  autoOpen?: boolean;
  chooseDays?: boolean;
  buttonLabel?: string;
  buttonClassName?: string;
  onChanged?: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const groupsDialog = useRef<HTMLDialogElement>(null);
  const rulesDialog = useRef<HTMLDialogElement>(null);
  const daysDialog = useRef<HTMLDialogElement>(null);
  const assistDialog = useRef<HTMLDialogElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const dayChoices = chooseDays ? studioDates(date) : [date];
  const [groups, setGroups] = useState<GroupOption[]>([]);
  const [versions, setVersions] = useState<DraftVersion[]>([]);
  const [groupIds, setGroupIds] = useState<string[]>([]);
  const [selectedDates, setSelectedDates] = useState<string[]>([date]);
  const [talkingPoints, setTalkingPoints] = useState("");
  const [assistPrompt, setAssistPrompt] = useState("");
  const [assistError, setAssistError] = useState<string | null>(null);
  const [assisting, setAssisting] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wrote, setWrote] = useState(false);
  const [localImage, setLocalImage] = useState<string | null>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [reviewIds, setReviewIds] = useState<string[]>([]);
  const [reviewIndex, setReviewIndex] = useState(0);
  const [reviewBody, setReviewBody] = useState("");
  const [editingReview, setEditingReview] = useState(false);
  const reviewing = reviewIds.length > 0;
  const reviewPost = versions.find((item) => item.id === reviewIds[reviewIndex]) ?? null;
  const runDates = chooseDays ? selectedDates : [date];
  const headingTheme = chooseDays
    ? (runDates.length === 1 ? themeForDate(runDates[0]).name : "Multiple days")
    : themeName;

  async function load(dates = runDates) {
    const days = dates.length ? dates : [date];
    const [availableLists, draftLists] = await Promise.all([
      Promise.all(days.map((day) => send(`/api/v1/drafts/groups?date=${encodeURIComponent(day)}`))),
      chooseDays
        ? send("/api/v1/drafts/all")
        : send(`/api/v1/drafts/day?date=${encodeURIComponent(date)}`),
    ]);
    const nextGroups = chooseDays
      ? mergeDraftGroups(availableLists.map((result) => (result.items ?? []) as GroupOption[]), days)
      : ((availableLists[0]?.items ?? []) as GroupOption[]);
    const items = (draftLists.items ?? []) as DraftVersion[];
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
    setSelectedDates([date]);
    dialog.current?.showModal();
    if (!hasBusiness) return;
    void load([date]).catch((err) => setError(err instanceof Error ? err.message : "Could not load drafts."));
  }

  function closeDraft() {
    groupsDialog.current?.close();
    rulesDialog.current?.close();
    daysDialog.current?.close();
    assistDialog.current?.close();
    dialog.current?.close();
    onChanged?.();
  }

  function openAssist() {
    setAssistError(null);
    assistDialog.current?.showModal();
  }

  function toggleDay(next: string) {
    setSelectedDates((current) => {
      const picked = current.includes(next) ? current.filter((item) => item !== next) : [...current, next].sort();
      return picked.length ? picked : current;
    });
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
    if (!chooseDays || !dialog.current?.open || !hasBusiness) return;
    void load(selectedDates).catch((err) => setError(err instanceof Error ? err.message : "Could not load drafts."));
    // Reload groups when the studio day picker changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDates.join("|"), chooseDays, hasBusiness]);

  function toggleGroup(id: string) {
    setGroupIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  }

  async function buildFromPrompt() {
    if (!assistPrompt.trim()) {
      setAssistError("Add a prompt for the post.");
      return;
    }
    setAssisting(true);
    setAssistError(null);
    try {
      const written = await send("/api/v1/drafts/assist", {
        method: "POST",
        body: JSON.stringify({
          prompt: assistPrompt.trim(),
          date: runDates[0] || date,
          tone,
          groupId: groupIds.length === 1 ? groupIds[0] : undefined,
          currentBody: talkingPoints.trim() || undefined,
        }),
      });
      setTalkingPoints(written.body || "");
      assistDialog.current?.close();
    } catch (err) {
      setAssistError(err instanceof Error ? err.message : "The post writer could not build that post.");
    } finally {
      setAssisting(false);
    }
  }

  async function generate() {
    if (!talkingPoints.trim()) {
      setError("Write the post first.");
      return;
    }
    if (!runDates.length) {
      setError("Pick at least one day.");
      return;
    }
    setPending(true);
    setUploadProgress(pendingFile ? 1 : null);
    setError(null);
    setWrote(false);
    const createdIds: string[] = [];
    const createdPosts: DraftVersion[] = [];
    try {
      for (const runDate of runDates) {
        const targets = groupIds.length
          ? groupIds.filter((id) => {
              const group = groups.find((item) => item.id === id);
              return !chooseDays || (group?.availableDates ?? [date]).includes(runDate);
            })
          : [undefined];
        for (const groupId of targets) {
          const created = await send("/api/v1/drafts/generate", {
            method: "POST",
            body: JSON.stringify({ date: runDate, tone, talkingPoints, groupId }),
          });
          if (created.id) {
            createdIds.push(created.id);
            createdPosts.push({
              id: created.id,
              title: created.title,
              body: created.body,
              reminders: created.reminders ?? [],
              revision: created.revision,
              groupId: groupId ?? null,
              groupUrl: created.groupUrl ?? null,
              groupName: created.groupName ?? null,
              date: created.date ?? runDate,
              version: createdPosts.length + 1,
              imageUrl: pendingFile ? `/draft-images/${created.id}` : null,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
              rules: null,
              moderation: created.moderation ?? null,
            });
          }
          if (pendingFile && created.id) {
            await uploadDraftImageFile(created.id, pendingFile, setUploadProgress);
          }
        }
      }
      if (!createdIds.length) throw new Error("Those groups do not have posting available on the days you picked.");
      let items: DraftVersion[] = [];
      try {
        items = await load();
      } catch {
        items = createdPosts;
        setVersions(createdPosts);
      }
      if (!createdIds.every((id) => items.some((item) => item.id === id))) {
        items = [...items, ...createdPosts.filter((item) => !items.some((entry) => entry.id === item.id))];
        setVersions(items);
      }
      setLocalImage(null);
      setPendingFile(null);
      startReview(createdIds, items);
      onChanged?.();
    } catch (err) {
      const message = err instanceof Error ? err.message : "The draft could not be written.";
      if (createdIds.length) {
        setError(`${message} The post was saved. Open the post to add the photo.`);
        try {
          const items = await load();
          startReview(createdIds, items);
          onChanged?.();
        } catch {
          setVersions(createdPosts);
        }
      } else {
        setError(message);
      }
    } finally {
      setPending(false);
      setUploadProgress(null);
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
    const prepared = await preparePostImage(file);
    setLocalImage(URL.createObjectURL(prepared));
    setPendingFile(prepared);
    setError(null);
  }

  const selectedGroups = groups.filter((group) => groupIds.includes(group.id));
  const ruleCards = selectedGroups;
  const plannedCount = runDates.reduce((count, runDate) => {
    if (!groupIds.length) return count + 1;
    return count + groupIds.filter((id) => {
      const group = groups.find((item) => item.id === id);
      return !chooseDays || (group?.availableDates ?? [date]).includes(runDate);
    }).length;
  }, 0);
  const writeLabel = pending
    ? (plannedCount > 1 ? "Creating the posts…" : "Creating the post…")
    : plannedCount > 1
      ? `Create ${plannedCount} posts`
      : "Create post";

  return (
    <>
      <button type="button" className={buttonClassName} onClick={open}>{buttonLabel}</button>
      <dialog className="modal group-modal draft-post-modal" ref={dialog} aria-labelledby="draft-post-title">
        <div className="draft-post">
          <header className="draft-post-head">
            <div>
              <p className="eyebrow">{headingTheme}</p>
              <h2 id="draft-post-title">{reviewing ? "Review post" : chooseDays ? "Create new" : "Draft a post"}</h2>
              {reviewing && reviewIds.length > 1 ? <p className="meta">{reviewIndex + 1} of {reviewIds.length}</p> : null}
            </div>
            <button type="button" className="icon-btn" aria-label="Close" onClick={closeDraft}>
              <IconClose />
            </button>
          </header>
          {!hasBusiness ? <p className="notice">Add a business profile before drafting.</p> : reviewing && reviewPost ? (
            <div className="draft-review">
              <p className="draft-review-ask">Approve this post, edit it, or remove it.</p>
              <FacebookPreview businessName={businessName} groupName={reviewPost.groupName} body={reviewBody} imageSrc={reviewPost.imageUrl} editable={editingReview} onChangeBody={setReviewBody} />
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
                {chooseDays ? (
                  <button type="button" className="draft-group-trigger" onClick={() => daysDialog.current?.showModal()}>
                    <strong>Days</strong>
                    <span>{selectedDaysLabel(selectedDates, dayChoices)}</span>
                  </button>
                ) : null}
                <button type="button" className="draft-group-trigger" onClick={() => groupsDialog.current?.showModal()}>
                  <strong>Groups</strong>
                  <span>{selectedGroups.length || "Choose"}</span>
                </button>
                {ruleCards.length ? (
                  <button type="button" className="draft-group-trigger" onClick={() => rulesDialog.current?.showModal()}>
                    <strong>Rules</strong>
                  </button>
                ) : null}
                <button type="button" className="draft-ai-btn" aria-label="Post writer" disabled={pending} onClick={openAssist}>
                  <IconSpark size={22} />
                </button>
              </div>
              <FacebookPreview
                businessName={businessName}
                groupName={selectedGroups.length === 1 ? selectedGroups[0].name : null}
                body={talkingPoints}
                imageSrc={localImage}
                editable
                onChangeBody={setTalkingPoints}
              />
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
                        accept="image/*"
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          event.target.value = "";
                          if (file) void uploadImage(file).catch((err) => setError(err instanceof Error ? err.message : "The image could not be read."));
                        }}
                      />
                    </label>
                    {localImage ? <button type="button" className="draft-image-remove" disabled={pending} onClick={() => { setLocalImage(null); setPendingFile(null); }}>Remove</button> : null}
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
              <button type="button" className="btn primary" disabled={pending} onClick={() => void generate()}>
                {writeLabel}
              </button>
              {wrote ? <p className="meta">Post approved. Open Post to copy it or share it.</p> : (
                <p className="meta">Write the Facebook post, then review it before you copy it to the group.</p>
              )}
            </>
          )}
          {error ? <p className="error" role="alert">{error}</p> : null}
        </div>
      </dialog>
      {chooseDays ? (
        <dialog className="modal group-modal draft-groups-modal draft-days-modal" ref={daysDialog} aria-labelledby="draft-days-title">
          <div className="draft-post">
            <header className="draft-post-head">
              <div>
                <h2 id="draft-days-title">Days</h2>
                <p className="meta">{selectedDaysLabel(selectedDates, dayChoices)}</p>
              </div>
              <button type="button" className="icon-btn" aria-label="Close days" onClick={() => daysDialog.current?.close()}>
                <IconClose />
              </button>
            </header>
            <div className="draft-day-pick-list">
              {dayChoices.map((day) => (
                <button
                  key={day}
                  type="button"
                  className={selectedDates.includes(day) ? "draft-day-pick on" : "draft-day-pick"}
                  aria-pressed={selectedDates.includes(day)}
                  onClick={() => toggleDay(day)}
                >
                  {weekdayShort(day)}
                </button>
              ))}
            </div>
            <button
              type="button"
              className={dayChoices.every((day) => selectedDates.includes(day)) ? "draft-day-all on" : "draft-day-all"}
              aria-pressed={dayChoices.every((day) => selectedDates.includes(day))}
              onClick={() => setSelectedDates([...dayChoices])}
            >
              All days
            </button>
            <button type="button" className="btn primary" onClick={() => daysDialog.current?.close()}>Done</button>
          </div>
        </dialog>
      ) : null}
      <dialog className="modal group-modal draft-groups-modal" ref={groupsDialog} aria-labelledby="draft-groups-title">
        <div className="draft-post">
          <header className="draft-post-head">
            <div>
              <h2 id="draft-groups-title">Groups</h2>
              <p className="meta">{groups.length ? `${selectedGroupsLabel(groupIds.length)} · posting available ${chooseDays ? "on the days you picked" : "today"}` : chooseDays ? "Only groups with posting available on the days you picked." : "Only groups with posting available today."}</p>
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
          ) : <p className="meta">{chooseDays ? "None of your groups have posting available on the days you picked." : "None of your groups have posting available today."}</p>}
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
      <dialog className="modal group-modal draft-groups-modal draft-assist-modal" ref={assistDialog} aria-labelledby="draft-assist-title">
        <div className="draft-post">
          <header className="draft-post-head">
            <div>
              <h2 id="draft-assist-title">Post writer</h2>
              <p className="meta">Describe the post, then generate it.</p>
            </div>
            <button type="button" className="icon-btn" aria-label="Close post writer" onClick={() => assistDialog.current?.close()}>
              <IconClose />
            </button>
          </header>
          <label className="draft-assist-label" htmlFor="draft-assist-prompt">Prompt</label>
          <textarea
            id="draft-assist-prompt"
            value={assistPrompt}
            onChange={(event) => setAssistPrompt(event.target.value)}
            placeholder="A Thankful Thursday note about this week's sessions."
          />
          {assistError ? <p className="error" role="alert">{assistError}</p> : null}
          <button type="button" className="btn blue" disabled={assisting} onClick={() => void buildFromPrompt()}>
            {assisting ? "Generating…" : "Generate post"}
          </button>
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
  const [versions, setVersions] = useState<DraftVersion[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [body, setBody] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [localImage, setLocalImage] = useState<string | null>(null);
  const [imageStamp, setImageStamp] = useState(0);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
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
    setError(null);
    setPending(true);
    setUploadProgress(1);
    try {
      const { prepared, saved: next } = await uploadDraftImageFile(active.id, file, setUploadProgress);
      setLocalImage(URL.createObjectURL(prepared));
      setVersions((current) => current.map((item) => item.id === active.id ? { ...item, imageUrl: next.imageUrl, updatedAt: next.updatedAt || new Date().toISOString() } : item));
      setImageStamp(Date.now());
    } catch (err) {
      setError(err instanceof Error ? err.message : "The image could not be saved.");
    } finally {
      setPending(false);
      setUploadProgress(null);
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
                        accept="image/*"
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          event.target.value = "";
                          if (file) void uploadImage(file).catch((err) => setError(err instanceof Error ? err.message : "The image could not be read."));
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
