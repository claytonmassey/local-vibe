"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

async function post(path: string, body?: unknown, method = "POST") {
  const response = await fetch(path, {
    method,
    credentials: "same-origin",
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error?.message || "Try again.");
  return data;
}

type ImportResult = {
  preview: {
    accepted: number;
    skipped: number;
    issues: Array<{ row: number; field: string; code: string; message: string }>;
    blockingIssues: number;
    reviewRequired: number;
  };
  previewHash: string;
  committed: boolean;
  inserted?: number;
  existing?: number;
};

export function PublisherActions() {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [pending, setPending] = useState<"preview" | "import" | "publish" | null>(null);
  const pendingRef = useRef(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function chooseFile(next: File | null) {
    setResult(null);
    setMessage(null);
    setError(null);
    if (next && (!next.name.toLowerCase().endsWith(".xlsx") || next.size > 5 * 1024 * 1024)) {
      setFile(null);
      setError("Choose an XLSX workbook no larger than 5 MB.");
      return;
    }
    setFile(next);
  }

  async function importWorkbook(commit: boolean) {
    if (pendingRef.current || !file || (commit && (!result || result.committed || result.preview.blockingIssues > 0))) return;
    pendingRef.current = true;
    setPending(commit ? "import" : "preview");
    setError(null);
    setMessage(null);
    if (!commit) setResult(null);
    const body = new FormData();
    body.set("file", file);
    body.set("commit", String(commit));
    if (commit && result) body.set("previewHash", result.previewHash);
    try {
      const response = await fetch("/api/v1/admin/imports", { method: "POST", credentials: "same-origin", body });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error?.message || "The workbook could not be processed. Try again.");
      if (!data.preview || typeof data.previewHash !== "string") throw new Error("The preview was incomplete. Try again before importing.");
      const next = data as ImportResult;
      setResult(next);
      if (next.committed) {
        setMessage(`${next.inserted ?? 0} groups imported for review. ${next.existing ?? 0} existing groups were left unchanged.`);
        router.refresh();
      } else if (commit) {
        setError("The workbook has blocking issues. Correct them and preview the updated file before importing.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Try again.");
    } finally {
      pendingRef.current = false;
      setPending(null);
    }
  }

  async function publish() {
    if (pendingRef.current) return;
    pendingRef.current = true;
    setPending("publish");
    setError(null);
    setMessage(null);
    try {
      const data = await post("/api/v1/admin/editions/ed_founding/publish", {});
      setMessage(`Published ${data.version}.`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Try again.");
    } finally {
      pendingRef.current = false;
      setPending(null);
    }
  }

  return (
    <section className="card flat stack">
      <h2>Import a workbook</h2>
      <p className="muted">Preview your XLSX file, correct any blocking issues, then import the groups for publisher review. Each group needs a separate evidence check before publication.</p>
      <label className="field">
        <span>Workbook · XLSX, up to 5 MB</span>
        <input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" disabled={pending !== null} onChange={(event) => chooseFile(event.target.files?.[0] ?? null)} />
      </label>
      <div className="btn-row">
        <button type="button" className="btn ghost" disabled={!file || pending !== null} onClick={() => importWorkbook(false)}>{pending === "preview" ? "Reading workbook…" : "Preview workbook"}</button>
        <button type="button" className="btn primary" disabled={!result || result.committed || result.preview.accepted === 0 || result.preview.blockingIssues > 0 || pending !== null} onClick={() => importWorkbook(true)}>{pending === "import" ? "Importing…" : result?.committed ? "Imported for review" : "Import for review"}</button>
      </div>
      {result ? (
        <div className="stack" aria-live="polite">
          <h3>Preview: {file?.name}</h3>
          <p>{result.preview.accepted} rows ready for review · {result.preview.skipped} blank rows skipped · {result.preview.blockingIssues} blocking issues.</p>
          <p className="meta">{result.preview.reviewRequired} groups require a publisher evidence check. Existing groups are kept as they are.</p>
          {result.preview.blockingIssues > 0 ? <p className="error">Correct the blocking issues in the workbook, then select and preview the updated file.</p> : null}
          {result.preview.issues.length ? (
            <ul>
              {result.preview.issues.map((issue, index) => <li key={`${issue.row}-${issue.code}-${index}`}><strong>Row {issue.row} · {issue.field}:</strong> {issue.message}</li>)}
            </ul>
          ) : <p className="meta">No workbook issues found.</p>}
        </div>
      ) : null}
      {message ? <p className="notice" role="status">{message}</p> : null}
      {error ? <p className="error" role="alert">{error}</p> : null}
      <div className="stack" style={{ borderTop: "1px solid var(--line)", paddingTop: 14 }}>
        <h3>Edition snapshot</h3>
        <p className="meta">Publish the current reviewed directory as a new edition snapshot.</p>
        <div className="btn-row"><button type="button" className="btn ghost" disabled={pending !== null} onClick={publish}>{pending === "publish" ? "Publishing…" : "Publish snapshot"}</button></div>
      </div>
    </section>
  );
}

export function ResolveCorrection({ id }: { id: string }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);
  const pendingRef = useRef(false);
  const [resolved, setResolved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function resolve(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pendingRef.current || resolved || note.trim().length < 8) return;
    pendingRef.current = true;
    setPending(true);
    setError(null);
    try {
      await post(`/api/v1/admin/corrections/${encodeURIComponent(id)}/resolve`, { note: note.trim() });
      setResolved(true);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Try again.");
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  }

  if (resolved) return <p className="notice" role="status">Correction resolved. Your review note has been saved.</p>;
  return (
    <form className="stack" onSubmit={resolve}>
      <label className="field">
        <span>Resolution note</span>
        <textarea value={note} onChange={(event) => setNote(event.target.value)} required minLength={8} maxLength={2000} disabled={pending} placeholder="Describe what you checked and how the record was corrected." />
      </label>
      <div className="btn-row"><button type="submit" className="btn ghost" disabled={pending || note.trim().length < 8}>{pending ? "Resolving…" : "Resolve correction"}</button></div>
      {error ? <p className="error" role="alert">{error}</p> : null}
    </form>
  );
}

export function GroupDecision({ id }: { id: string }) {
  const router = useRouter();
  const [pending, setPending] = useState<"approve" | "decline" | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function decide(kind: "approve" | "decline") {
    setPending(kind);
    setError(null);
    try {
      await post(`/api/v1/admin/groups/${id}/${kind}`, {});
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Try again.");
      setPending(null);
    }
  }
  return (
    <div>
      <div className="btn-row">
        <button type="button" className="btn primary" disabled={pending !== null} onClick={() => decide("approve")}>{pending === "approve" ? "Approving…" : "Approve"}</button>
        <button type="button" className="btn ghost" disabled={pending !== null} onClick={() => decide("decline")}>{pending === "decline" ? "Declining…" : "Decline"}</button>
      </div>
      {error ? <p className="error" role="alert">{error}</p> : null}
    </div>
  );
}

export function RemoveGroup({ id, name, nextHref = "/groups" }: { id: string; name: string; nextHref?: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function remove() {
    if (pending || !window.confirm(`Remove ${name} from Posternia? People who follow it will lose the listing.`)) return;
    setPending(true);
    setError(null);
    try {
      await post(`/api/v1/admin/groups/${id}`, undefined, "DELETE");
      router.push(nextHref);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Try again.");
      setPending(false);
    }
  }
  return (
    <div className="stack">
      <button type="button" className="btn danger" disabled={pending} onClick={() => void remove()}>{pending ? "Removing…" : "Remove group"}</button>
      {error ? <p className="error" role="alert">{error}</p> : null}
    </div>
  );
}

function initial(name: string) {
  const letter = name.trim().charAt(0);
  return letter ? letter.toUpperCase() : "?";
}

function roleLabel(role: string) {
  if (role === "super_admin") return "Super admin";
  if (role === "admin") return "Admin";
  if (role === "publisher") return "Publisher";
  return "Member";
}

export function AdminManager({ people }: { people: Array<{ id: string; name: string; email: string; role: string }> }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [pending, setPending] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const admins = people.filter((person) => person.role === "admin" || person.role === "super_admin");
  const needle = query.trim().toLowerCase();
  const choices = people
    .filter((person) => person.role !== "admin" && person.role !== "super_admin")
    .filter((person) => !needle || `${person.name} ${person.email}`.toLowerCase().includes(needle))
    .sort((a, b) => a.name.localeCompare(b.name));

  function toggle(id: string) {
    setPicked((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  }

  async function add() {
    setPending(true);
    setError(null);
    try {
      await post("/api/v1/admin/staff", { userIds: picked });
      setPicked([]);
      setQuery("");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Try again.");
    } finally {
      setPending(false);
    }
  }

  async function remove(id: string) {
    setRemoving(id);
    setError(null);
    try {
      await post(`/api/v1/admin/staff/${id}`, undefined, "DELETE");
      setPicked((current) => current.filter((item) => item !== id));
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Try again.");
    } finally {
      setRemoving(null);
    }
  }

  return (
    <div className="admin-panel">
      <div className="person-list">
        {admins.map((person) => (
          <div key={person.id} className="person-row">
            <span className="person-mark" aria-hidden="true">{initial(person.name)}</span>
            <div>
              <strong>{person.name}</strong>
              <p className="meta">{person.email}</p>
            </div>
            <span className={person.role === "super_admin" ? "pill allowed" : "pill neutral"}>{roleLabel(person.role)}</span>
            {person.role === "admin" ? (
              <button type="button" className="btn ghost small" disabled={removing === person.id} onClick={() => remove(person.id)}>{removing === person.id ? "Removing…" : "Remove"}</button>
            ) : <span />}
          </div>
        ))}
      </div>
      <div className="admin-add">
        <h3>Add admins</h3>
        <label className="field">
          <span>Search accounts</span>
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name or email" />
        </label>
        {choices.length === 0 ? (
          <p className="muted">{needle ? "No accounts match that search." : "Every account is already an admin."}</p>
        ) : (
          <div className="person-list" role="group" aria-label="Accounts you can add">
            {choices.map((person) => {
              const on = picked.includes(person.id);
              return (
                <label key={person.id} className={on ? "person-pick on" : "person-pick"}>
                  <input type="checkbox" checked={on} onChange={() => toggle(person.id)} />
                  <span className="person-mark" aria-hidden="true">{initial(person.name)}</span>
                  <span>
                    <strong>{person.name}</strong>
                    <span className="meta">{person.email}</span>
                  </span>
                </label>
              );
            })}
          </div>
        )}
        <button type="button" className="btn primary" disabled={pending || picked.length === 0} onClick={add}>
          {pending ? "Adding…" : picked.length === 1 ? "Add 1 admin" : picked.length > 1 ? `Add ${picked.length} admins` : "Add selected"}
        </button>
        {error ? <p className="error" role="alert">{error}</p> : null}
      </div>
    </div>
  );
}
