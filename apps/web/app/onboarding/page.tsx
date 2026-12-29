import { redirect } from "next/navigation";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { OnboardingForm, SignOutButton } from "@/components/actions";
import { OnboardingFlow } from "@/components/onboarding-flow";
import { currentActor } from "@/lib/current";
import { catalog } from "@/lib/services";

export const metadata = { title: "Your business" };
export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  const actor = await currentActor();
  if (!actor) redirect("/login");
  const { edition } = catalog();
  return (
    <div className="site">
      <header className="site-header">
        <div className="site-wrap">
          <Link href="/" aria-label="Posternia home"><Logo /></Link>
          <nav className="btn-row site-nav">
            {actor.business ? <Link href="/home">Home</Link> : null}
            <SignOutButton />
          </nav>
        </div>
      </header>
      <main className="site-wrap" style={{ maxWidth: 760, paddingTop: 28, paddingBottom: 64 }}>
        {actor.business ? (
          <>
            <p className="eyebrow">Business profile</p>
            <h1 className="display" style={{ fontSize: "clamp(42px, 6vw, 64px)" }}>Tell the planner what is true.</h1>
            <p className="lede">{(actor.business.categories?.length ? actor.business.categories.join(" · ") : actor.business.category)} · {actor.business.town} {actor.business.zip}. Drafts will only use these details.</p>
            <OnboardingForm
              initial={{
                id: actor.business.id,
                ownerName: actor.business.ownerName || actor.user.name,
                businessName: actor.business.name,
                category: actor.business.category,
                town: actor.business.town,
                cities: actor.business.cities,
                zip: actor.business.zip,
                timeZone: actor.business.timeZone,
                about: actor.business.about,
                services: actor.business.services,
                offerings: actor.business.offerings,
                audience: actor.business.audience,
                serviceArea: actor.business.serviceArea,
                hours: actor.business.hours,
                website: actor.business.website,
                phone: actor.business.phone,
                email: actor.business.email,
                logoUrl: actor.business.logoFile ? `/business-logos/${actor.business.id}` : null,
                contact: actor.business.contact,
                boundaries: actor.business.boundaries,
                tone: actor.business.tone,
                remindersOptIn: actor.business.remindersOptIn,
              }}
            />
          </>
        ) : (
          <OnboardingFlow towns={edition.coverage} />
        )}
      </main>
    </div>
  );
}
