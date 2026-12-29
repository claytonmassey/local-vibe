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
  const place = [(business.cities?.length ? business.cities.join(", ") : business.town), business.zip].filter(Boolean).join(" · ");
  const categories = business.categories?.length ? business.categories : business.category ? [business.category] : [];
  const services = business.serviceTypes.length ? business.serviceTypes : serviceLines(business.services);
  return (
    <div className="directory business-listing">
      <p><Link href="/businesses">Businesses</Link></p>
      <section className="directory-hero business-hero">
        <span className="directory-mark large" aria-hidden="true">{business.logoUrl ? <img src={business.logoUrl} alt="" /> : initials(business.name)}</span>
        <div>
          {categories.length ? <p className="business-pills">{categories.map((item) => <span key={item} className="pill">{item}</span>)}</p> : <p className="eyebrow">Business</p>}
          <h1>{business.name}{business.you ? " · You" : ""}</h1>
          <p>{[business.ownerName, place].filter(Boolean).join(" · ") || "Location not stated"}</p>
          {business.about ? <p>{business.about}</p> : null}
          <div className="directory-hero-actions btn-row">
            {business.website ? <a className="btn" href={business.website} target="_blank" rel="noreferrer">Website</a> : null}
            {business.phone ? <a className="btn" href={`tel:${business.phone}`}>{business.phone}</a> : null}
            {business.email ? <a className="btn" href={`mailto:${business.email}`}>Email</a> : null}
            {business.you ? <Link className="btn" href={`/businesses/${business.id}/edit`}>Edit listing</Link> : null}
          </div>
        </div>
      </section>
      {business.fixture ? <p className="meta"><strong>Fixture listing · demonstration data</strong></p> : null}
      <section className="directory-facts">
        <article>
          <h2>Categories</h2>
          {categories.length ? (
            <ul className="service-type-list">{categories.map((item) => <li key={item}><span className="pill neutral">{item}</span></li>)}</ul>
          ) : (
            <p>{business.you ? "Add the categories people should find you for." : "Categories not stated yet."}</p>
          )}
        </article>
        <article>
          <h2>Services</h2>
          {services.length ? (
            <ul className="service-type-list">{services.map((item) => <li key={item}><span className="pill neutral">{item}</span></li>)}</ul>
          ) : (
            <p>{business.offerings || (business.you ? "Add the services people should find you for." : "Services not stated yet.")}</p>
          )}
        </article>
        {business.offerings && services.length ? (
          <article>
            <h2>What they offer</h2>
            <p>{business.offerings}</p>
          </article>
        ) : null}
        <article>
          <h2>Where they work</h2>
          <p>{(business.cities?.length ? business.cities.join(", ") : "") || business.serviceArea || business.town || (business.you ? "Add the towns you serve." : "Not stated")}</p>
        </article>
        <article>
          <h2>Who they serve</h2>
          <p>{business.audience || (business.you ? "Add who this business is for." : "Not stated")}</p>
        </article>
        <article>
          <h2>Hours</h2>
          <p>{business.hours || (business.you ? "Add your hours." : "Not stated")}</p>
        </article>
        <article>
          <h2>Website</h2>
          {business.website ? <p><a href={business.website} target="_blank" rel="noreferrer">{business.website.replace(/^https?:\/\//, "")}</a></p> : <p>{business.you ? "Add your website." : "Not stated"}</p>}
        </article>
        <article>
          <h2>Contact</h2>
          <p>{[business.phone, business.email].filter(Boolean).join(" · ") || (business.you ? "Add a phone or public email." : "Not stated")}</p>
        </article>
      </section>
    </div>
  );
}

function serviceLines(value: string): string[] {
  return value.split(/\n|,/).map((item) => item.trim()).filter(Boolean);
}

function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("") || "B";
}
