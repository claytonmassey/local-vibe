"use client";

import { addDays, civilToday, reminderMoments } from "@marketmap/domain";
import { useEffect } from "react";

const GRACE_MS = 12 * 60 * 60 * 1000;

function noticeKey(date: string, at: Date) {
  return `posternia-notified-${date}-${at.toISOString()}`;
}

export function NotificationWatcher() {
  useEffect(() => {
    if (typeof Notification === "undefined") return;
    let timer = 0;
    let cancelled = false;

    async function arm() {
      if (cancelled || Notification.permission !== "granted") return;
      const meResponse = await fetch("/api/v1/me", { credentials: "same-origin" });
      if (!meResponse.ok || cancelled) return;
      const me = await meResponse.json();
      const business = me.business as {
        remindersOptIn?: boolean;
        notifyWindows?: boolean;
        notifyPersonal?: boolean;
        notificationTime?: string;
        timeZone?: string;
      } | null;
      if (!business?.remindersOptIn || !business.timeZone || !business.notificationTime) return;
      const from = civilToday(business.timeZone);
      const to = addDays(from, 14);
      const [planResponse, postingResponse] = await Promise.all([
        fetch(`/api/v1/plans?from=${from}&to=${to}`, { credentials: "same-origin" }),
        fetch(`/api/v1/posting-reminders?from=${from}&to=${to}`, { credentials: "same-origin" }),
      ]);
      if (!planResponse.ok || cancelled) return;
      const plan = await planResponse.json();
      const posting = postingResponse.ok ? await postingResponse.json() : { items: [] };
      const moments = reminderMoments(
        [...(plan.items ?? []), ...(posting.items ?? [])],
        {
          enabled: true,
          windows: business.notifyWindows !== false,
          personal: business.notifyPersonal !== false,
          time: business.notificationTime,
        },
        business.timeZone,
        new Date(),
        { graceMs: GRACE_MS },
      );
      const next = moments.find((moment) => !localStorage.getItem(noticeKey(moment.date, moment.at)));
      window.clearTimeout(timer);
      if (!next || cancelled) return;
      const key = noticeKey(next.date, next.at);
      const delay = Math.max(0, next.at.getTime() - Date.now());
      timer = window.setTimeout(() => {
        if (cancelled || localStorage.getItem(key)) {
          arm().catch(() => undefined);
          return;
        }
        try {
          new Notification(next.title, { body: next.body });
        } catch {
          // The browser can refuse a notice even after permission is granted.
        }
        localStorage.setItem(key, "1");
        arm().catch(() => undefined);
      }, delay);
    }

    function onRefresh() {
      arm().catch(() => undefined);
    }
    onRefresh();
    window.addEventListener("posternia-reminders", onRefresh);
    window.addEventListener("focus", onRefresh);
    document.addEventListener("visibilitychange", onRefresh);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.removeEventListener("posternia-reminders", onRefresh);
      window.removeEventListener("focus", onRefresh);
      document.removeEventListener("visibilitychange", onRefresh);
    };
  }, []);

  return null;
}
