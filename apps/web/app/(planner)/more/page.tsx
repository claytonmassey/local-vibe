import Link from "next/link";
import { redirect } from "next/navigation";
import { SignOutButton } from "@/components/actions";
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
      <section className="business-home">
        {me.business ? (
          <>
            <span className="directory-mark large" aria-hidden="true">{me.business.logoUrl ? <img src={me.business.logoUrl} alt="" /> : me.business.name.slice(0, 1).toUpperCase()}</span>
            <div>
              <p className="eyebrow">Your business</p>
              <h2>{me.business.name}</h2>
              <p>{[me.business.ownerName || me.user.name, me.business.categories?.length ? me.business.categories.join(" · ") : me.business.category].filter(Boolean).join(" · ")}</p>
              <p>{[me.business.town, me.business.zip].filter(Boolean).join(" · ")}</p>
              {me.business.serviceTypes.length ? <p className="meta">{me.business.serviceTypes.join(" · ")}</p> : null}
            </div>
            <div className="btn-row">
              <Link className="btn primary" href={`/businesses/${me.business.id}`}>View listing</Link>
              <Link className="btn" href={`/businesses/${me.business.id}/edit`}>Edit listing</Link>
              <Link className="btn ghost" href="/businesses">Open directory</Link>
            </div>
          </>
        ) : (
          <>
            <div>
              <h2>Business profile</h2>
              <p>Add your location and business type so Posternia can recommend groups.</p>
            </div>
            <Link className="btn primary" href="/onboarding">Add your business</Link>
          </>
        )}
      </section>
      {["publisher", "admin", "super_admin"].includes(me.user.role) ? (
        <section className="card flat">
          <h2>Chrome plugin</h2>
          <p>Download and install group capture from the website.</p>
          <p><Link href="/publisher/plugin">Install the Chrome plugin</Link></p>
        </section>
      ) : null}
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
        <h2>Support</h2>
        <p>Corrections from a group page land in the publisher queue. Email {edition.supportEmail}.</p>
        <p><Link href="/privacy">Privacy</Link> · <Link href="/terms">Terms</Link></p>
      </section>
      <SignOutButton />
    </div>
  );
}
