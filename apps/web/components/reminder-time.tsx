"use client";

import { joinReminderTime, splitReminderTime } from "@marketmap/domain";
import { useEffect, useState } from "react";

export function ReminderTimeFields({
  value,
  disabled,
  onChange,
}: {
  value: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  const clock = splitReminderTime(value);
  const [hour, setHour] = useState(String(clock.hour));

  useEffect(() => {
    setHour(String(splitReminderTime(value).hour));
  }, [value]);

  function commit(nextHour = hour, nextMinute = clock.minute, period = clock.period) {
    onChange(joinReminderTime(Number(nextHour), nextMinute, period));
  }

  function stepMinute(delta: number) {
    if (disabled) return;
    commit(hour, (clock.minute + delta + 60) % 60);
  }

  return (
    <div className={disabled ? "time-clock is-disabled" : "time-clock"}>
      <label className="field">
        <span>Hour</span>
        <input
          type="text"
          inputMode="numeric"
          value={hour}
          disabled={disabled}
          aria-label="Hour"
          onChange={(event) => {
            const next = event.target.value.replace(/\D/g, "").slice(0, 2);
            setHour(next);
            if (next) commit(next, clock.minute);
          }}
          onBlur={() => commit()}
        />
      </label>
      <span className="time-colon" aria-hidden="true">:</span>
      <div className="field">
        <span>Minutes</span>
        <div className="minute-counter">
          <button type="button" aria-label="Decrease minutes" disabled={disabled} onClick={() => stepMinute(-1)}>−</button>
          <strong aria-live="polite">{String(clock.minute).padStart(2, "0")}</strong>
          <button type="button" aria-label="Increase minutes" disabled={disabled} onClick={() => stepMinute(1)}>+</button>
        </div>
      </div>
      <div className="period-toggle" role="group" aria-label="AM or PM">
        {(["AM", "PM"] as const).map((period) => (
          <button
            key={period}
            type="button"
            className={clock.period === period ? "on" : undefined}
            disabled={disabled}
            aria-pressed={clock.period === period}
            onClick={() => commit(hour, clock.minute, period)}
          >
            {period}
          </button>
        ))}
      </div>
    </div>
  );
}
