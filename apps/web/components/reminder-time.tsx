"use client";

import { joinReminderTime, splitReminderTime } from "@marketmap/domain";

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

  function commit(nextHour = clock.hour, nextMinute = clock.minute, period = clock.period) {
    if (disabled) return;
    onChange(joinReminderTime(nextHour, nextMinute, period));
  }

  function stepHour(delta: number) {
    const next = clock.hour + delta;
    commit(next > 12 ? 1 : next < 1 ? 12 : next, clock.minute);
  }

  function stepMinute(delta: number) {
    commit(clock.hour, (clock.minute + delta + 60) % 60);
  }

  return (
    <div className={disabled ? "time-clock is-disabled" : "time-clock"}>
      <div className="time-clock-labels">
        <span>Hour</span>
        <span aria-hidden="true" />
        <span>Minutes</span>
      </div>
      <div className="time-clock-controls">
        <div className="minute-counter">
          <button type="button" aria-label="Decrease hour" disabled={disabled} onClick={() => stepHour(-1)}>−</button>
          <strong aria-live="polite">{clock.hour}</strong>
          <button type="button" aria-label="Increase hour" disabled={disabled} onClick={() => stepHour(1)}>+</button>
        </div>
        <span className="time-colon" aria-hidden="true">:</span>
        <div className="minute-counter">
          <button type="button" aria-label="Decrease minutes" disabled={disabled} onClick={() => stepMinute(-1)}>−</button>
          <strong aria-live="polite">{String(clock.minute).padStart(2, "0")}</strong>
          <button type="button" aria-label="Increase minutes" disabled={disabled} onClick={() => stepMinute(1)}>+</button>
        </div>
        <div className="period-toggle" role="group" aria-label="AM or PM">
          {(["AM", "PM"] as const).map((period) => (
            <button
              key={period}
              type="button"
              className={clock.period === period ? "on" : undefined}
              disabled={disabled}
              aria-pressed={clock.period === period}
              onClick={() => commit(clock.hour, clock.minute, period)}
            >
              {period}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
