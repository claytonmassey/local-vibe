"use client";

import { addDays, civilToday, reminderMoments } from "@marketmap/domain";
import { useEffect } from "react";

const GRACE_MS = 12 * 60 * 60 * 1000;

export function NotificationWatcher() {
  useEffect(() => {
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
    let timer = 0;
    let cancelled = false;

    async function arm() {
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
      const planResponse = await fetch(`/api/v1/plans?from=${from}&to=${to}`, { credentials: "same-origin" });
      if (!planResponse.ok || cancelled) return;
      const plan = await planResponse.json();
      const moments = reminderMoments(
        plan.items ?? [],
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
      const next = moments[0];
      if (!next || cancelled) return;
      const key = `posternia-notified-${next.date}`;
      if (localStorage.getItem(key)) return;
      const delay = Math.max(0, next.at.getTime() - Date.now());
      timer = window.setTimeout(() => {
        if (localStorage.getItem(key)) return;
        new Notification(next.title, { body: next.body });
        localStorage.setItem(key, "1");
      }, delay);
    }

    arm().catch(() => undefined);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  return null;
}
