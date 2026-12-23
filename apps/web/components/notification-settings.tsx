"use client";

import { useEffect, useState, type FormEvent } from "react";

const HOURS = Array.from({ length: 15 }, (_, index) => index + 6);

function clock(hour: number) {
  return `${String(hour).padStart(2, "0")}:00`;
}

function clockLabel(value: string) {
  const hour = Number(value.slice(0, 2));
  const suffix = hour < 12 ? "AM" : "PM";
  const shown = hour % 12 || 12;
  return `${shown}:00 ${suffix}`;
}

export function NotificationSettings({
  initial,
}: {
  initial: {
    timeZone: string;
    remindersOptIn: boolean;
    notificationTime: string;
    notifyWindows: boolean;
    notifyPersonal: boolean;
  };
}) {
  const [enabled, setEnabled] = useState(initial.remindersOptIn);
  const [windows, setWindows] = useState(initial.notifyWindows);
  const [personal, setPersonal] = useState(initial.notifyPersonal);
  const [time, setTime] = useState(HOURS.some((hour) => clock(hour) === initial.notificationTime) ? initial.notificationTime : "08:00");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [browser, setBrowser] = useState<NotificationPermission | "unsupported">("unsupported");
  useEffect(() => {
    if (typeof Notification === "undefined") return;
    setBrowser(Notification.permission);
  }, []);

  async function save(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch("/api/v1/notifications", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ enabled, windows, personal, time }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error?.message || "Could not save reminders.");
      setMessage(`Saved. Reminders use ${clockLabel(time)} in ${initial.timeZone}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save reminders.");
    } finally {
      setPending(false);
    }
  }

  async function allowBrowser() {
    if (typeof Notification === "undefined") return;
    const permission = await Notification.requestPermission();
    setBrowser(permission);
  }

  return (
    <form className="stack" onSubmit={save} style={{ gap: 14, maxWidth: 560 }}>
      <label className="check">
        <input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} />
        <span>Remind me about the plan</span>
      </label>
      <label className="check">
        <input type="checkbox" checked={windows} onChange={(event) => setWindows(event.target.checked)} disabled={!enabled} />
        <span>Posting days for joined groups</span>
      </label>
      <label className="check">
        <input type="checkbox" checked={personal} onChange={(event) => setPersonal(event.target.checked)} disabled={!enabled} />
        <span>Personal reminders</span>
      </label>
      <label className="field">
        <span>Time</span>
        <select value={time} onChange={(event) => setTime(event.target.value)} disabled={!enabled}>
          {HOURS.map((hour) => {
            const value = clock(hour);
            return <option key={value} value={value}>{clockLabel(value)}</option>;
          })}
        </select>
      </label>
      <p className="meta">Reminders arrive at the chosen time, in {initial.timeZone}, on posting days for groups you follow and for planned posts over the next two weeks. This browser can also notify while Posternia is open.</p>
      <div className="btn-row">
        <button className="btn primary" disabled={pending}>{pending ? "Saving…" : "Save reminders"}</button>
        {browser === "granted" ? <span className="meta">Browser notifications are allowed.</span> : null}
        {browser === "denied" ? <span className="meta">Browser notifications are blocked. Allow them for this site in the browser settings.</span> : null}
        {browser === "default" ? <button type="button" className="btn ghost" onClick={allowBrowser}>Allow in this browser</button> : null}
      </div>
      {message ? <p className="meta">{message}</p> : null}
      {error ? <p className="error" role="alert">{error}</p> : null}
    </form>
  );
}
