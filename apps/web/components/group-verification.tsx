"use client";

import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { GroupListing, RuleWindow } from "@marketmap/domain";

const sourceTypes = [
  ["group_rules", "Group rules"],
  ["pinned_post", "Pinned post"],
  ["admin_announcement", "Admin announcement"],
  ["admin_reply", "Admin reply"],
  ["official_info", "Official group information"],
  ["screenshot", "Screenshot"],
] as const;
const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

type WindowDraft = Omit<RuleWindow, "startLocal" | "endLocal" | "maxPerWeek"> & {
  startLocal: string;
  endLocal: string;
  maxPerWeek: string;
};
type TextField = "name" | "url" | "city" | "county" | "categories" | "audience" | "memberCount" | "countCheckedOn" | "countProvenance" | "privacy" | "joinAccess" | "locality" | "distanceMiles" | "distanceMethod" | "promotionStatus" | "ruleSummary" | "evidenceDate" | "evidenceSummary" | "confidence" | "listingStatus" | "sourceType" | "sourceUrl";
type Draft = Record<TextField, string> & { windows: WindowDraft[] };
type PublisherRecord = { group: GroupListing; fingerprint: string };

function draftFor(group: GroupListing): Draft {
  const savedSourceType = group.sourceFields?.["evidence source type"] ?? "";
  return {
    name: group.name,
    url: group.url,
    city: group.city,
    county: group.county,
    categories: group.categories.join("\n"),
    audience: group.audience,
    memberCount: group.memberCount == null ? "" : String(group.memberCount),
    countCheckedOn: group.countCheckedOn ?? "",
    countProvenance: group.countProvenance ?? "",
    privacy: group.privacy,
    joinAccess: group.joinAccess,
    locality: group.locality,
    distanceMiles: group.distanceMiles == null ? "" : String(group.distanceMiles),
    distanceMethod: group.distanceMethod,
    promotionStatus: group.promotionStatus,
    ruleSummary: group.ruleSummary,
    evidenceDate: group.evidenceDate ?? "",
    evidenceSummary: group.evidenceSummary,
    confidence: group.confidence,
    listingStatus: group.listingStatus,
    sourceType: sourceTypes.some(([value]) => value === savedSourceType) ? savedSourceType : "",
    sourceUrl: group.sourceFields?.["evidence source url"] ?? "",
    windows: group.windows.map((window) => ({ ...window, weekdays: [...window.weekdays], startLocal: window.startLocal ?? "", endLocal: window.endLocal ?? "", maxPerWeek: String(window.maxPerWeek) })),
  };
}

function windowError(windows: WindowDraft[], restricted: boolean): string | null {
  for (const [index, window] of windows.entries()) {
    const label = `Window ${index + 1}`;
    if (window.weekdays.length === 0) return `${label}: select at least one allowed weekday.`;
    if (!Number.isSafeInteger(Number(window.maxPerWeek)) || Number(window.maxPerWeek) < 1 || Number(window.maxPerWeek) > 1000) return `${label}: enter a weekly limit between 1 and 1,000.`;
    if (window.endLocal && (!window.startLocal || window.endLocal <= window.startLocal)) return `${label}: the end time must be after the start time on the same day.`;
    if (!window.timeZone.trim()) return `${label}: enter the timezone used by the group.`;
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: window.timeZone.trim() });
    } catch {
      return `${label}: enter a valid timezone, such as America/Chicago.`;
    }
    if (restricted && !window.conditions.trim()) return `${label}: record the conditions that members must acknowledge before posting.`;
  }
  return null;
}

export function GroupVerification({ group, fingerprint, defaultTimeZone }: PublisherRecord & { defaultTimeZone: string }) {
  const router = useRouter();
  const [record, setRecord] = useState<PublisherRecord>({ group, fingerprint });
  const [draft, setDraft] = useState<Draft>(() => draftFor(group));
  const [pending, setPending] = useState<"save" | "reload" | null>(null);
  const pendingRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const publishing = draft.listingStatus === "published";
  const evidenceRequired = publishing && draft.promotionStatus !== "unknown";
  const windowsRequired = publishing && (draft.promotionStatus === "confirmed_allowed" || draft.promotionStatus === "restricted");
  const conditionsRequired = publishing && draft.promotionStatus === "restricted";

  function field(name: TextField) {
    return {
      name,
      value: draft[name],
      onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setDraft((current) => ({ ...current, [name]: event.target.value })),
    };
  }

  function editWindow(id: string, changes: Partial<WindowDraft>) {
    setDraft((current) => ({ ...current, windows: current.windows.map((window) => window.id === id ? { ...window, ...changes } : window) }));
  }

  function addWindow() {
    setDraft((current) => ({
      ...current,
      windows: [...current.windows, {
        id: crypto.randomUUID(),
        weekdays: [],
        startLocal: "",
        endLocal: "",
        timeZone: current.windows[0]?.timeZone || defaultTimeZone,
        maxPerWeek: "",
        conditions: "",
      }],
    }));
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pendingRef.current || conflict) return;
    setError(null);
    setMessage(null);
    const invalidWindow = windowError(draft.windows, conditionsRequired);
    if (invalidWindow || (windowsRequired && draft.windows.length === 0)) {
      setError(invalidWindow || "Add at least one complete posting window before publishing an allowed or restricted promotion status.");
      return;
    }
    pendingRef.current = true;
    setPending("save");
    const { sourceType, sourceUrl, ...fields } = draft;
    const body = {
      fingerprint: record.fingerprint,
      sourceType,
      sourceUrl,
      group: {
        ...fields,
        categories: draft.categories.split(/\r?\n/).map((value) => value.trim()).filter(Boolean),
        memberCount: draft.memberCount === "" ? null : Number(draft.memberCount),
        countCheckedOn: draft.countCheckedOn || null,
        countProvenance: draft.countProvenance || null,
        distanceMiles: draft.distanceMiles === "" ? null : Number(draft.distanceMiles),
        evidenceDate: draft.evidenceDate || null,
        windows: draft.windows.map((window) => ({ ...window, weekdays: [...window.weekdays].sort((a, b) => a - b), startLocal: window.startLocal || null, endLocal: window.endLocal || null, timeZone: window.timeZone.trim(), maxPerWeek: Number(window.maxPerWeek), conditions: window.conditions.trim() })),
      },
    };
    try {
      const response = await fetch(`/api/v1/admin/groups/${encodeURIComponent(group.id)}/verification`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (response.status === 409) setConflict(true);
        throw new Error(data.error?.message || "The record could not be saved. Your changes are still here.");
      }
      if (!data.group || typeof data.fingerprint !== "string") {
        setConflict(true);
        throw new Error("The save response was incomplete. Reload the current record before making further changes.");
      }
      const saved = data as PublisherRecord;
      setRecord(saved);
      setDraft(draftFor(saved.group));
      setMessage(saved.group.listingStatus === "published" ? "Listing saved to the published directory. The evidence check is recorded in its history." : "Review saved. The group remains in the publisher research queue.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Try again. Your changes are still here.");
    } finally {
      pendingRef.current = false;
      setPending(null);
    }
  }

  async function reload() {
    if (pendingRef.current) return;
    pendingRef.current = true;
    setPending("reload");
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(`/api/v1/admin/groups/${encodeURIComponent(group.id)}/verification`, { credentials: "same-origin", cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error?.message || "The current record could not be loaded. Your changes are still here.");
      if (!data.group || typeof data.fingerprint !== "string") throw new Error("The current record could not be loaded. Your changes are still here.");
      const current = data as PublisherRecord;
      setRecord(current);
      setDraft(draftFor(current.group));
      setConflict(false);
      setMessage("Loaded the current saved record. Review it before making further changes.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Try again.");
    } finally {
      pendingRef.current = false;
      setPending(null);
    }
  }

  return (
    <form className="stack" style={{ gap: 20 }} onSubmit={save}>
      {record.group.fixture ? <p className="notice">Demo fixture: saving this record keeps its fixture label visible.</p> : null}
      {record.group.ambiguousRecurrence ? <p className="notice">Imported recurrence needs review: {record.group.ambiguousRecurrence}. Record only the posting windows supported by the evidence.</p> : null}
      <fieldset disabled={pending !== null} className="stack" style={{ border: 0, padding: 0, margin: 0, minWidth: 0, gap: 20 }}>
        <section className="card flat stack">
          <h2>Group and audience</h2>
          <div className="form-grid two">
            <label className="field"><span>Group name</span><input {...field("name")} required minLength={2} maxLength={200} /></label>
            <label className="field"><span>Direct Facebook group link</span><input {...field("url")} type="url" required maxLength={500} placeholder="https://www.facebook.com/groups/…" /></label>
            <label className="field"><span>City</span><input {...field("city")} required maxLength={120} /></label>
            <label className="field"><span>County</span><input {...field("county")} maxLength={120} /></label>
            <label className="field"><span>Business categories · one per line</span><textarea {...field("categories")} placeholder="Use the categories supported by the group rules." /></label>
            <label className="field"><span>Community / audience type</span><input {...field("audience")} required maxLength={200} /><small className="meta">Who the group serves. Keep this separate from the types of businesses that may promote.</small></label>
            <label className="field"><span>Privacy</span><select {...field("privacy")}><option value="unknown">Unknown</option><option value="public">Public</option><option value="private">Private</option></select></label>
            <label className="field"><span>Joining access</span><select {...field("joinAccess")}><option value="unknown">Unknown</option><option value="open_request">Open request</option><option value="admin_approval">Admin approval</option><option value="invitation">Invitation</option></select></label>
          </div>
        </section>

        <section className="card flat stack">
          <h2>Member count and coverage</h2>
          <p className="meta">Publication requires a dated count of at least 1,000 members with a recorded source, plus qualifying local coverage and an assessed distance.</p>
          <div className="form-grid two">
            <label className="field"><span>Member count</span><input {...field("memberCount")} type="number" min={0} step={1} required={publishing} /></label>
            <label className="field"><span>Count checked on</span><input {...field("countCheckedOn")} type="date" required={publishing} /></label>
            <label className="field"><span>Count source</span><select {...field("countProvenance")} required={publishing}><option value="">Unknown</option><option value="live">Live count</option><option value="screenshot">Screenshot</option><option value="historical">Historical record</option><option value="estimate">Estimate · requires review</option></select></label>
            <label className="field"><span>Local coverage</span><select {...field("locality")}><option value="unknown">Unknown</option><option value="core">Core area</option><option value="edge">Edge of coverage</option><option value="outside">Outside coverage</option></select></label>
            <label className="field"><span>Assessed distance · miles</span><input {...field("distanceMiles")} type="number" min={0} step="any" required={publishing} /></label>
            <label className="field"><span>Distance method</span><input {...field("distanceMethod")} required={publishing} maxLength={300} placeholder="Describe how and from where the distance was checked." /></label>
          </div>
        </section>

        <section className="card flat stack">
          <h2>Promotion rules and evidence</h2>
          <div className="form-grid two">
            <label className="field"><span>Promotion status</span><select {...field("promotionStatus")}><option value="unknown">Unknown · needs verification</option><option value="confirmed_allowed">Confirmed allowed</option><option value="restricted">Restricted · conditions apply</option><option value="not_allowed">Not allowed</option></select></label>
            <label className="field"><span>Confidence</span><select {...field("confidence")}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></label>
          </div>
          <label className="field"><span>Rule summary</span><textarea {...field("ruleSummary")} maxLength={5000} /></label>
          <div className="form-grid two">
            <label className="field"><span>Evidence source type</span><select {...field("sourceType")} required={evidenceRequired}><option value="">Not yet checked</option>{sourceTypes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <label className="field"><span>Evidence checked on</span><input {...field("evidenceDate")} type="date" required={evidenceRequired} /></label>
          </div>
          <label className="field"><span>Evidence source link{draft.sourceType === "screenshot" ? " · optional for screenshots" : ""}</span><input {...field("sourceUrl")} type="url" maxLength={1000} required={evidenceRequired && draft.sourceType !== "screenshot"} placeholder="https://…" /></label>
          <label className="field"><span>Evidence summary</span><textarea {...field("evidenceSummary")} required={evidenceRequired} maxLength={5000} placeholder="Describe the rule checked, the relevant wording, and any limits or exceptions. For a screenshot, identify the captured source." /></label>
          <p className="meta">Choose review or research while evidence is incomplete. Allowed and restricted claims need a complete posting window and rule evidence checked within 90 days before publication.</p>
        </section>

        <section className="card flat stack">
          <h2>Posting windows</h2>
          <p className="meta">Add each supported weekly schedule separately. Leave times blank only when the rule permits an all-day window. A weekly limit and a timezone are required for every window.</p>
          {draft.windows.length === 0 ? <p className="muted">No posting windows recorded.</p> : null}
          {draft.windows.map((window, index) => (
            <fieldset key={window.id} className="card flat stack" style={{ minWidth: 0 }}>
              <legend>Window {index + 1}</legend>
              <div className="chips" role="group" aria-label={`Window ${index + 1} allowed weekdays`}>
                {weekdays.map((day, value) => <label key={day} className="check"><input type="checkbox" checked={window.weekdays.includes(value)} onChange={(event) => editWindow(window.id, { weekdays: event.target.checked ? [...window.weekdays, value] : window.weekdays.filter((item) => item !== value) })} /><span>{day}</span></label>)}
              </div>
              <div className="form-grid two">
                <label className="field"><span>Start time · local</span><input type="time" value={window.startLocal} onChange={(event) => editWindow(window.id, { startLocal: event.target.value })} /></label>
                <label className="field"><span>End time · local, same day</span><input type="time" value={window.endLocal} onChange={(event) => editWindow(window.id, { endLocal: event.target.value })} /></label>
                <label className="field"><span>Timezone</span><input value={window.timeZone} onChange={(event) => editWindow(window.id, { timeZone: event.target.value })} required maxLength={100} placeholder="America/Chicago" /></label>
                <label className="field"><span>Maximum posts per week</span><input type="number" min={1} max={1000} step={1} value={window.maxPerWeek} onChange={(event) => editWindow(window.id, { maxPerWeek: event.target.value })} required /></label>
              </div>
              <label className="field"><span>Conditions to follow{conditionsRequired ? " · required for restricted posting" : ""}</span><textarea value={window.conditions} onChange={(event) => editWindow(window.id, { conditions: event.target.value })} maxLength={2000} required={conditionsRequired} /></label>
              <div className="btn-row"><button type="button" className="btn ghost small" onClick={() => setDraft((current) => ({ ...current, windows: current.windows.filter((item) => item.id !== window.id) }))}>Remove window {index + 1}</button></div>
            </fieldset>
          ))}
          <div className="btn-row"><button type="button" className="btn ghost" disabled={draft.windows.length >= 30} onClick={addWindow}>Add posting window</button></div>
        </section>

        {record.group.sourceFields && Object.keys(record.group.sourceFields).length > 0 ? (
          <details className="quiet-tools">
            <summary>Original source fields</summary>
            <dl className="stack">{Object.entries(record.group.sourceFields).map(([name, value]) => <div key={name}><dt><strong>{name}</strong></dt><dd style={{ margin: "4px 0 0", whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{value || "—"}</dd></div>)}</dl>
          </details>
        ) : null}

        <section className="card flat stack">
          <h2>Save review</h2>
          <label className="field"><span>Listing visibility</span><select {...field("listingStatus")}><option value="review">Review queue</option><option value="research">Research</option><option value="published">Published directory</option></select></label>
          <p className="meta">Saving records the reviewer and the evidence check in the group’s history. Published listings must pass the count, coverage, and rule checks above.</p>
          <div className="btn-row"><button type="submit" className="btn primary" disabled={conflict}>{pending === "save" ? "Saving review…" : publishing ? "Save published listing" : "Save review"}</button></div>
        </section>
      </fieldset>
      {message ? <p className="notice info" role="status">{message}</p> : null}
      {error ? <p className="error" role="alert">{error}</p> : null}
      {conflict ? (
        <div className="notice stack" role="alert">
          <p>Another publisher saved a newer record. Your changes are preserved above. Copy anything you want to keep before reloading the saved version.</p>
          <div className="btn-row"><button type="button" className="btn ghost" disabled={pending !== null} onClick={reload}>{pending === "reload" ? "Loading current record…" : "Reload current record and replace my changes"}</button></div>
        </div>
      ) : null}
    </form>
  );
}
