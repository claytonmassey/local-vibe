"use client";

import { useEffect, useId, useState } from "react";

type TownMatch = { name: string; state: string; label: string };

export function TownSearch({
  label,
  name,
  value,
  required,
  placeholder = "Search a town",
  onChange,
}: {
  label: string;
  name?: string;
  value: string;
  required?: boolean;
  placeholder?: string;
  onChange: (value: string) => void;
}) {
  const listId = useId();
  const [query, setQuery] = useState(value);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<TownMatch[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    setQuery(value);
  }, [value]);

  useEffect(() => {
    const q = query.trim();
    if (!open || q.length < 2 || q === value) {
      setItems([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    const timer = window.setTimeout(() => {
      fetch(`/api/v1/towns?q=${encodeURIComponent(q)}`, { credentials: "same-origin" })
        .then(async (response) => {
          const payload = await response.json().catch(() => null) as { items?: TownMatch[]; error?: { message?: string } } | null;
          if (!response.ok) throw new Error(payload?.error?.message ?? "Town search failed.");
          setItems(payload?.items ?? []);
          setError(null);
        })
        .catch((err: unknown) => {
          setItems([]);
          setError(err instanceof Error ? err.message : "Town search failed.");
        })
        .finally(() => setSearching(false));
    }, 180);
    return () => window.clearTimeout(timer);
  }, [open, query, value]);

  return (
    <label className="field town-search">
      <span>{label}</span>
      {name ? <input type="hidden" name={name} value={value} /> : null}
      <input
        value={query}
        required={required && !value}
        placeholder={placeholder}
        autoComplete="off"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        onFocus={() => setOpen(true)}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
          if (value) onChange("");
        }}
        onBlur={() => window.setTimeout(() => setOpen(false), 120)}
      />
      {open && (items.length > 0 || error || query.trim().length >= 2) ? (
        <ul className="town-search-list" id={listId} role="listbox">
          {items.map((item) => (
            <li key={item.label}>
              <button
                type="button"
                role="option"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  onChange(item.label);
                  setQuery(item.label);
                  setItems([]);
                  setOpen(false);
                }}
              >
                {item.label}
              </button>
            </li>
          ))}
          {searching ? <li className="town-search-empty">Searching towns…</li> : null}
          {!searching && !items.length && !error ? <li className="town-search-empty">No matching towns</li> : null}
          {error ? <li className="town-search-empty">{error}</li> : null}
        </ul>
      ) : null}
    </label>
  );
}
