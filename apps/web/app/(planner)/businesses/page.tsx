import Link from "next/link";
import { redirect } from "next/navigation";
import { BusinessesToolbar } from "@/components/businesses-search";
import { currentActor } from "@/lib/current";
import { getMe, listBusinesses } from "@/lib/services";

export const metadata = { title: "Businesses" };

export default async function BusinessesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const query = await searchParams;
  const actor = await currentActor();
  if (!actor) redirect("/login");
  const me = getMe(actor);
  const result = await listBusinesses(actor, query);
  const filtered = Boolean(query.q || query.town || query.category);
  const mine = result.items.find((item) => item.you) ?? (me.business ? {
    id: me.business.id,
    name: me.business.name,
    ownerName: me.business.ownerName,
    categories: me.business.categories,
    category: me.business.category,
    town: me.business.town,
    logoUrl: me.business.logoUrl,
    serviceTypes: me.business.serviceTypes,
    you: true,
  } : null);
  return (
    <div className="directory businesses-page">
      <section className="businesses-hero">
        <div>
          <p className="eyebrow">Directory</p>
          <div className="groups-title-row">
            <h1>Businesses</h1>
            <span className="groups-count-badge">{result.total}</span>
          </div>
          <p className="lede">Find local businesses by name, category, service, or town.</p>
        </div>
        {mine ? (
          <article className="business-mine">
            <span className="directory-mark large" aria-hidden="true">{mine.logoUrl ? <img src={mine.logoUrl} alt="" /> : initials(mine.name)}</span>
            <div>
              <p className="eyebrow">Your listing</p>
              <h2>{mine.name}</h2>
              <p>{[mine.ownerName, mine.categories?.length ? mine.categories.join(" · ") : mine.category, mine.town].filter(Boolean).join(" · ")}</p>
              <div className="btn-row">
                <Link className="btn primary" href={`/businesses/${mine.id}`}>View listing</Link>
                <Link className="btn" href={`/businesses/${mine.id}/edit`}>Edit listing</Link>
              </div>
            </div>
          </article>
        ) : null}
      </section>
      <BusinessesToolbar filters={query} filterOptions={result.filterOptions} />
      <p className="meta">{result.total} {result.total === 1 ? "business" : "businesses"}{filtered ? " matching this search" : ""}</p>
      {result.items.length === 0 ? (
        <div className="empty"><h2>No businesses match</h2><p>Try another service, town, or name.</p></div>
      ) : (
        <div className="directory-grid">
          {result.items.map((item) => (
            <Link key={item.id} href={`/businesses/${item.id}`} className={item.you ? "directory-card mine" : "directory-card"}>
              <span className="directory-mark" aria-hidden="true">{item.logoUrl ? <img src={item.logoUrl} alt="" /> : initials(item.name)}</span>
              <span>
                <strong>{item.name}{item.you ? " · You" : ""}</strong>
                <em>{[item.ownerName, item.town].filter(Boolean).join(" · ") || "Location not stated"}</em>
                {(item.categories?.length ? item.categories : item.category ? [item.category] : []).length ? (
                  <span className="business-pills">{(item.categories?.length ? item.categories : [item.category]).map((category) => <span key={category} className="pill neutral">{category}</span>)}</span>
                ) : null}
                <span className="directory-offer">{item.serviceTypes.join(" · ") || item.services.replace(/\n+/g, " · ") || item.offerings || "Services not stated yet."}</span>
                {item.fixture ? <span className="meta"><strong>Fixture listing · demonstration data</strong></span> : null}
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("") || "B";
}
