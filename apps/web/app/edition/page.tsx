import Link from "next/link";
import { AccountNav } from "@/components/account-nav";
import { GroupCard } from "@/components/group-card";
import { Logo } from "@/components/logo";
import { members } from "@/components/ui";
import { currentActor, destinationFor } from "@/lib/current";
import { catalog, matchQuery } from "@/lib/services";

export const metadata = { title: "Greater Magnolia" };
export const dynamic = "force-dynamic";

export default async function EditionPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const actor = await currentActor();
  const { q = "" } = await searchParams;
  const { edition, sample } = catalog();
  const match = q ? matchQuery(q) : null;
  return (
    <div className="site">
      <header className="site-header">
        <div className="site-wrap">
          <Link href="/" aria-label="Posternia home"><Logo /></Link>
          <AccountNav />
        </div>
      </header>
      <main className="site-wrap" style={{ paddingTop: 28, paddingBottom: 64 }}>
        <p className="eyebrow">Edition {edition.version}</p>
        <h1 className="display" style={{ fontSize: "clamp(46px, 7vw, 76px)", maxWidth: "12ch" }}>{edition.name}</h1>
        <p className="lede">{edition.summary}</p>
        <form className="lookup" action="/edition">
          <label className="field"><span>ZIP or town</span><input name="q" defaultValue={q} placeholder="77354 or Magnolia" /></label>
          <button className="btn primary">Look up</button>
        </form>
        {match ? <p className={match.matched ? "notice info" : "notice"} role="status">{match.reason}</p> : null}
        <div className="grid-2" style={{ marginTop: 22 }}>
          <section className="card flat">
            <h2>Coverage</h2>
            <p className="eyebrow">Core</p>
            <div className="towns">{edition.coverage.map((town) => <span key={town}>{town}</span>)}</div>
            <p className="eyebrow" style={{ marginTop: 16 }}>Edge, checked before inclusion</p>
            <div className="towns">{edition.edge.map((town) => <span key={town}>{town}</span>)}</div>
            <p className="meta">Distance is a straight line from the {edition.anchorZip} centroid until a method is approved. Unknown stays unknown.</p>
          </section>
          <section className="card on-forest" style={{ background: "var(--forest-deep)", color: "#ffffff" }}>
            <p className="eyebrow" style={{ color: "#e5e5e5" }}>Founding price</p>
            <h2 style={{ fontSize: 56, color: "#ffffff" }}>{edition.priceLabel}</h2>
            <ul>
              {edition.includes.map((item) => <li key={item}>{item}</li>)}
            </ul>
            <p>{edition.updateSummary}</p>
            <p>{edition.refundSummary}</p>
            <p className="meta">Stripe is not connected yet, so checkout unlocks the edition without a charge. Support {edition.supportEmail}</p>
            <div className="btn-row">
              {actor ? <Link className="btn primary" href={destinationFor(actor)}>Open the planner</Link> : (
                <>
                  <Link className="btn primary" href="/sign-in">Create an account</Link>
                  <Link className="btn ghost" href="/login">Log in</Link>
                </>
              )}
            </div>
          </section>
        </div>
        <section style={{ marginTop: 28 }}>
          <h2 className="serif" style={{ fontSize: 32 }}>A safe sample</h2>
          <div className="group-grid">
            {sample.map((group) => (
              <GroupCard key={group.id} id={group.id} name={group.name} meta={`${group.city} · ${group.distanceLabel} · ${members(group.memberCount)}`} summary={group.ruleSummary} status={group.promotionStatus} statusLabel={group.statusLabel} href={actor ? `/groups/${group.id}` : undefined} />
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
