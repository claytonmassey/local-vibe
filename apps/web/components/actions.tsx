"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { PlanItemDto } from "@marketmap/contracts";
import { PREVIEW_VERSION } from "@/lib/preview-version";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";

async function send(path: string, init?: RequestInit) {
  const response = await fetch(path, {
    ...init,
    credentials: "same-origin",
    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error?.message || "Try again.");
  return data;
}

export function SignInForm({ mode }: { mode: "signup" | "signin" }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const enteredName = String(form.get("name") ?? "").trim();
    const enteredEmail = String(form.get("email") ?? "").trim();
    const enteredPassword = String(form.get("password") ?? "");
    const enteredConfirm = String(form.get("confirm") ?? "");
    if (mode === "signup" && enteredPassword.length < 8) {
      setError("Use at least 8 characters.");
      return;
    }
    if (mode === "signup" && enteredPassword !== enteredConfirm) {
      setError("Those passwords do not match.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      const session = mode === "signup"
        ? await send("/api/v1/account", { method: "POST", body: JSON.stringify({ name: enteredName, email: enteredEmail, password: enteredPassword }) })
        : await send("/api/v1/session", { method: "POST", body: JSON.stringify({ email: enteredEmail, password: enteredPassword }) });
      window.location.assign(session.needsOnboarding ? "/onboarding" : "/home");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Try again.");
      setPending(false);
    }
  }

  const signingUp = mode === "signup";
  return (
    <div className="stack">
      <h1 className="display" style={{ fontSize: "clamp(40px, 6vw, 56px)", margin: 0 }}>{signingUp ? "Create your account" : "Sign in"}</h1>
      <form className="card stack" onSubmit={submit}>
        {signingUp ? (
          <label className="field"><span>Name</span><input name="name" autoComplete="name" required /></label>
        ) : null}
        <label className="field"><span>Email</span><input name="email" type="email" autoComplete="email" required /></label>
        <label className="field">
          <span>Password</span>
          <input name="password" type="password" autoComplete={signingUp ? "new-password" : "current-password"} required />
        </label>
        {signingUp ? (
          <label className="field">
            <span>Confirm password</span>
            <input name="confirm" type="password" autoComplete="new-password" required />
          </label>
        ) : null}
        {signingUp ? <p className="meta">Use at least 8 characters.</p> : null}
        {error ? <p className="error" role="alert">{error}</p> : null}
        <button className="btn primary" type="submit" disabled={pending} style={{ width: "100%" }}>{pending ? "Please wait…" : signingUp ? "Create account" : "Sign in"}</button>
        <p className="meta">
          {signingUp ? "Already have an account? " : "Need an account? "}
          <Link href={signingUp ? "/login" : "/sign-in"}>{signingUp ? "Log in" : "Create an account"}</Link>
        </p>
      </form>
    </div>
  );
}

export function OnboardingForm({ initial }: { initial?: { businessName: string; category: string; town?: string; zip: string; timeZone: string; offerings: string; audience?: string; serviceArea?: string; hours?: string; contact?: string; boundaries?: string; tone: string; remindersOptIn?: boolean } }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  return (
    <form
      className="form-grid two"
      onSubmit={async (event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        setPending(true);
        setError(null);
        try {
          await send("/api/v1/onboarding", {
            method: "POST",
            body: JSON.stringify({
              businessName: form.get("businessName"),
              category: form.get("category"),
              town: form.get("town"),
              zip: form.get("zip"),
              timeZone: form.get("timeZone"),
              offerings: form.get("offerings"),
              audience: form.get("audience"),
              serviceArea: form.get("serviceArea"),
              hours: form.get("hours"),
              contact: form.get("contact"),
              boundaries: form.get("boundaries"),
              tone: form.get("tone"),
              remindersOptIn: form.get("remindersOptIn") === "on",
            }),
          });
          window.location.assign("/home");
        } catch (err) {
          setError(err instanceof Error ? err.message : "Try again.");
        } finally {
          setPending(false);
        }
      }}
    >
      <label className="field"><span>Business name</span><input name="businessName" defaultValue={initial?.businessName} required /></label>
      <label className="field"><span>Category</span><input name="category" defaultValue={initial?.category} placeholder="Photography, bakery, landscaping" required /></label>
      <label className="field"><span>Town</span><input name="town" defaultValue={initial?.town} placeholder="Magnolia" required minLength={2} /></label>
      <label className="field"><span>ZIP</span><input name="zip" defaultValue={initial?.zip ?? "77354"} pattern="\d{5}" required /></label>
      <label className="field">
        <span>Timezone</span>
        <select name="timeZone" defaultValue={initial?.timeZone ?? "America/Chicago"}>
          <option value="America/Chicago">Central — America/Chicago</option>
          <option value="America/New_York">Eastern — America/New_York</option>
          <option value="America/Denver">Mountain — America/Denver</option>
          <option value="America/Los_Angeles">Pacific — America/Los_Angeles</option>
        </select>
      </label>
      <label className="field"><span>Where else you work</span><input name="serviceArea" defaultValue={initial?.serviceArea} placeholder="The Woodlands, Tomball" /></label>
      <label className="field" style={{ gridColumn: "1 / -1" }}><span>What you actually offer</span><textarea name="offerings" defaultValue={initial?.offerings} placeholder="The services or products a post is allowed to mention." /></label>
      <label className="field" style={{ gridColumn: "1 / -1" }}><span>Who it is for</span><textarea name="audience" defaultValue={initial?.audience} placeholder="Families, new homeowners, downtown shops." /></label>
      <label className="field"><span>Hours</span><input name="hours" defaultValue={initial?.hours} placeholder="Tue–Fri, 9–5, or by appointment" /></label>
      <label className="field"><span>How people reach you</span><input name="contact" defaultValue={initial?.contact} placeholder="A phone number or site you are willing to share" /></label>
      <label className="field" style={{ gridColumn: "1 / -1" }}><span>Leave these out</span><textarea name="boundaries" defaultValue={initial?.boundaries} placeholder="Prices, discounts, years in business, customer names." /></label>
      <label className="field">
        <span>Preferred tone</span>
        <select name="tone" defaultValue={initial?.tone ?? "Friendly"}>
          {["Friendly", "Professional", "Warm", "Direct"].map((tone) => <option key={tone}>{tone}</option>)}
        </select>
      </label>
      <label className="check">
        <input type="checkbox" name="remindersOptIn" defaultChecked={initial?.remindersOptIn} />
        <span>Remind me about planned posts. The time and kinds live in notification settings.</span>
      </label>
      <div>
        <button className="btn primary" disabled={pending}>{pending ? "Saving…" : "Save and continue"}</button>
        {error ? <p className="error" role="alert">{error}</p> : null}
      </div>
    </form>
  );
}

export function PlanButtons({
  item,
}: {
  item: PlanItemDto;
}) {
  const router = useRouter();
  const [saved, setSaved] = useState(item);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const pendingRequest = useRef(false);
  const [editing, setEditing] = useState(false);
  const [date, setDate] = useState(item.date);
  const [notes, setNotes] = useState(item.notes);
  const [acknowledged, setAcknowledged] = useState(false);
  const [conflict, setConflict] = useState(false);

  useEffect(() => {
    if (item.revision < saved.revision) return;
    if (item.revision === saved.revision) {
      if (item.conditions !== saved.conditions || item.promotionStatus !== saved.promotionStatus) setAcknowledged(false);
      setSaved(item);
      return;
    }
    if (editing) {
      setConflict(true);
      setError("This plan changed while you were editing. Your entered notes are still here. Reload the saved values before editing again.");
    } else {
      setSaved(item);
    }
  }, [item, saved.revision, editing]);

  const needsConfirmation = editing && date !== saved.date && saved.kind === "verified" && saved.promotionStatus === "restricted";
  const changed = date !== saved.date || notes !== saved.notes;

  async function patch(update: { status?: "planned" | "done"; date?: string; notes?: string; acknowledgeConditions?: boolean }) {
    if (pendingRequest.current) return;
    pendingRequest.current = true;
    setPending(true);
    setError(null);
    try {
      const response = await fetch(`/api/v1/plan-items/${saved.id}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ revision: saved.revision, ...update }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (response.status === 409) setConflict(true);
        throw new Error(data.error?.message || "The plan could not be saved. Your entered notes are still here.");
      }
      const updated = data as PlanItemDto;
      setSaved(updated);
      setDate(updated.date);
      setNotes(updated.notes);
      setEditing(false);
      setAcknowledged(false);
      setConflict(false);
      if (updated.date !== saved.date) router.push(`/today?date=${updated.date}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "The plan could not be saved. Your entered notes are still here.");
    } finally {
      pendingRequest.current = false;
      setPending(false);
    }
  }

  function reloadSavedValues() {
    setEditing(false);
    setConflict(false);
    setError(null);
    setAcknowledged(false);
    router.refresh();
  }

  return (
    <div className="stack" style={{ width: "100%", gap: 12 }}>
      <div className="btn-row">
        {saved.status === "planned" ? (
          <button className="btn primary" disabled={pending || editing || conflict} onClick={() => patch({ status: "done" })}>{pending ? "Saving…" : "Mark posted"}</button>
        ) : (
          <button className="btn ghost" disabled={pending || editing || conflict} onClick={() => patch({ status: "planned" })}>Mark not done</button>
        )}
        <a className="btn ghost" href={`/studio?date=${saved.date}&group=${saved.groupId}&plan=${saved.id}`}>Draft</a>
        <button className="btn ghost" disabled={pending || conflict} aria-expanded={editing} onClick={() => {
          setDate(saved.date);
          setNotes(saved.notes);
          setAcknowledged(false);
          setError(null);
          setEditing((current) => !current);
        }}>{editing ? "Cancel edit" : "Edit date and notes"}</button>
      </div>
      {editing ? (
        <form className="stack" style={{ gap: 10 }} onSubmit={(event) => {
          event.preventDefault();
          if (!changed || conflict || (needsConfirmation && !acknowledged)) return;
          void patch({ date, notes, acknowledgeConditions: acknowledged });
        }}>
          <label className="field"><span>Posting date</span><input type="date" value={date} onChange={(event) => { setDate(event.target.value); setAcknowledged(false); }} required disabled={pending} /></label>
          <label className="field"><span>Your notes</span><textarea value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={2000} disabled={pending} /></label>
          {saved.kind === "verified" ? <p className="meta">The new date must match this group’s verified posting window and frequency limits.</p> : null}
          {needsConfirmation ? (
            <div className="stack" style={{ gap: 8 }}>
              <p>{saved.conditions}</p>
              <label className="check"><input type="checkbox" checked={acknowledged} onChange={(event) => setAcknowledged(event.target.checked)} required disabled={pending} /><span>I understand the conditions for this posting opportunity. I will post manually.</span></label>
            </div>
          ) : null}
          <button className="btn primary" disabled={pending || !changed || conflict || (needsConfirmation && !acknowledged)}>{pending ? "Saving…" : "Save plan changes"}</button>
        </form>
      ) : null}
      {error ? <p className="error" role="alert">{error}</p> : null}
      {conflict ? <button className="btn ghost" disabled={pending} onClick={reloadSavedValues}>Reload saved values</button> : null}
    </div>
  );
}

export function PrintPlanButton() {
  return <button className="btn primary no-print" onClick={() => window.print()}>Print or save PDF</button>;
}

export function AddSlot({
  groupId,
  windowId,
  date,
  restricted,
}: {
  groupId: string;
  windowId: string;
  date: string;
  restricted: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [ack, setAck] = useState(false);
  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        setPending(true);
        setError(null);
        try {
          await send("/api/v1/plan-items", {
            method: "POST",
            body: JSON.stringify({ groupId, windowId, date, kind: "verified", acknowledgeConditions: ack }),
          });
          router.push(`/today?date=${date}`);
          router.refresh();
        } catch (err) {
          setError(err instanceof Error ? err.message : "Try again.");
          setPending(false);
        }
      }}
    >
      {restricted ? (
        <label className="check">
          <input type="checkbox" checked={ack} onChange={(event) => setAck(event.target.checked)} required />
          <span>I understand the conditions. This still does not post anything.</span>
        </label>
      ) : null}
      <button className="btn primary" disabled={pending} style={{ marginTop: 10 }}>{pending ? "Adding…" : "Add to the week"}</button>
      {error ? <p className="error" role="alert">{error}</p> : null}
    </form>
  );
}

export function ReminderForm({ date, groupId }: { date: string; groupId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  return (
    <form
      className="stack"
      onSubmit={async (event) => {
        event.preventDefault();
        const notes = new FormData(event.currentTarget).get("notes");
        setPending(true);
        setError(null);
        try {
          await send("/api/v1/plan-items", {
            method: "POST",
            body: JSON.stringify({ groupId, date, kind: "personal_reminder", notes }),
          });
          router.refresh();
        } catch (err) {
          setError(err instanceof Error ? err.message : "Try again.");
        } finally {
          setPending(false);
        }
      }}
    >
      <label className="field"><span>Personal reminder</span><input name="notes" placeholder="A note only you will see" required /></label>
      <button className="btn ghost" disabled={pending}>{pending ? "Saving…" : "Save reminder"}</button>
      {error ? <p className="error" role="alert">{error}</p> : null}
    </form>
  );
}

export function FavoriteButton({ groupId, favorite }: { groupId: string; favorite: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <button
        className="btn ghost"
        onClick={async () => {
          setError(null);
          try {
            if (favorite) await send(`/api/v1/favorites/${groupId}`, { method: "DELETE" });
            else await send("/api/v1/favorites", { method: "POST", body: JSON.stringify({ groupId }) });
            router.refresh();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Try again.");
          }
        }}
      >
        {favorite ? "Favorited" : "Favorite"}
      </button>
      {error ? <p className="error" role="alert">{error}</p> : null}
    </div>
  );
}

const groupLink = /(?:facebook|fb)\.com\/groups\/[^/?#\s]+/i;

export function AddGroupForm() {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const filled = useRef({ name: "", city: "", note: "" });
  const request = useRef(0);
  const picked = useRef(false);
  const [url, setUrl] = useState("");
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [note, setNote] = useState("");
  const [image, setImage] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const trimmed = url.trim();
    if (!groupLink.test(trimmed)) return;
    const ticket = ++request.current;
    const timer = window.setTimeout(() => {
      void readLink(trimmed, ticket);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [url]);

  function keepOrFill(current: string, previous: string, next: string | null) {
    if (!next) return current;
    if (current === "" || current === previous) return next;
    return current;
  }

  async function readLink(value: string, ticket: number) {
    setReading(true);
    setHint(null);
    try {
      const page = await send("/api/v1/groups/preview", {
        method: "POST",
        body: JSON.stringify({ url: value }),
      }) as { name: string | null; city: string | null; about: string | null; image: string | null; version?: string; reach?: "group" | "login" | "unreachable" | "missing" | "rejected" | "blocked"; debug?: string };
      if (ticket !== request.current) return;
      const previous = filled.current;
      setName((current) => keepOrFill(current, previous.name, page.name));
      setCity((current) => keepOrFill(current, previous.city, page.city));
      setNote((current) => keepOrFill(current, previous.note, page.about));
      if (!picked.current) setImage(page.image);
      filled.current = {
        name: page.name ?? previous.name,
        city: page.city ?? previous.city,
        note: page.about ?? previous.note,
      };
      const stamp = page.version === PREVIEW_VERSION ? `Preview v${PREVIEW_VERSION}.` : `Page is Preview v${PREVIEW_VERSION}. Server said ${page.version ?? "no version"}.`;
      const parts = [page.name ? "name" : "", page.city ? "town" : "", page.about ? "about" : "", !picked.current && page.image ? "cover photo" : ""].filter(Boolean);
      if (!page.name && !page.image) {
        const why = page.reach === "blocked" || page.reach === "login"
          ? "Facebook shows this server a login page."
          : "The request did not get the group page back.";
        setHint(`${why} Type the name and town, and add a cover photo. ${stamp}`);
        return;
      }
      const missing = page.name ? "" : " Add the name and town yourself.";
      const photo = picked.current || page.image ? "" : " Add a cover photo below.";
      setHint(`Filled the ${parts.join(", ")}.${missing}${photo} ${stamp}`);
    } catch (err) {
      if (ticket !== request.current) return;
      setHint(err instanceof Error ? err.message : "Could not read that link. You can still fill the form.");
    } finally {
      if (ticket === request.current) setReading(false);
    }
  }

  function choosePhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setHint("Use a JPEG, PNG, or WebP photo.");
      return;
    }
    if (file.size > 1_200_000) {
      setHint("That photo is too large. Use one under 1.2 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      if (!result.startsWith("data:image/")) {
        setHint("Use a JPEG, PNG, or WebP photo.");
        return;
      }
      picked.current = true;
      setImage(result);
      setHint("Using the photo you chose.");
    };
    reader.readAsDataURL(file);
  }

  function clearForm() {
    request.current += 1;
    picked.current = false;
    filled.current = { name: "", city: "", note: "" };
    setUrl("");
    setName("");
    setCity("");
    setNote("");
    setImage(null);
    setHint(null);
    setReading(false);
    setError(null);
  }

  return (
    <>
      <button type="button" className="btn primary" onClick={() => dialog.current?.showModal()}>Add a group</button>
      <dialog className="modal group-modal" ref={dialog} aria-labelledby="add-group-title" onClose={() => setError(null)}>
        <form
          className="stack"
          onSubmit={async (event) => {
            event.preventDefault();
            setError(null);
            setPending(true);
            try {
              await send("/api/v1/groups", {
                method: "POST",
                body: JSON.stringify({ name, url, city, note, image: image ?? "" }),
              });
              clearForm();
              dialog.current?.close();
              router.refresh();
            } catch (err) {
              setError(err instanceof Error ? err.message : "Try again.");
            } finally {
              setPending(false);
            }
          }}
        >
          <div className="split-line">
            <h2 id="add-group-title" className="serif" style={{ fontSize: 28, margin: 0 }}>Add a Facebook group</h2>
            <button type="button" className="nav-toggle" aria-label="Close" onClick={() => dialog.current?.close()}>×</button>
          </div>
          <p className="meta">Paste the group link. Preview v{PREVIEW_VERSION}. The public name and about fill in when Facebook shares them. Add a cover photo when it does not.</p>
          <label className="field">
            <span>Facebook link</span>
            <input
              name="url"
              required
              value={url}
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              placeholder="https://www.facebook.com/groups/…"
              onChange={(event) => setUrl(event.target.value)}
            />
          </label>
          {reading ? <p className="meta">Reading the Facebook page…</p> : null}
          <label className="field">
            <span>Cover photo</span>
            <input type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" onChange={choosePhoto} />
          </label>
          {image ? <img className="preview-cover" src={image} alt="" /> : null}
          {hint ? <p className="meta">{hint}</p> : null}
          <label className="field"><span>Group name</span><input name="name" required minLength={2} value={name} placeholder="Magnolia Makers" onChange={(event) => setName(event.target.value)} /></label>
          <label className="field"><span>Town</span><input name="city" required minLength={2} value={city} placeholder="Magnolia" onChange={(event) => setCity(event.target.value)} /></label>
          <label className="field"><span>About and rules, optional</span><textarea name="note" value={note} placeholder="Filled from the page when Facebook shares it. Add promo days or anything else a publisher should check." onChange={(event) => setNote(event.target.value)} /></label>
          <button className="btn primary" disabled={pending}>{pending ? "Adding…" : "Add group"}</button>
          {error ? <p className="error" role="alert">{error}</p> : null}
        </form>
      </dialog>
    </>
  );
}

export function CorrectionForm({ groupId }: { groupId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  return (
    <form
      className="stack"
      onSubmit={async (event) => {
        event.preventDefault();
        const message = String(new FormData(event.currentTarget).get("message") || "");
        setError(null);
        try {
          await send("/api/v1/corrections", { method: "POST", body: JSON.stringify({ groupId, message }) });
          setDone(true);
          router.refresh();
        } catch (err) {
          setError(err instanceof Error ? err.message : "Try again.");
        }
      }}
    >
      <label className="field"><span>Report a correction</span><textarea name="message" required minLength={8} placeholder="What looks out of date?" /></label>
      <button className="btn ghost">Send to the publisher queue</button>
      {done ? <p className="meta">Sent. A publisher can see it without changing your plan notes.</p> : null}
      {error ? <p className="error" role="alert">{error}</p> : null}
    </form>
  );
}

export function CheckoutButton() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  return (
    <div>
      <button
        className="btn primary"
        disabled={pending}
        onClick={async () => {
          setPending(true);
          setError(null);
          try {
            const result = await send("/api/v1/checkout", { method: "POST", body: JSON.stringify({ offerId: "offer_founding" }) });
            router.push(result.url);
          } catch (err) {
            setError(err instanceof Error ? err.message : "Try again.");
            setPending(false);
          }
        }}
      >
        {pending ? "Unlocking…" : "Unlock for $7.99"}
      </button>
      {error ? <p className="error" role="alert">{error}</p> : null}
    </div>
  );
}

export function RefundButton({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <button
        className="btn ghost"
        onClick={async () => {
          setError(null);
          try {
            await send(`/api/v1/orders/${orderId}/refund`, { method: "POST" });
            router.refresh();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Try again.");
          }
        }}
      >
        Reset test access
      </button>
      {error ? <p className="error" role="alert">{error}</p> : null}
    </div>
  );
}

export function SignOutButton({ className = "btn ghost", children = "Sign out" }: { className?: string; children?: React.ReactNode }) {
  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        await fetch("/api/v1/session", { method: "DELETE", credentials: "same-origin" });
        window.location.assign("/");
      }}
    >
      {children}
    </button>
  );
}

export function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <button
        className="btn ghost"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            setError(null);
          } catch {
            setError("Clipboard permission was blocked. Select the draft and copy it manually.");
          }
        }}
      >
        {copied ? "Copied" : "Copy draft"}
      </button>
      {error ? <p className="error" role="alert">{error}</p> : null}
    </div>
  );
}
