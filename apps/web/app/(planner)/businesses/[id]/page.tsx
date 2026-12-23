import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { currentActor } from "@/lib/current";
import { ApiError } from "@/lib/errors";
import { getBusiness } from "@/lib/services";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return { title: id ? "Business" : "Business" };
}

export default async function BusinessPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await currentActor();
  if (!actor) redirect("/login");
  let business;
  try {
    business = await getBusiness(actor, id);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }
  const place = [business.town, business.zip].filter(Boolean).join(" · ");
  return (
    <div className="directory">
      <p><Link href="/businesses">Businesses</Link></p>
      <section className="directory-hero">
        <span className="directory-mark large" aria-hidden="true">{initials(business.name)}</span>
        <div>
          <p className="eyebrow">{business.category || "Business"}</p>
          <h1>{business.name}{business.you ? " · You" : ""}</h1>
          <p>{[business.ownerName, place].filter(Boolean).join(" · ") || "Location not stated"}</p>
          {business.you ? <p className="directory-hero-actions"><Link className="btn" href={`/businesses/${business.id}/edit`}>Edit listing</Link></p> : null}
        </div>
      </section>
      {business.fixture ? <p className="meta"><strong>Fixture listing · demonstration data</strong></p> : null}
      <section className="directory-facts">
        <article>
          <h2>Services</h2>
          <p>{business.offerings || (business.you ? "Add the services people should find you for." : "Services not stated yet.")}</p>
        </article>
        <article>
          <h2>Where they work</h2>
          <p>{business.serviceArea || business.town || (business.you ? "Add the towns you serve." : "Not stated")}</p>
        </article>
        <article>
          <h2>Who they serve</h2>
          <p>{business.audience || (business.you ? "Add who this business is for." : "Not stated")}</p>
        </article>
        <article>
          <h2>Hours</h2>
          <p>{business.hours || (business.you ? "Add your hours." : "Not stated")}</p>
        </article>
      </section>
    </div>
  );
}

function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("") || "B";
}
