"use client";

import { townsWithinRadius } from "@marketmap/domain";

export const COVER_RADII = ["5", "10", "15", "25", "50"] as const;
export const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const FREQUENCIES = ["Daily", "Once a week", "Twice a week", "Special days"];

export function ChoiceRow({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: Array<[string, string]>;
  onChange: (value: string) => void;
}) {
  return (
    <div className="add-group-choice-block">
      <span>{label}</span>
      <div className="groups-radius-list">
        {options.map(([option, text]) => (
          <button key={option || "unknown"} type="button" className={value === option ? "groups-radius-chip on" : "groups-radius-chip"} onClick={() => onChange(option)}>
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

export function CoverageTowns({
  towns,
  coverage,
  onCoverage,
  onAddTown,
}: {
  towns: string[];
  coverage: string;
  onCoverage: (value: string) => void;
  onAddTown: (town: string) => void;
}) {
  const selected = towns.map((town) => town.trim()).filter(Boolean);
  const origin = selected[0] ?? "";
  const nearby = origin
    ? townsWithinRadius(origin, Number(coverage)).filter((item) => !selected.some((town) => town.toLowerCase().includes(item.town.toLowerCase())))
    : [];
  return (
    <>
      <div className="groups-radius">
        <span>Coverage radius</span>
        <div className="groups-radius-list">
          {COVER_RADII.map((miles) => (
            <button key={miles} type="button" className={coverage === miles ? "groups-radius-chip on" : "groups-radius-chip"} onClick={() => onCoverage(miles)}>
              {miles} mi
            </button>
          ))}
        </div>
      </div>
      {origin ? (
        <div className="add-group-nearby">
          <p className="meta">Towns within {coverage} miles of {origin}</p>
          {nearby.length ? (
            <div className="groups-nearby-list">
              {nearby.map((item) => (
                <button
                  key={item.town}
                  type="button"
                  className="groups-nearby-chip"
                  disabled={selected.length >= 12}
                  onClick={() => onAddTown(item.town)}
                >
                  {item.town}
                  <span>{item.miles.toFixed(1)} mi</span>
                </button>
              ))}
            </div>
          ) : <p className="meta">No other founding towns sit inside this radius.</p>}
        </div>
      ) : <p className="meta">Pick a town to see nearby towns in this radius.</p>}
    </>
  );
}

export function DayChips({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <div className="add-group-choice-block">
      <span>Allowed posting days</span>
      <div className="groups-radius-list">
        {DAY_NAMES.map((day) => {
          const on = daySelected(value, day);
          return (
            <button key={day} type="button" className={on ? "groups-radius-chip on" : "groups-radius-chip"} onClick={() => onChange(toggleDay(value, day))}>
              {day.slice(0, 3)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function daySelected(current: string, day: string) {
  const lower = current.toLowerCase();
  return lower.includes(day.toLowerCase()) || new RegExp(`\\b${day.slice(0, 3).toLowerCase()}\\b`).test(lower);
}

export function toggleDay(current: string, day: string) {
  const selected = DAY_NAMES.filter((item) => daySelected(current, item));
  const next = selected.includes(day) ? selected.filter((item) => item !== day) : [...selected, day];
  return DAY_NAMES.filter((item) => next.includes(item)).join(", ");
}
