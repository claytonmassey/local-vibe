"use client";

import Link from "next/link";
import { useState } from "react";

export function GroupsSearch({ query }: { query?: string }) {
  const [open, setOpen] = useState(Boolean(query));

  if (!open) {
    return (
      <button type="button" className="btn ghost" onClick={() => setOpen(true)}>
        Search groups
      </button>
    );
  }

  return (
    <form className="groups-search" action="/groups">
      <label className="field">
        <span>Search groups</span>
        <input name="q" defaultValue={query} placeholder="Name, city or keyword" autoFocus />
      </label>
      <div className="btn-row">
        <button className="btn primary">Search</button>
        {query ? <Link className="btn ghost" href="/groups">Clear</Link> : (
          <button type="button" className="btn ghost" onClick={() => setOpen(false)}>Cancel</button>
        )}
      </div>
    </form>
  );
}
