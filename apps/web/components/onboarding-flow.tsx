"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { BUSINESS_CATEGORIES, joinCategories, parseCategories } from "@marketmap/domain";
import { ReminderTimeFields } from "./reminder-time";
const ZONES = [
  ["America/Chicago", "Central"],
  ["America/New_York", "Eastern"],
  ["America/Denver", "Mountain"],
  ["America/Los_Angeles", "Pacific"],
] as const;

type Recommendation = {
  id: string;
  name: string;
  city: string;
  reason: string;
  favorite: boolean;
  fixture: boolean;
};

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

export function OnboardingFlow({ towns }: { towns: string[] }) {
  const [step, setStep] = useState(0);
  const [town, setTown] = useState(towns[0] ?? "Magnolia");
  const [zip, setZip] = useState("77354");
  const [timeZone, setTimeZone] = useState("America/Chicago");
  const [businessName, setBusinessName] = useState("");
  const [categories, setCategories] = useState<string[]>(["Photography"]);
  const [categoryDraft, setCategoryDraft] = useState("");
  const [reminders, setReminders] = useState(true);
  const [time, setTime] = useState("08:00");
  const [groups, setGroups] = useState<Recommendation[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (town.trim().length < 2 || !/^\d{5}$/.test(zip.trim())) {
      setError("Enter the town and a 5-digit ZIP.");
      return;
    }
    const savedCategories = parseCategories([...categories, categoryDraft]);
    if (!businessName.trim() || !savedCategories.length) {
      setError("Add the business name and type.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      await send("/api/v1/onboarding", {
        method: "POST",
        body: JSON.stringify({
          businessName: businessName.trim(),
          category: joinCategories(savedCategories),
          town: town.trim(),
          zip: zip.trim(),
          timeZone,
          offerings: "",
          audience: "",
          serviceArea: "",
          hours: "",
          contact: "",
          boundaries: "",
          tone: "Friendly",
          remindersOptIn: reminders,
        }),
      });
      await send("/api/v1/notifications", {
        method: "PATCH",
        body: JSON.stringify({ enabled: reminders, windows: true, personal: false, time }),
      });
      const recommended = await send("/api/v1/recommendations");
      setGroups(recommended.items ?? []);
      setStep(3);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Try again.");
    } finally {
      setPending(false);
    }
  }

  async function join(id: string) {
    setError(null);
    try {
      await send("/api/v1/favorites", { method: "POST", body: JSON.stringify({ groupId: id }) });
      setGroups((current) => current.map((item) => item.id === id ? { ...item, favorite: true } : item));
      window.dispatchEvent(new Event("posternia-reminders"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not join that group.");
    }
  }

  if (step === 3) {
    return (
      <div className="stack" style={{ gap: 16 }}>
        <p className="eyebrow">Groups for you</p>
        <h1 className="display" style={{ fontSize: "clamp(36px, 5vw, 52px)" }}>Join a few local groups.</h1>
        <p className="lede">These listings match {town} and {joinCategories(categories)}. Joining follows the group in Posternia so it shows on Home, and the phone can remind you on posting days.</p>
        {groups.length === 0 ? <p className="meta">No close matches yet. You can search the full directory next.</p> : (
          <div className="follow-list">
            {groups.map((group) => (
              <article key={group.id} className="follow-row">
                <div>
                  <strong><Link href={`/groups/${group.id}`}>{group.name}</Link></strong>
                  <p className="meta">{group.city} · {group.reason}</p>
                  {group.fixture ? <p className="meta"><strong>Fixture listing · demonstration data</strong></p> : null}
                </div>
                <button className="btn ghost" type="button" disabled={group.favorite} onClick={() => join(group.id)}>
                  {group.favorite ? "Joined" : "Join"}
                </button>
              </article>
            ))}
          </div>
        )}
        {error ? <p className="error" role="alert">{error}</p> : null}
        <div className="btn-row">
          <Link className="btn primary" href="/home">Go to Home</Link>
          <Link className="btn ghost" href="/groups">See all groups</Link>
        </div>
      </div>
    );
  }

  return (
    <form className="stack" style={{ gap: 16 }} onSubmit={step < 2 ? (event) => { event.preventDefault(); setError(null); setStep(step + 1); } : save}>
      <p className="eyebrow">Step {step + 1} of 3</p>
      {step === 0 ? (
        <>
          <h1 className="display" style={{ fontSize: "clamp(36px, 5vw, 52px)" }}>Where are you located?</h1>
          <p className="lede">Town and ZIP decide which local groups we recommend.</p>
          <div className="chip-row">
            {towns.map((item) => (
              <button key={item} type="button" className={town === item ? "chip on" : "chip"} onClick={() => setTown(item)}>{item}</button>
            ))}
          </div>
          <label className="field"><span>Town</span><input value={town} onChange={(event) => setTown(event.target.value)} required minLength={2} /></label>
          <label className="field"><span>ZIP</span><input value={zip} onChange={(event) => setZip(event.target.value)} pattern="\d{5}" required /></label>
          <label className="field">
            <span>Timezone</span>
            <select value={timeZone} onChange={(event) => setTimeZone(event.target.value)}>
              {ZONES.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
            </select>
          </label>
        </>
      ) : null}
      {step === 1 ? (
        <>
          <h1 className="display" style={{ fontSize: "clamp(36px, 5vw, 52px)" }}>What type of business are you?</h1>
          <p className="lede">This stays on your profile and helps match groups that welcome your kind of work.</p>
          <label className="field"><span>Business name</span><input value={businessName} onChange={(event) => setBusinessName(event.target.value)} required placeholder="Clay's Hut" /></label>
          <p className="meta">Pick from the list or add your own. Each category is stored as a type.</p>
          <div className="chip-row">
            {BUSINESS_CATEGORIES.map((item) => {
              const selected = categories.some((value) => value.toLowerCase() === item.toLowerCase());
              return (
                <button
                  key={item}
                  type="button"
                  className={selected ? "chip on" : "chip"}
                  onClick={() => setCategories(selected ? categories.filter((value) => value.toLowerCase() !== item.toLowerCase()) : parseCategories([...categories, item]))}
                >
                  {item}
                </button>
              );
            })}
          </div>
          {categories.filter((item) => !BUSINESS_CATEGORIES.some((value) => value.toLowerCase() === item.toLowerCase())).length ? (
            <div className="chip-row">
              {categories.filter((item) => !BUSINESS_CATEGORIES.some((value) => value.toLowerCase() === item.toLowerCase())).map((item) => (
                <button key={item} type="button" className="chip on" onClick={() => setCategories(categories.filter((value) => value !== item))}>{item}</button>
              ))}
            </div>
          ) : null}
          <label className="field"><span>Add a category</span><input value={categoryDraft} onChange={(event) => setCategoryDraft(event.target.value)} placeholder="Portrait studio" /></label>
          <button className="btn" type="button" disabled={!categoryDraft.trim()} onClick={() => { setCategories(parseCategories([...categories, categoryDraft])); setCategoryDraft(""); }}>Add category</button>
        </>
      ) : null}
      {step === 2 ? (
        <>
          <h1 className="display" style={{ fontSize: "clamp(36px, 5vw, 52px)" }}>When should reminders arrive?</h1>
          <p className="lede">On days a group you join allows a post, Posternia can notify you at this hour and minute.</p>
          <label className="check">
            <input type="checkbox" checked={reminders} onChange={(event) => setReminders(event.target.checked)} />
            <span>Send a notification when I can post in a group</span>
          </label>
          <div className="reminder-time-block">
            <p className="field-label">Notify at</p>
            <ReminderTimeFields value={time} disabled={!reminders} onChange={setTime} />
          </div>
        </>
      ) : null}
      {error ? <p className="error" role="alert">{error}</p> : null}
      <div className="btn-row">
        {step > 0 ? <button className="btn ghost" type="button" onClick={() => setStep(step - 1)}>Back</button> : null}
        <button className="btn primary" disabled={pending}>{step < 2 ? "Continue" : pending ? "Saving…" : "See recommended groups"}</button>
      </div>
    </form>
  );
}
