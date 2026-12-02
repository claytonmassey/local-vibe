"use client";

import { useState } from "react";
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

export function PublisherActions() {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function run(path: string, body: unknown) {
    setError(null);
    try {
      const data = await post(path, body);
      setMessage(path.includes("publish") ? `Published ${data.version}.` : data.committed ? "Import committed." : "Import stayed in review.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Try again.");
    }
  }
  return (
    <div className="btn-row">
      <button type="button" className="btn ghost" onClick={() => run("/api/v1/admin/imports", { commit: true })}>Run import preview</button>
      <button type="button" className="btn primary" onClick={() => run("/api/v1/admin/editions/ed_founding/publish", {})}>Publish snapshot</button>
      {message ? <p className="meta">{message}</p> : null}
      {error ? <p className="error" role="alert">{error}</p> : null}
    </div>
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
