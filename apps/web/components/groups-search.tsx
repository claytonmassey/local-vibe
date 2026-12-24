"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { IconClose, IconFilter, IconSearch } from "@/components/icons";
import { TownSearch } from "@/components/town-search";
import { groupsHref, type GroupSearchFilters } from "@/lib/groups-href";

export type { GroupSearchFilters };

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const STATUSES = [
  { value: "confirmed_allowed", label: "Business posts allowed" },
  { value: "restricted", label: "Business posts restricted" },
  { value: "not_allowed", label: "Business posts not allowed" },
  { value: "unknown", label: "Rules not checked" },
];

const RADII = [
  { value: "5", label: "5 mi" },
  { value: "10", label: "10 mi" },
  { value: "15", label: "15 mi" },
  { value: "25", label: "25 mi" },
  { value: "50", label: "50 mi" },
  { value: "any", label: "Any" },
];

export function GroupsToolbar({
  filters,
  filterOptions,
  defaultTown = "",
}: {
  filters: GroupSearchFilters;
  filterOptions: { cities: string[]; categories: string[]; audiences: string[] };
  defaultTown?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [city, setCity] = useState(filters.city || defaultTown);
  const [radius, setRadius] = useState(filters.radius || (filters.city ? "25" : "any"));
  const radiusTown = city || defaultTown;
  useEffect(() => {
    setCity(filters.city || defaultTown);
    setRadius(filters.radius || (filters.city ? "25" : "any"));
  }, [defaultTown, filters.city, filters.radius]);
  return (
    <div className="groups-tools">
      <form className="groups-search-bar" action="/groups">
        <IconSearch size={18} />
        <input name="q" defaultValue={filters.q} placeholder="Search groups" aria-label="Search groups" />
        {filters.city ? <input type="hidden" name="city" value={filters.city} /> : null}
        {filters.radius ? <input type="hidden" name="radius" value={filters.radius} /> : null}
        {filters.category ? <input type="hidden" name="category" value={filters.category} /> : null}
        {filters.audience ? <input type="hidden" name="audience" value={filters.audience} /> : null}
        {filters.status ? <input type="hidden" name="status" value={filters.status} /> : null}
        {filters.membership ? <input type="hidden" name="membership" value={filters.membership} /> : null}
        {filters.day ? <input type="hidden" name="day" value={filters.day} /> : null}
        {filters.chip ? <input type="hidden" name="chip" value={filters.chip} /> : null}
      </form>
      <button type="button" className="groups-filter-btn" onClick={() => dialog.current?.showModal()}>
        <IconFilter size={18} />
        <span>Filters</span>
      </button>
      <dialog className="modal group-modal groups-search-modal" ref={dialog} aria-labelledby="groups-search-title">
        <form className="groups-search-panel" action="/groups">
          <header className="groups-search-head">
            <div>
              <p className="eyebrow">Facebook groups</p>
              <h2 id="groups-search-title">Search groups</h2>
            </div>
            <button type="button" className="icon-btn" aria-label="Close" onClick={() => dialog.current?.close()}>
              <IconClose />
            </button>
          </header>
          <label className="field">
            <span>Keyword</span>
            <input name="q" defaultValue={filters.q} placeholder="Name, town, ZIP, category, or rule" autoFocus />
          </label>
          <div className="groups-search-location">
            <TownSearch label="Town" name="city" value={city} placeholder="Search a town" onChange={(value) => { setCity(value); if (value && radius === "any") setRadius("25"); }} />
            <div className="groups-radius">
              <span>Radius</span>
              <input type="hidden" name="radius" value={radiusTown ? radius : ""} />
              {radiusTown && !city ? <input type="hidden" name="city" value={radiusTown} /> : null}
              <div className="groups-radius-list">
                {RADII.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    className={radius === item.value ? "groups-radius-chip on" : "groups-radius-chip"}
                    disabled={!radiusTown}
                    onClick={() => setRadius(item.value)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="groups-search-grid">
            <label className="field">
              <span>Posting status</span>
              <select name="status" defaultValue={filters.status ?? ""}>
                <option value="">Any status</option>
                {STATUSES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
            </label>
            <label className="field">
              <span>Business category</span>
              <select name="category" defaultValue={filters.category ?? ""}>
                <option value="">Any category</option>
                {filterOptions.categories.map((category) => <option key={category} value={category}>{category}</option>)}
              </select>
            </label>
            <label className="field">
              <span>Community</span>
              <select name="audience" defaultValue={filters.audience ?? ""}>
                <option value="">Any community</option>
                {filterOptions.audiences.map((audience) => <option key={audience} value={audience}>{labelAudience(audience)}</option>)}
              </select>
            </label>
            <label className="field">
              <span>Members</span>
              <select name="membership" defaultValue={filters.membership ?? ""}>
                <option value="">Any size</option>
                <option value="under-5000">Under 5,000</option>
                <option value="5000-15000">5,000 to 15,000</option>
                <option value="15000-plus">15,000 or more</option>
              </select>
            </label>
            <label className="field">
              <span>Posting day</span>
              <select name="day" defaultValue={filters.day ?? ""}>
                <option value="">Any day</option>
                {DAYS.map((day, index) => <option key={day} value={String(index)}>{day}</option>)}
              </select>
            </label>
          </div>
          <label className="check">
            <input type="checkbox" name="chip" value="favorites" defaultChecked={filters.chip === "favorites"} />
            Only groups I joined
          </label>
          <div className="btn-row">
            <button className="btn primary">Show groups</button>
            <Link className="btn ghost" href="/groups">Clear</Link>
          </div>
        </form>
      </dialog>
    </div>
  );
}

const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function GroupDaySwitch({ filters }: { filters: GroupSearchFilters }) {
  const selected = filters.day ?? "";
  const days = useRef<HTMLDivElement>(null);
  useEffect(() => {
    days.current?.querySelector(".groups-day.on")?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [selected]);
  return (
    <div className="groups-days" role="tablist" aria-label="Posting day" ref={days}>
      <Link className={selected ? "groups-day" : "groups-day on"} href={groupsHref(filters, "")} role="tab" aria-selected={!selected}>
        All
      </Link>
      {DAY_SHORT.map((label, index) => {
        const value = String(index);
        const on = selected === value;
        return (
          <Link key={label} className={on ? "groups-day on" : "groups-day"} href={groupsHref(filters, value)} role="tab" aria-selected={on}>
            {label}
          </Link>
        );
      })}
    </div>
  );
}

export function GroupActiveFilters({ filters }: { filters: GroupSearchFilters }) {
  const active = otherFilters(filters);
  if (!active.length && !filters.day) return null;
  if (!active.length) return null;
  return (
    <div className="groups-active-filters">
      {active.map((item) => <span key={item} className="pill neutral">{item}</span>)}
    </div>
  );
}

function labelAudience(value: string): string {
  return value.replaceAll("_", " ").replace(/^\w/, (char) => char.toUpperCase());
}

function otherFilters(filters: GroupSearchFilters): string[] {
  const labels: string[] = [];
  if (filters.q) labels.push(`“${filters.q}”`);
  if (filters.city) labels.push(filters.radius && filters.radius !== "any" ? `${filters.city} · ${filters.radius} mi` : filters.city);
  else if (filters.radius && filters.radius !== "any") labels.push(`${filters.radius} mi`);
  if (filters.status) labels.push(STATUSES.find((item) => item.value === filters.status)?.label ?? filters.status);
  if (filters.category) labels.push(filters.category);
  if (filters.audience) labels.push(labelAudience(filters.audience));
  if (filters.membership === "under-5000") labels.push("Under 5,000 members");
  if (filters.membership === "5000-15000") labels.push("5,000 to 15,000 members");
  if (filters.membership === "15000-plus") labels.push("15,000 or more members");
  if (filters.chip === "favorites") labels.push("Joined");
  return labels;
}
