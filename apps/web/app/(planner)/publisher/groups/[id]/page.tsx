import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { GroupVerification } from "@/components/group-verification";
import { RemoveGroup } from "@/components/publisher";
import { currentActor } from "@/lib/current";
import { ApiError } from "@/lib/errors";
import { getPublisherGroup } from "@/lib/services";

export const metadata = { title: "Review group" };

export default async function PublisherGroupPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await currentActor();
  if (!actor) redirect("/login");
  if (!["publisher", "admin", "super_admin"].includes(actor.user.role)) redirect("/home");
  const { id } = await params;
  let record;
  try {
    record = getPublisherGroup(actor, id);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }

  return (
    <div className="stack" style={{ gap: 22 }}>
      <header className="stack">
        <p className="meta"><Link href="/publisher">Approvals and research</Link> · Group review</p>
        <h1 className="display" style={{ fontSize: "clamp(36px, 6vw, 60px)" }}>{record.group.name}</h1>
        <p className="lede">Check the source, record the current rules, and choose whether this listing is ready for the directory.</p>
        {record.group.url ? <div className="btn-row"><a className="btn ghost" href={record.group.url} target="_blank" rel="noreferrer">Open Facebook group</a></div> : null}
      </header>
      <GroupVerification key={record.group.id} group={record.group} fingerprint={record.fingerprint} defaultTimeZone="America/Chicago" />
      {actor.user.role === "admin" || actor.user.role === "super_admin" ? (
        <section className="card flat stack">
          <h2>Remove group</h2>
          <p className="muted">Take this listing out of Posternia. Follows and planned posts for this group are cleared.</p>
          <RemoveGroup id={record.group.id} name={record.group.name} nextHref="/publisher" />
        </section>
      ) : null}
    </div>
  );
}
