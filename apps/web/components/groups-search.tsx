"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { AddGroupForm } from "@/components/add-group";
import { IconClose, IconSearch } from "@/components/icons";
import { TownSearch } from "@/components/town-search";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const STATUSES = [
  { value: "confirmed_allowed", label: "Business posts allowed" },
  { value: "restricted", label: "Business posts restricted" },
  { value: "not_allowed", label: "Business posts not allowed" },
  { value: "unknown", label: "Rules not checked" },
];

export type GroupSearchFilters = {
  q?: string;
  city?: string;
  category?: string;
  audience?: string;
  status?: string;
  membership?: string;
  day?: string;
  chip?: string;
};

export function GroupsToolbar({
  filters,
  filterOptions,
}: {
  filters: GroupSearchFilters;
  filterOptions: { cities: string[]; categories: string[]; audiences: string[] };
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [city, setCity] = useState(filters.city ?? "");
  return (
    <div className="groups-tools">
      <div className="groups-actions">
        <button type="button" className="icon-btn" aria-label="Search groups" onClick={() => dialog.current?.showModal()}>
          <IconSearch />
        </button>
        <AddGroupForm />
      </div>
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
          <div className="groups-search-grid">
            <TownSearch label="Town" name="city" value={city} placeholder="Search a town" onChange={setCity} />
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

export function groupsHref(filters: GroupSearchFilters, day = filters.day): string {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.city) params.set("city", filters.city);
  if (filters.category) params.set("category", filters.category);
  if (filters.audience) params.set("audience", filters.audience);
  if (filters.status) params.set("status", filters.status);
  if (filters.membership) params.set("membership", filters.membership);
  if (day) params.set("day", day);
  if (filters.chip) params.set("chip", filters.chip);
  const query = params.toString();
  return query ? `/groups?${query}` : "/groups";
}

export function GroupDaySwitch({ filters }: { filters: GroupSearchFilters }) {
  const selected = filters.day ?? "";
  return (
    <div className="groups-days" role="tablist" aria-label="Posting day">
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
  if (filters.city) labels.push(filters.city);
  if (filters.status) labels.push(STATUSES.find((item) => item.value === filters.status)?.label ?? filters.status);
  if (filters.category) labels.push(filters.category);
  if (filters.audience) labels.push(labelAudience(filters.audience));
  if (filters.membership === "under-5000") labels.push("Under 5,000 members");
  if (filters.membership === "5000-15000") labels.push("5,000 to 15,000 members");
  if (filters.membership === "15000-plus") labels.push("15,000 or more members");
  if (filters.chip === "favorites") labels.push("Joined");
  return labels;
}
