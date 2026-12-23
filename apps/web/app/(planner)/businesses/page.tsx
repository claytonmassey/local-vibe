import Link from "next/link";
import { redirect } from "next/navigation";
import { BusinessesToolbar } from "@/components/businesses-search";
import { currentActor } from "@/lib/current";
import { listBusinesses } from "@/lib/services";

export const metadata = { title: "Businesses" };

export default async function BusinessesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const query = await searchParams;
  const actor = await currentActor();
  if (!actor) redirect("/login");
  const result = await listBusinesses(actor, query);
  const filtered = Boolean(query.q || query.town || query.category);
  return (
    <div className="directory">
      <div className="groups-head">
        <div>
          <p className="eyebrow">Directory</p>
          <h1 className="display" style={{ fontSize: "clamp(36px, 5vw, 52px)" }}>Businesses</h1>
          <p className="lede">Find people on Posternia by name, service, town, or business type.</p>
        </div>
        <BusinessesToolbar filters={query} filterOptions={result.filterOptions} />
      </div>
      <p className="meta">{result.total} {result.total === 1 ? "business" : "businesses"}{filtered ? " matching this search" : ""}</p>
      {result.items.length === 0 ? (
        <div className="empty"><h2>No businesses match</h2><p>Try another service, town, or name.</p></div>
      ) : (
        <div className="directory-grid">
          {result.items.map((item) => (
            <Link key={item.id} href={`/businesses/${item.id}`} className="directory-card">
              <span className="directory-mark" aria-hidden="true">{initials(item.name)}</span>
              <span>
                <strong>{item.name}{item.you ? " · You" : ""}</strong>
                <em>{[item.ownerName, item.category, item.town].filter(Boolean).join(" · ") || "Business type not stated"}</em>
                <span className="directory-offer">{item.offerings || "Services not stated yet."}</span>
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
