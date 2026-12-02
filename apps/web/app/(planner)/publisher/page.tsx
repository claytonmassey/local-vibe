import { redirect } from "next/navigation";
import { currentActor } from "@/lib/current";
import { adminQueue, listStaff } from "@/lib/services";
import { AdminManager, GroupDecision, PublisherActions } from "@/components/publisher";

export const metadata = { title: "Approvals" };

export default async function PublisherPage() {
  const actor = await currentActor();
  if (!actor) redirect("/login");
  if (actor.user.role !== "admin" && actor.user.role !== "super_admin" && actor.user.role !== "publisher") redirect("/home");
  const queue = adminQueue(actor);
  const canApprove = actor.user.role === "admin" || actor.user.role === "super_admin";
  const staff = actor.user.role === "super_admin" ? await listStaff(actor) : null;
  return (
    <div className="stack" style={{ gap: 22 }}>
      <header>
        <p className="eyebrow">{actor.user.role === "super_admin" ? "Super admin" : canApprove ? "Admin" : "Publisher"}</p>
        <h1 className="display" style={{ fontSize: "clamp(40px, 6vw, 64px)" }}>Approvals</h1>
        <p className="lede">New Facebook groups land here. Approve adds the group to the directory. It stays unverified until the rules are checked.</p>
      </header>
      {canApprove ? (
        <section className="stack">
          {queue.pending.length === 0 ? (
            <div className="empty">
              <h2>No groups are waiting</h2>
              <p>When someone adds a Facebook group, it shows up here with Approve and Decline.</p>
            </div>
          ) : queue.pending.map((item) => (
            <article key={item.id} className="card flat stack">
              <div className="split-line">
                <div>
                  <h2 style={{ fontSize: 32 }}>{item.name}</h2>
                  <p className="meta">{item.city}</p>
                </div>
                <span className="pill unknown">Not verified</span>
              </div>
              <p>{item.note}</p>
              {item.url ? <p><a href={item.url}>Open on Facebook</a></p> : null}
              <GroupDecision id={item.id} />
            </article>
          ))}
        </section>
      ) : null}
      {staff ? (
        <section className="card flat stack">
          <h2>Admins</h2>
          <p className="muted">Admins can approve groups. Only you can add or remove them, and they need an account first.</p>
          <AdminManager people={staff.people} />
        </section>
      ) : null}
      <details className="quiet-tools">
        <summary>Research tools</summary>
        <div className="stack">
          <PublisherActions />
          <section className="stack">
            <h2 className="serif">Research queue</h2>
            {queue.queue.length === 0 ? <p className="muted">Nothing else is waiting.</p> : queue.queue.map((item) => (
              <article key={item.id} className="card flat split-line">
                <div>
                  <strong>{item.name}</strong>
                  <p className="meta">{item.city}</p>
                </div>
                <span className="pill unknown">{item.reason}</span>
              </article>
            ))}
          </section>
          <section className="card flat">
            <h2>Workbook preview</h2>
            <p>{queue.preview.accepted} rows could be staged. {queue.preview.skipped} blank rows skipped. Nothing publishes from a failed preview.</p>
            {queue.preview.issues.length ? (
              <ul>
                {queue.preview.issues.map((issue) => <li key={`${issue.row}${issue.code}`}>Row {issue.row} · {issue.field} · {issue.message}</li>)}
              </ul>
            ) : null}
          </section>
          <section>
            <h2 className="serif">Open corrections</h2>
            {queue.corrections.length === 0 ? <p className="muted">No buyer corrections waiting.</p> : queue.corrections.map((item) => (
              <p key={item.id}>{item.message}</p>
            ))}
          </section>
          <section>
            <h2 className="serif">Edition log</h2>
            <ul>{queue.history.map((item) => <li key={item.id}>{item.at} — {item.text}</li>)}</ul>
          </section>
        </div>
      </details>
    </div>
  );
}
