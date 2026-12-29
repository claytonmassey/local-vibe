"use client";

import Link from "next/link";
import { useRef } from "react";
import { IconClose, IconFilter, IconSearch } from "@/components/icons";

export type BusinessSearchFilters = {
  q?: string;
  town?: string;
  category?: string;
};

export function BusinessesToolbar({
  filters,
  filterOptions,
}: {
  filters: BusinessSearchFilters;
  filterOptions: { towns: string[]; categories: string[] };
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const active = activeFilters(filters);

  return (
    <div className="businesses-toolbar">
      <div className="groups-tools">
        <form className="groups-search-bar" action="/businesses">
          <IconSearch size={18} />
          <input name="q" defaultValue={filters.q} placeholder="Search businesses" aria-label="Search businesses" />
          {filters.town ? <input type="hidden" name="town" value={filters.town} /> : null}
          {filters.category ? <input type="hidden" name="category" value={filters.category} /> : null}
        </form>
        <button type="button" className="groups-filter-btn" onClick={() => dialog.current?.showModal()}>
          <IconFilter size={18} />
          <span>Filters</span>
        </button>
      </div>
      {filterOptions.categories.length ? (
        <div className="business-type-row" aria-label="Business types">
          <Link className={!filters.category ? "chip on" : "chip"} href={businessesHref({ ...filters, category: undefined })}>Any type</Link>
          {filterOptions.categories.map((category) => (
            <Link
              key={category}
              className={filters.category === category ? "chip on" : "chip"}
              href={businessesHref({ ...filters, category: filters.category === category ? undefined : category })}
            >
              {category}
            </Link>
          ))}
        </div>
      ) : null}
      {active.length ? (
        <div className="groups-active-filters">
          {active.map((item) => <span key={item} className="pill neutral">{item}</span>)}
          <Link className="btn quiet" href="/businesses">Clear</Link>
        </div>
      ) : null}
      <dialog className="modal group-modal groups-search-modal" ref={dialog} aria-labelledby="businesses-search-title">
        <form className="groups-search-panel" action="/businesses">
          <header className="groups-search-head">
            <div>
              <p className="eyebrow">Directory</p>
              <h2 id="businesses-search-title">Search businesses</h2>
            </div>
            <button type="button" className="icon-btn" aria-label="Close" onClick={() => dialog.current?.close()}>
              <IconClose />
            </button>
          </header>
          <label className="field">
            <span>Keyword</span>
            <input name="q" defaultValue={filters.q} placeholder="Name, service, town, ZIP, or owner" autoFocus />
          </label>
          <div className="groups-search-grid">
            <label className="field">
              <span>Town</span>
              <select name="town" defaultValue={filters.town ?? ""}>
                <option value="">Any town</option>
                {filterOptions.towns.map((town) => <option key={town} value={town}>{town}</option>)}
              </select>
            </label>
            <label className="field">
              <span>Service type</span>
              <select name="category" defaultValue={filters.category ?? ""}>
                <option value="">Any type</option>
                {filterOptions.categories.map((category) => <option key={category} value={category}>{category}</option>)}
              </select>
            </label>
          </div>
          <div className="btn-row">
            <button className="btn primary">Show businesses</button>
            <Link className="btn ghost" href="/businesses">Clear</Link>
          </div>
        </form>
      </dialog>
    </div>
  );
}

function activeFilters(filters: BusinessSearchFilters): string[] {
  const labels: string[] = [];
  if (filters.q) labels.push(`“${filters.q}”`);
  if (filters.town) labels.push(filters.town);
  if (filters.category) labels.push(filters.category);
  return labels;
}

function businessesHref(filters: BusinessSearchFilters): string {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.town) params.set("town", filters.town);
  if (filters.category) params.set("category", filters.category);
  const suffix = params.toString();
  return suffix ? `/businesses?${suffix}` : "/businesses";
}
