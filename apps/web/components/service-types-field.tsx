"use client";

import { useState, type KeyboardEvent } from "react";
import { joinServiceTypes, parseServiceTypes } from "@marketmap/domain";

export function ServiceTypesField({ initial }: { initial?: string }) {
  const [types, setTypes] = useState(() => parseServiceTypes(initial));
  const [draft, setDraft] = useState("");

  function addType() {
    const next = parseServiceTypes([...types, draft]);
    setTypes(next);
    setDraft("");
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      addType();
    }
  }

  return (
    <div className="service-types">
      <p className="field-label">Services</p>
      <p className="meta">Each service is stored as a type people can use to find you.</p>
      <input type="hidden" name="services" value={joinServiceTypes([...types, draft])} />
      {types.length ? (
        <ul className="service-type-list">
          {types.map((item) => (
            <li key={item}>
              <span className="pill neutral">{item}</span>
              <button type="button" className="btn quiet" onClick={() => setTypes(types.filter((value) => value !== item))}>Remove</button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="service-type-add">
        <label className="field">
          <span>Add a service</span>
          <input value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={onKeyDown} placeholder="Family sessions" maxLength={80} />
        </label>
        <button className="btn" type="button" onClick={addType} disabled={!draft.trim()}>Add</button>
      </div>
    </div>
  );
}
