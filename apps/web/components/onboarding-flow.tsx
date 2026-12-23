"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

const TYPES = ["Photography", "Bakery", "Landscaping", "Home services", "Retail", "Professional services", "Food", "Handmade"];
const ZONES = [
  ["America/Chicago", "Central"],
  ["America/New_York", "Eastern"],
  ["America/Denver", "Mountain"],
  ["America/Los_Angeles", "Pacific"],
] as const;
const HOURS = Array.from({ length: 15 }, (_, index) => index + 6);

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

function clock(hour: number) {
  return `${String(hour).padStart(2, "0")}:00`;
}

function clockLabel(value: string) {
  const hour = Number(value.slice(0, 2));
  return `${hour % 12 || 12}:00 ${hour < 12 ? "AM" : "PM"}`;
}

export function OnboardingFlow({ towns }: { towns: string[] }) {
  const [step, setStep] = useState(0);
  const [town, setTown] = useState(towns[0] ?? "Magnolia");
  const [zip, setZip] = useState("77354");
  const [timeZone, setTimeZone] = useState("America/Chicago");
  const [businessName, setBusinessName] = useState("");
  const [category, setCategory] = useState("Photography");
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
    if (!businessName.trim() || !category.trim()) {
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
          category: category.trim(),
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
        body: JSON.stringify({ enabled: reminders, windows: true, personal: true, time }),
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
        <p className="lede">These listings match {town} and {category}. Joining follows the group in Posternia so it shows on Home, and the phone can remind you on posting days.</p>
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
          <div className="chip-row">
            {TYPES.map((item) => (
              <button key={item} type="button" className={category === item ? "chip on" : "chip"} onClick={() => setCategory(item)}>{item}</button>
            ))}
          </div>
          <label className="field"><span>Business type</span><input value={category} onChange={(event) => setCategory(event.target.value)} required placeholder="Photography, bakery, landscaping" /></label>
        </>
      ) : null}
      {step === 2 ? (
        <>
          <h1 className="display" style={{ fontSize: "clamp(36px, 5vw, 52px)" }}>When should reminders arrive?</h1>
          <p className="lede">On posting days for groups you join, Posternia can notify you at this time.</p>
          <label className="check">
            <input type="checkbox" checked={reminders} onChange={(event) => setReminders(event.target.checked)} />
            <span>Remind me on posting days</span>
          </label>
          <label className="field">
            <span>Time</span>
            <select value={time} onChange={(event) => setTime(event.target.value)} disabled={!reminders}>
              {HOURS.map((hour) => {
                const value = clock(hour);
                return <option key={value} value={value}>{clockLabel(value)}</option>;
              })}
            </select>
          </label>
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
