import Link from "next/link";
import { redirect } from "next/navigation";
import { currentActor } from "@/lib/current";
import { adminQueue, listStaff } from "@/lib/services";
import { GroupCard } from "@/components/group-card";
import { AdminManager, GroupDecision, PublisherActions, ResolveCorrection } from "@/components/publisher";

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
        <p className="lede">Review submitted groups, import research, and verify the evidence behind each listing. Approving a submission adds it to the directory with its rules still unverified.</p>
      </header>
      {canApprove ? (
        <section className="stack">
          {queue.pending.length === 0 ? (
            <div className="empty">
              <h2>No groups are waiting</h2>
              <p>When someone adds a Facebook group, it shows up here with Approve and Decline.</p>
            </div>
          ) : (
            <div className="group-grid">
              {queue.pending.map((item) => (
                <GroupCard key={item.id} id={item.id} name={item.name} meta={item.city} summary={item.note} status="unknown" statusLabel="Waiting for review" href={`/publisher/groups/${item.id}`} external={item.url}>
                  <GroupDecision id={item.id} />
                </GroupCard>
              ))}
            </div>
          )}
        </section>
      ) : null}
      {staff ? (
        <section className="card flat stack">
          <h2>Admins</h2>
          <p className="muted">Search accounts, select the people who should approve groups, then add them.</p>
          <AdminManager people={staff.people} />
        </section>
      ) : null}
      <section className="stack">
        <h2 className="serif">Research queue</h2>
        {queue.queue.length === 0 ? <p className="muted">Nothing else is waiting.</p> : queue.queue.map((item) => (
          <article key={item.id} className="card flat split-line">
            <div>
              <strong><Link href={`/publisher/groups/${item.id}`}>{item.name}</Link></strong>
              <p className="meta">{item.city}</p>
            </div>
            <span className="pill unknown">{item.reason}</span>
          </article>
        ))}
      </section>
      <details className="quiet-tools" open>
        <summary>Research tools</summary>
        <div className="stack">
          <section className="card flat stack">
            <h2>Chrome group capture</h2>
            <p className="muted">Download and install the plugin from the website, then open a Facebook group you can already see. Extract the listing fields on that page and send them here for review. The plugin does not collect member posts, and a capture does not verify posting rules.</p>
            <p><Link className="btn primary" href="/publisher/plugin">Install the Chrome plugin</Link></p>
          </section>
          <PublisherActions />
          <section className="stack">
            <h2 className="serif">Open corrections</h2>
            {queue.corrections.length === 0 ? <p className="muted">No buyer corrections waiting.</p> : queue.corrections.map((item) => (
              <article key={item.id} className="card flat stack">
                <h3><Link href={`/publisher/groups/${item.groupId}`}>{item.groupName}</Link></h3>
                <p>{item.message}</p>
                <ResolveCorrection id={item.id} />
              </article>
            ))}
          </section>
          <details className="quiet-tools">
            <summary>All group records ({queue.records.length})</summary>
            <div className="stack">
              {queue.records.length === 0 ? <p className="muted">Import a workbook or review a submission to add a group record.</p> : queue.records.map((item) => (
                <article key={item.id} className="card flat split-line">
                  <div><strong><Link href={`/publisher/groups/${item.id}`}>{item.name}</Link></strong><p className="meta">{item.city}</p></div>
                  <Link className="btn ghost small" href={`/publisher/groups/${item.id}`}>Review record</Link>
                </article>
              ))}
            </div>
          </details>
          <section>
            <h2 className="serif">Edition log</h2>
            <ul>{queue.history.map((item) => <li key={item.id}>{item.at} — {item.text}</li>)}</ul>
          </section>
        </div>
      </details>
    </div>
  );
}
