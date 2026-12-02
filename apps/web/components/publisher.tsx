"use client";

import { useState, type FormEvent } from "react";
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

export function AdminManager({ people }: { people: Array<{ id: string; name: string; email: string; role: string }> }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function add(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      await post("/api/v1/admin/staff", { email });
      setEmail("");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Try again.");
    } finally {
      setPending(false);
    }
  }
  async function remove(id: string) {
    setError(null);
    try {
      await post(`/api/v1/admin/staff/${id}`, undefined, "DELETE");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Try again.");
    }
  }
  return (
    <div className="stack">
      {people.map((person) => (
        <div key={person.id} className="split-line">
          <div>
            <strong>{person.name}</strong>
            <p className="meta">{person.email} · {person.role === "super_admin" ? "Super admin" : "Admin"}</p>
          </div>
          {person.role === "admin" ? <button type="button" className="btn quiet" onClick={() => remove(person.id)}>Remove</button> : null}
        </div>
      ))}
      <form className="split-line" onSubmit={add}>
        <label className="field" style={{ flex: 1 }}><span>Email of an existing account</span><input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required placeholder="name@example.com" /></label>
        <button className="btn primary" type="submit" disabled={pending}>{pending ? "Adding…" : "Add admin"}</button>
      </form>
      {error ? <p className="error" role="alert">{error}</p> : null}
    </div>
  );
}
