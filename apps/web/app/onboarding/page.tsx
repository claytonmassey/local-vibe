import { redirect } from "next/navigation";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { OnboardingForm, SignOutButton } from "@/components/actions";
import { currentActor } from "@/lib/current";

export const metadata = { title: "Your business" };
export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  const actor = await currentActor();
  if (!actor) redirect("/login");
  return (
    <div className="site">
      <header className="site-header">
        <div className="site-wrap">
          <Link href="/" aria-label="Posternia home"><Logo /></Link>
          <nav className="btn-row site-nav">
            <Link href="/groups">Facebook groups</Link>
            <Link href="/calendar">Year at a glance</Link>
            <Link href="/events">Events</Link>
            <SignOutButton />
          </nav>
        </div>
      </header>
      <main className="site-wrap" style={{ maxWidth: 760, paddingTop: 28, paddingBottom: 64 }}>
        <p className="eyebrow">Business profile</p>
        <h1 className="display" style={{ fontSize: "clamp(42px, 6vw, 64px)" }}>Tell the planner what is true.</h1>
        <p className="lede">Drafts will only use these details. They will not invent an offer, a testimonial or a result.</p>
        <OnboardingForm
          initial={actor.business ? {
            businessName: actor.business.name,
            category: actor.business.category,
            town: actor.business.town,
            zip: actor.business.zip,
            timeZone: actor.business.timeZone,
            offerings: actor.business.offerings,
            audience: actor.business.audience,
            serviceArea: actor.business.serviceArea,
            hours: actor.business.hours,
            contact: actor.business.contact,
            boundaries: actor.business.boundaries,
            tone: actor.business.tone,
            remindersOptIn: actor.business.remindersOptIn,
          } : undefined}
        />
      </main>
    </div>
  );
}
