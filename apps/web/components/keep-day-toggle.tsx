"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function KeepDayToggle({
  groupId,
  day,
  kept,
  schedule,
}: {
  groupId: string;
  day: number;
  kept: boolean;
  schedule: { weekdays: number[]; startLocal: string | null; endLocal: string | null; notes: string } | null;
}) {
  const router = useRouter();
  const [checked, setChecked] = useState(kept);
  const [pending, setPending] = useState(false);

  async function toggle(next: boolean) {
    setPending(true);
    setChecked(next);
    try {
      const current = schedule?.weekdays?.length ? schedule.weekdays : [];
      const weekdays = next
        ? [...new Set([...current, day])].sort((left, right) => left - right)
        : current.filter((item) => item !== day);
      if (weekdays.length === 0) {
        const response = await fetch(`/api/v1/favorites/${groupId}`, { method: "DELETE", credentials: "same-origin" });
        if (!response.ok) throw new Error("Could not update that day.");
      } else {
        const response = await fetch(`/api/v1/groups/${groupId}/schedule`, {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            weekdays,
            startLocal: schedule?.startLocal ?? null,
            endLocal: schedule?.endLocal ?? null,
            notes: schedule?.notes ?? "",
          }),
        });
        if (!response.ok) throw new Error("Could not update that day.");
      }
      window.dispatchEvent(new Event("posternia-reminders"));
      router.refresh();
    } catch {
      setChecked(!next);
    } finally {
      setPending(false);
    }
  }

  return (
    <label className="keep-day">
      <input
        type="checkbox"
        checked={checked}
        disabled={pending}
        onChange={(event) => void toggle(event.target.checked)}
      />
      <span>Keep</span>
    </label>
  );
}
