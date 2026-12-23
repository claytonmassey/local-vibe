import Link from "next/link";
import { redirect } from "next/navigation";
import { OnboardingForm, SignOutButton } from "@/components/actions";
import { currentActor } from "@/lib/current";
import { catalog, getMe } from "@/lib/services";

export const metadata = { title: "More" };

export default async function MorePage() {
  const actor = await currentActor();
  if (!actor) redirect("/login");
  const me = getMe(actor);
  const { edition } = catalog();
  return (
    <div className="stack" style={{ gap: 18, maxWidth: 820 }}>
      <header>
        <p className="eyebrow">More</p>
        <h1 className="display" style={{ fontSize: "clamp(40px, 6vw, 64px)" }}>{me.user.name}</h1>
        <p className="muted">{me.user.email} · {me.user.role === "super_admin" ? "Super admin" : me.user.role === "admin" ? "Admin" : me.user.role}</p>
      </header>
      <section className="card flat">
        <h2>Settings</h2>
        <p>Choose the hour and minutes for a notification when you can post in a group.</p>
        <p><Link href="/notifications">Open reminder settings</Link></p>
      </section>
      <section className="card flat">
        <h2>Edition</h2>
        <p>{me.entitled ? `${edition.name} is on this account.` : "No paid edition yet."}</p>
        <Link href="/library">Open the library</Link>
      </section>
      <section className="card flat">
        <h2>Business profile</h2>
        {me.business ? (
          <>
            <p><strong>{me.business.name}</strong></p>
            <p>{me.business.category}</p>
            <p>{[me.business.town, me.business.zip].filter(Boolean).join(" · ")}</p>
          </>
        ) : <p>Add your location and business type so Posternia can recommend groups.</p>}
      </section>
      <section>
        <h2 className="serif">{me.business ? "Edit business profile" : "Business profile"}</h2>
        {me.business ? <OnboardingForm initial={{ ...me.business, businessName: me.business.name }} /> : <Link href="/onboarding">Add your business</Link>}
      </section>
      <section className="card flat">
        <h2>Community</h2>
        <p>See other businesses on Posternia, including where they work and what type of business they are.</p>
        <p><Link href="/businesses">Open businesses</Link></p>
      </section>
      <section className="card flat">
        <h2>Support</h2>
        <p>Corrections from a group page land in the publisher queue. Email {edition.supportEmail}.</p>
        <p><Link href="/privacy">Privacy</Link> · <Link href="/terms">Terms</Link></p>
      </section>
      <SignOutButton />
    </div>
  );
}
