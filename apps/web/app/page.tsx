import Link from "next/link";
import { redirect } from "next/navigation";
import { civilToday, themeForDate } from "@marketmap/domain";
import { AccountNav } from "@/components/account-nav";
import { Logo } from "@/components/logo";
import { currentActor } from "@/lib/current";
import { catalog } from "@/lib/services";

export const dynamic = "force-dynamic";

export default async function LandingPage() {
  const actor = await currentActor();
  if (actor) redirect("/home");
  const { edition, selling } = catalog();
  const today = civilToday("America/Chicago");
  const theme = themeForDate(today);
  return (
    <div className="site">
      <header className="site-header">
        <div className="site-wrap">
          <Logo />
          <AccountNav includeEdition />
        </div>
      </header>
      <main className="site-wrap">
        <section className="hero">
          <div className="hero-copy">
            <p className="kicker"><i /> Founding edition · ZIP {edition.anchorZip}</p>
            <h1 className="display">Plan the week. Respect the group.</h1>
            <p className="lede">Posternia is the planner for owners who promote in local Facebook groups the careful way: a researched window, a draft you can edit, and a handoff you finish yourself.</p>
            <div className="btn-row" style={{ marginTop: 26 }}>
              <Link className="btn primary" href="/sign-in">Create account</Link>
              <Link className="btn ghost" href="/edition">Find your town</Link>
            </div>
            <p className="proof">
              <span>{edition.priceLabel} founding edition</span>
              <span>You post it yourself</span>
              <span>{selling === "demo" ? "Checkout skips Stripe for now" : "Live selling is locked"}</span>
            </p>
          </div>
          <article className="preview-frame" aria-label="Preview of today’s plan">
            <div className="preview-bar" aria-hidden="true"><i /><i /><i /></div>
            <p className="eyebrow">Today’s rhythm</p>
            <h2>{theme.name}</h2>
            <p>{theme.prompt}</p>
            <div className="stack">
              <div className="split-line"><strong>9–11 AM</strong><span className="pill allowed">Confirmed allowed</span></div>
              <div>
                <strong>Magnolia Community Businesses</strong>
                <p className="meta">Magnolia · 4.2 mi · One promo in the morning window.</p>
              </div>
              <div className="split-line"><span className="pill neutral">Personal reminder</span><span className="meta">Not a verified slot</span></div>
            </div>
          </article>
        </section>
        <section className="steps">
          {[
            ["01", "Find the edition", "Search by ZIP or town. Core, edge and outside stay labeled."],
            ["02", "Keep the rules visible", "Only current, dated evidence becomes a verified slot."],
            ["03", "Draft, then post yourself", "Copy the words, open Facebook, and mark it done after you post."],
            ["04", "Same plan, either device", "The web app and the phone share one account and one week."],
          ].map(([n, title, copy]) => (
            <article key={n}>
              <span className="num">{n}</span>
              <strong>{title}</strong>
              <p className="muted">{copy}</p>
            </article>
          ))}
        </section>
        <section className="offer">
          <div>
            <p className="eyebrow">Included files</p>
            <h2>Directory, spreadsheet, weekly calendar.</h2>
            <div className="towns" style={{ marginTop: 18 }}>
              {edition.coverage.map((town) => <span key={town}>{town}</span>)}
            </div>
          </div>
          <div className="offer-side">
            <b>{edition.priceLabel}</b>
            <p className="meta">Fixture preview around Magnolia, Texas. Stripe is not connected yet.</p>
            <Link className="btn primary" href="/edition">See coverage</Link>
          </div>
        </section>
        <footer className="site-footer">
          <span className="muted">Support · {edition.supportEmail}</span>
          <span className="muted"><Link href="/privacy">Privacy</Link> · <Link href="/terms">Terms</Link></span>
        </footer>
      </main>
    </div>
  );
}
