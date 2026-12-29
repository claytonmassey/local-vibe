"use client";

import { useState, type KeyboardEvent } from "react";
import { BUSINESS_CATEGORIES, joinCategories, parseCategories } from "@marketmap/domain";

export function CategoriesField({ initial }: { initial?: string }) {
  const [categories, setCategories] = useState(() => parseCategories(initial));
  const [draft, setDraft] = useState("");

  function addCategory(value = draft) {
    const next = parseCategories([...categories, value]);
    setCategories(next);
    setDraft("");
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      addCategory();
    }
  }

  const unused = BUSINESS_CATEGORIES.filter((item) => !categories.some((value) => value.toLowerCase() === item.toLowerCase()));

  return (
    <div className="service-types">
      <p className="field-label">Categories</p>
      <p className="meta">Pick from the list or add your own. Each category is stored as a type people can use to find you.</p>
      <input type="hidden" name="category" value={joinCategories([...categories, draft])} required />
      {categories.length ? (
        <ul className="service-type-list">
          {categories.map((item) => (
            <li key={item}>
              <span className="pill neutral">{item}</span>
              <button type="button" className="btn quiet" onClick={() => setCategories(categories.filter((value) => value !== item))}>Remove</button>
            </li>
          ))}
        </ul>
      ) : null}
      {unused.length ? (
        <div className="chip-row">
          {unused.map((item) => (
            <button key={item} type="button" className="chip" onClick={() => addCategory(item)}>{item}</button>
          ))}
        </div>
      ) : null}
      <div className="service-type-add">
        <label className="field">
          <span>Add a category</span>
          <input value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={onKeyDown} placeholder="Portrait studio" maxLength={80} />
        </label>
        <button className="btn" type="button" onClick={() => addCategory()} disabled={!draft.trim()}>Add</button>
      </div>
    </div>
  );
}
