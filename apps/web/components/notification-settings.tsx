"use client";

import { reminderTimeLabel } from "@marketmap/domain";
import { useEffect, useState, type FormEvent } from "react";
import { ReminderTimeFields } from "./reminder-time";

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
  const [enabled, setEnabled] = useState(initial.remindersOptIn && initial.notifyWindows);
  const [time, setTime] = useState(initial.notificationTime || "08:00");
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
        body: JSON.stringify({ enabled, windows: true, personal: false, time }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error?.message || "Could not save reminders.");
      window.dispatchEvent(new Event("posternia-reminders"));
      setMessage(`Saved. Reminders use ${reminderTimeLabel(time)} in ${initial.timeZone}.`);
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
    if (permission === "granted") window.dispatchEvent(new Event("posternia-reminders"));
  }

  return (
    <form className="card reminder-card" onSubmit={save}>
      <label className="reminder-toggle">
        <input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} />
        <span>
          <strong>Send a notification when I can post in a group</strong>
          <em>On days a followed group allows a post.</em>
        </span>
      </label>
      <div className="reminder-time-block">
        <p className="field-label">Notify at</p>
        <ReminderTimeFields value={time} disabled={!enabled} onChange={setTime} />
        <p className="meta">{initial.timeZone}</p>
      </div>
      <div className="reminder-actions">
        <button className="btn primary" disabled={pending}>{pending ? "Saving…" : "Save reminders"}</button>
        {browser === "granted" ? <span className="meta">This browser can notify while Posternia is open.</span> : null}
        {browser === "denied" ? <span className="meta">Browser notifications are blocked for this site.</span> : null}
        {browser === "default" ? <button type="button" className="btn ghost" onClick={allowBrowser}>Allow in this browser</button> : null}
      </div>
      {message ? <p className="meta">{message}</p> : null}
      {error ? <p className="error" role="alert">{error}</p> : null}
    </form>
  );
}
