"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { PlanItemDto } from "@marketmap/contracts";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ChoiceRow, DayChips, FREQUENCIES } from "@/components/group-fields";
import { BUSINESS_CATEGORIES, joinCategories, parseCategories } from "@marketmap/domain";
import { TownSearch } from "@/components/town-search";
import { IconCheck, IconPlus } from "@/components/icons";
import { prepareBusinessLogo } from "@/lib/prepare-business-logo";
import { CategoriesField } from "@/components/categories-field";
import { ServiceTypesField } from "@/components/service-types-field";

const PROFILE_TABS = [
  { id: "names", label: "Names" },
  { id: "where", label: "Where" },
  { id: "services", label: "Services" },
  { id: "contact", label: "Contact" },
  { id: "posts", label: "Posts" },
] as const;

type ProfileTab = (typeof PROFILE_TABS)[number]["id"];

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

export function OnboardingForm({ initial, next = "/home", submitLabel = "Save and continue" }: { initial?: { id?: string; ownerName?: string; businessName: string; category: string; town?: string; cities?: string[]; zip: string; timeZone: string; about?: string; services?: string; offerings: string; audience?: string; serviceArea?: string; hours?: string; website?: string; phone?: string; email?: string; logoUrl?: string | null; contact?: string; boundaries?: string; tone: string; remindersOptIn?: boolean }; next?: string; submitLabel?: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [tab, setTab] = useState<ProfileTab>("names");
  const [logoUrl, setLogoUrl] = useState(initial?.logoUrl ?? null);
  const [logoBusy, setLogoBusy] = useState(false);
  const [towns, setTowns] = useState(initial?.cities?.length ? initial.cities : [initial?.town ?? ""]);
  const logoInput = useRef<HTMLInputElement>(null);

  async function uploadLogo(file: File) {
    setLogoBusy(true);
    setError(null);
    try {
      const prepared = await prepareBusinessLogo(file);
      const body = new FormData();
      body.set("file", prepared);
      const response = await fetch("/api/v1/business/logo", { method: "POST", credentials: "same-origin", body });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error?.message || "The logo could not be saved.");
      setLogoUrl(data.business?.logoUrl ? `${data.business.logoUrl}?t=${Date.now()}` : null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The logo could not be saved.");
    } finally {
      setLogoBusy(false);
      if (logoInput.current) logoInput.current.value = "";
    }
  }

  async function removeLogo() {
    setLogoBusy(true);
    setError(null);
    try {
      await send("/api/v1/business/logo", { method: "DELETE" });
      setLogoUrl(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The logo could not be removed.");
    } finally {
      setLogoBusy(false);
    }
  }

  return (
    <form
      className="profile-form"
      noValidate
      onSubmit={async (event) => {
        event.preventDefault();
        const formEl = event.currentTarget;
        if (!formEl.checkValidity()) {
          const invalid = formEl.querySelector<HTMLElement>(":invalid");
          const pane = invalid?.closest<HTMLElement>("[data-profile-tab]");
          const nextTab = pane?.dataset.profileTab as ProfileTab | undefined;
          if (nextTab) setTab(nextTab);
          window.setTimeout(() => formEl.reportValidity(), 0);
          return;
        }
        const form = new FormData(formEl);
        const selectedTowns = towns.map((town) => town.trim()).filter(Boolean);
        if (!selectedTowns.length) {
          setTab("where");
          setError("Enter at least one town.");
          return;
        }
        setPending(true);
        setError(null);
        try {
          await send("/api/v1/onboarding", {
            method: "POST",
            body: JSON.stringify({
              ownerName: form.get("ownerName"),
              businessName: form.get("businessName"),
              category: form.get("category"),
              town: selectedTowns[0],
              cities: selectedTowns,
              zip: form.get("zip"),
              timeZone: form.get("timeZone"),
              about: form.get("about"),
              services: form.get("services"),
              offerings: form.get("offerings"),
              audience: form.get("audience"),
              serviceArea: selectedTowns.slice(1).join(", ") || form.get("serviceArea"),
              hours: form.get("hours"),
              website: form.get("website"),
              phone: form.get("phone"),
              email: form.get("email"),
              contact: form.get("contact"),
              boundaries: form.get("boundaries"),
              tone: form.get("tone"),
              remindersOptIn: form.get("remindersOptIn") === "on",
            }),
          });
          window.location.assign(next);
        } catch (err) {
          setError(err instanceof Error ? err.message : "Try again.");
        } finally {
          setPending(false);
        }
      }}
    >
      <div className="profile-tabs" role="tablist" aria-label="Business profile sections">
        {PROFILE_TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={tab === item.id ? "on" : undefined}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <section className="profile-section" data-profile-tab="names" hidden={tab !== "names"}>
        <h2>Names</h2>
        {initial?.id ? (
          <div className="profile-logo">
            <span className="directory-mark large" aria-hidden="true">
              {logoUrl ? <img src={logoUrl} alt="" /> : initials(initial.businessName)}
            </span>
            <div>
              <p className="field-label">Logo</p>
              <p className="meta">Shown on your listing and in the directory.</p>
              <div className="btn-row">
                <button className="btn" type="button" disabled={logoBusy} onClick={() => logoInput.current?.click()}>{logoBusy ? "Saving…" : logoUrl ? "Replace logo" : "Add logo"}</button>
                {logoUrl ? <button className="btn" type="button" disabled={logoBusy} onClick={() => void removeLogo()}>Remove</button> : null}
              </div>
              <input ref={logoInput} className="sr-only" type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                if (file) void uploadLogo(file);
              }} />
            </div>
          </div>
        ) : null}
        <div className="form-grid two">
          <label className="field"><span>Your name</span><input name="ownerName" defaultValue={initial?.ownerName} placeholder="The name people should see" /></label>
          <label className="field"><span>Business name</span><input name="businessName" defaultValue={initial?.businessName} required /></label>
          <div className="span-2"><CategoriesField initial={initial?.category} /></div>
        </div>
      </section>
      <section className="profile-section" data-profile-tab="where" hidden={tab !== "where"}>
        <h2>Where</h2>
        <div className="form-grid two">
          <div className="town-list span-2">
            {towns.map((town, index) => (
              <div className="town-row" key={index}>
                <TownSearch
                  label={index === 0 ? "Town" : `Town ${index + 1}`}
                  value={town}
                  required={index === 0}
                  onChange={(next) => setTowns(towns.map((item, itemIndex) => itemIndex === index ? next : item))}
                />
                {towns.length > 1 ? <button type="button" className="btn ghost" onClick={() => setTowns(towns.filter((_, itemIndex) => itemIndex !== index))}>Remove</button> : null}
              </div>
            ))}
            {towns.length < 12 ? <button type="button" className="btn ghost" onClick={() => setTowns([...towns, ""])}>Add another town</button> : null}
          </div>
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
        </div>
      </section>
      <section className="profile-section" data-profile-tab="services" hidden={tab !== "services"}>
        <h2>Services</h2>
        <div className="form-grid two">
          <label className="field span-2"><span>About</span><textarea name="about" defaultValue={initial?.about} placeholder="A short description people can read on your listing." /></label>
          <div className="span-2"><ServiceTypesField initial={initial?.services} /></div>
          <label className="field span-2"><span>What you actually offer</span><textarea name="offerings" defaultValue={initial?.offerings} placeholder="The services or products a post is allowed to mention." /></label>
          <label className="field span-2"><span>Who it is for</span><textarea name="audience" defaultValue={initial?.audience} placeholder="Families, new homeowners, downtown shops." /></label>
        </div>
      </section>
      <section className="profile-section" data-profile-tab="contact" hidden={tab !== "contact"}>
        <h2>Contact</h2>
        <div className="form-grid two">
          <label className="field span-2"><span>Website</span><input name="website" defaultValue={initial?.website} placeholder="clayshut.com" inputMode="url" /></label>
          <label className="field"><span>Phone</span><input name="phone" defaultValue={initial?.phone} placeholder="A number you are willing to share" inputMode="tel" /></label>
          <label className="field"><span>Public email</span><input name="email" type="email" defaultValue={initial?.email} placeholder="hello@yourbusiness.com" /></label>
          <label className="field"><span>Hours</span><input name="hours" defaultValue={initial?.hours} placeholder="Tue–Fri, 9–5, or by appointment" /></label>
          <label className="field"><span>Other ways to reach you</span><input name="contact" defaultValue={initial?.contact} placeholder="A booking note or extra contact detail" /></label>
        </div>
      </section>
      <section className="profile-section" data-profile-tab="posts" hidden={tab !== "posts"}>
        <h2>Posts</h2>
        <div className="form-grid two">
          <label className="field span-2"><span>Leave these out</span><textarea name="boundaries" defaultValue={initial?.boundaries} placeholder="Prices, discounts, years in business, customer names." /></label>
          <label className="field">
            <span>Preferred tone</span>
            <select name="tone" defaultValue={initial?.tone ?? "Friendly"}>
              {["Friendly", "Professional", "Warm", "Direct"].map((tone) => <option key={tone}>{tone}</option>)}
            </select>
          </label>
          <label className="check">
            <input type="checkbox" name="remindersOptIn" defaultChecked={initial?.remindersOptIn} />
            <span>Send a notification when I can post in a group. Set the exact time in Settings.</span>
          </label>
        </div>
      </section>
      <div>
        <button className="btn primary" disabled={pending}>{pending ? "Saving…" : submitLabel}</button>
        {error ? <p className="error" role="alert">{error}</p> : null}
      </div>
    </form>
  );
}

function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("") || "B";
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

export function FavoriteButton({ groupId, favorite, primary = false }: { groupId: string; favorite: boolean; primary?: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="favorite-action">
      <button
        className={primary && !favorite ? "btn primary" : "btn ghost"}
        onClick={async () => {
          setError(null);
          try {
            if (favorite) await send(`/api/v1/favorites/${groupId}`, { method: "DELETE" });
            else await send("/api/v1/favorites", { method: "POST", body: JSON.stringify({ groupId }) });
            window.dispatchEvent(new Event("posternia-reminders"));
            router.refresh();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Try again.");
          }
        }}
      >
        {favorite ? <IconCheck size={16} /> : <IconPlus size={16} />}
        {favorite ? "Joined" : "Join"}
      </button>
      {error ? <p className="error" role="alert">{error}</p> : null}
    </div>
  );
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function PostingTimes({
  groupId,
  joined,
  schedule,
  suggestion,
}: {
  groupId: string;
  joined: boolean;
  schedule: { weekdays: number[]; startLocal: string | null; endLocal: string | null; notes: string; daysLabel: string; timeLabel: string } | null;
  suggestion: { weekdays: number[]; startLocal: string | null; endLocal: string | null } | null;
}) {
  const router = useRouter();
  const starting = schedule ?? suggestion;
  const [days, setDays] = useState<number[]>(starting?.weekdays ?? []);
  const [start, setStart] = useState(starting?.startLocal ?? "");
  const [end, setEnd] = useState(starting?.endLocal ?? "");
  const [notes, setNotes] = useState(schedule?.notes ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  function toggle(day: number) {
    setDays((current) => current.includes(day) ? current.filter((item) => item !== day) : [...current, day].sort((left, right) => left - right));
  }

  return (
    <form className="stack" onSubmit={async (event) => {
      event.preventDefault();
      setPending(true);
      setError(null);
      try {
        await send(`/api/v1/groups/${groupId}/schedule`, {
          method: "POST",
          body: JSON.stringify({ weekdays: days, startLocal: start || null, endLocal: end || null, notes }),
        });
        window.dispatchEvent(new Event("posternia-reminders"));
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not save the posting times.");
      } finally {
        setPending(false);
      }
    }}>
      {joined ? null : <p className="meta">Saving these times joins the group and turns on reminders for those days.</p>}
      <div className="day-row" role="group" aria-label="Days you can post">
        {WEEKDAYS.map((label, day) => (
          <button key={label} type="button" className={days.includes(day) ? "day on" : "day"} aria-pressed={days.includes(day)} onClick={() => toggle(day)}>{label}</button>
        ))}
      </div>
      <div className="grid-2">
        <label>Start<input type="time" value={start} onChange={(event) => setStart(event.target.value)} /></label>
        <label>End<input type="time" value={end} onChange={(event) => setEnd(event.target.value)} /></label>
      </div>
      <label>Notes<textarea value={notes} maxLength={400} onChange={(event) => setNotes(event.target.value)} placeholder="What the group allows in that window" /></label>
      <button className="btn primary" disabled={pending || days.length === 0}>{pending ? "Saving…" : joined ? "Save posting times" : "Join and save posting times"}</button>
      {error ? <p className="error" role="alert">{error}</p> : null}
    </form>
  );
}

type GroupDetailsValue = {
  county: string;
  region: string;
  zips: string;
  memberCount: string;
  category: string;
  audience: string;
  promotion: string;
  postingDays: string;
  postingFrequency: string;
  approvalRequired: string;
  privacy: string;
  rules: string;
  notes: string;
};

const emptyDetails: GroupDetailsValue = {
  county: "",
  region: "",
  zips: "",
  memberCount: "",
  category: "",
  audience: "",
  promotion: "",
  postingDays: "",
  postingFrequency: "",
  approvalRequired: "",
  privacy: "",
  rules: "",
  notes: "",
};

function GroupCategoryFields({ value, onChange }: { value: string; onChange: (next: string) => void }) {
  const categories = parseCategories(value);
  const [draft, setDraft] = useState("");
  function setCategories(next: string[]) {
    onChange(joinCategories(next));
  }
  return (
    <div className="stack">
      <p className="field-label">Business categories</p>
      <div className="groups-radius-list">
        {BUSINESS_CATEGORIES.map((item) => {
          const on = categories.some((category) => category.toLowerCase() === item.toLowerCase());
          return (
            <button key={item} type="button" className={on ? "groups-radius-chip on" : "groups-radius-chip"} onClick={() => setCategories(on ? categories.filter((category) => category.toLowerCase() !== item.toLowerCase()) : parseCategories([...categories, item]))}>
              {item}
            </button>
          );
        })}
        {categories.filter((item) => !BUSINESS_CATEGORIES.some((category) => category.toLowerCase() === item.toLowerCase())).map((item) => (
          <button key={item} type="button" className="groups-radius-chip on" onClick={() => setCategories(categories.filter((category) => category !== item))}>{item}</button>
        ))}
      </div>
      <label className="field"><span>Add a category</span><input value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Portrait studio" /></label>
      <button type="button" className="btn ghost" disabled={!draft.trim()} onClick={() => { setCategories(parseCategories([...categories, draft])); setDraft(""); }}>Add category</button>
    </div>
  );
}

export function GroupDetailsForm({
  groupId,
  name,
  city,
  cities,
  details,
  section,
}: {
  groupId: string;
  name: string;
  city: string;
  cities?: string[];
  details: GroupDetailsValue;
  section: "place" | "rules";
}) {
  const router = useRouter();
  const [groupName, setGroupName] = useState(name);
  const [towns, setTowns] = useState(cities?.length ? cities : [city]);
  const [value, setValue] = useState(details);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  function set<K extends keyof GroupDetailsValue>(key: K, next: string) {
    setValue({ ...value, [key]: next });
  }
  return (
    <form className="stack" noValidate onSubmit={async (event) => {
      event.preventDefault();
      const selectedTowns = towns.map((town) => town.trim()).filter(Boolean);
      if (groupName.trim().length < 2 || !selectedTowns.length) {
        setError("Enter the group name and at least one town.");
        return;
      }
      setPending(true);
      setError(null);
      try {
        await send(`/api/v1/groups/${groupId}`, { method: "PATCH", body: JSON.stringify({ name: groupName, city: selectedTowns[0] ?? "", cities: selectedTowns, ...value }) });
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not save the listing.");
      } finally {
        setPending(false);
      }
    }}>
      <div hidden={section !== "place"} className="stack">
          <label className="field"><span>Group name</span><input required minLength={2} value={groupName} onChange={(event) => setGroupName(event.target.value)} /></label>
          <div className="town-list">
            {towns.map((town, index) => (
              <div className="town-row" key={index}>
                <TownSearch
                  label={index === 0 ? "Town" : `Town ${index + 1}`}
                  value={town}
                  required={index === 0}
                  onChange={(next) => setTowns(towns.map((item, itemIndex) => itemIndex === index ? next : item))}
                />
                {towns.length > 1 ? <button type="button" className="btn ghost" onClick={() => setTowns(towns.filter((_, itemIndex) => itemIndex !== index))}>Remove</button> : null}
              </div>
            ))}
            {towns.length < 12 ? <button type="button" className="btn ghost" onClick={() => setTowns([...towns, ""])}>Add another town</button> : null}
          </div>
          <label className="field"><span>County</span><input value={value.county} onChange={(event) => set("county", event.target.value)} /></label>
          <label className="field"><span>Region</span><input value={value.region} onChange={(event) => set("region", event.target.value)} /></label>
          <label className="field"><span>ZIP codes</span><input value={value.zips} onChange={(event) => set("zips", event.target.value)} placeholder="77354, 77355" /></label>
          <label className="field"><span>Member count</span><input value={value.memberCount} inputMode="numeric" onChange={(event) => set("memberCount", event.target.value)} /></label>
          <GroupCategoryFields value={value.category} onChange={(next) => set("category", next)} />
          <label className="field"><span>Community / audience</span><input value={value.audience} onChange={(event) => set("audience", event.target.value)} /></label>
      </div>
      <div hidden={section !== "rules"} className="stack">
          <ChoiceRow label="Promotion allowed" value={value.promotion} options={[["", "Unknown"], ["yes", "Yes"], ["conditional", "Conditional"], ["no", "No"]]} onChange={(next) => set("promotion", next)} />
          <DayChips value={value.postingDays} onChange={(next) => set("postingDays", next)} />
          <ChoiceRow label="Posting frequency" value={FREQUENCIES.includes(value.postingFrequency) ? value.postingFrequency : ""} options={[["", "Unknown"], ...FREQUENCIES.map((item) => [item, item] as [string, string])]} onChange={(next) => set("postingFrequency", next)} />
          <ChoiceRow label="Approval required" value={value.approvalRequired} options={[["", "Unknown"], ["yes", "Yes"], ["no", "No"]]} onChange={(next) => set("approvalRequired", next)} />
          <ChoiceRow label="Privacy" value={value.privacy} options={[["", "Unknown"], ["public", "Public"], ["private", "Private"]]} onChange={(next) => set("privacy", next)} />
          <label className="field"><span>Rules summary</span><textarea value={value.rules} onChange={(event) => set("rules", event.target.value)} /></label>
          <label className="field"><span>Research notes</span><textarea value={value.notes} onChange={(event) => set("notes", event.target.value)} /></label>
      </div>
      <button className="btn primary" disabled={pending}>{pending ? "Saving…" : "Save listing"}</button>
      {error ? <p className="error" role="alert">{error}</p> : null}
    </form>
  );
}

export { AddGroupForm } from "./add-group";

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
