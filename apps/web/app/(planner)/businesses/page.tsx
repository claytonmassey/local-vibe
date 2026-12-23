import { redirect } from "next/navigation";
import { currentActor } from "@/lib/current";
import { listBusinesses } from "@/lib/services";

export const metadata = { title: "Businesses" };

export default async function BusinessesPage() {
  const actor = await currentActor();
  if (!actor) redirect("/login");
  const { items } = await listBusinesses(actor);
  return (
    <div className="stack" style={{ gap: 18, maxWidth: 820 }}>
      <header>
        <p className="eyebrow">Community</p>
        <h1 className="display" style={{ fontSize: "clamp(40px, 6vw, 64px)" }}>Businesses</h1>
        <p className="lede">See who else is on Posternia, where they work, and what type of business they run.</p>
      </header>
      {items.length === 0 ? <p className="meta">No business profiles yet.</p> : (
        <div className="follow-list">
          {items.map((item) => (
            <article key={item.id} className="follow-row">
              <div>
                <strong>{item.name}{item.you ? " · You" : ""}</strong>
                <p className="meta">{[item.category, item.town].filter(Boolean).join(" · ") || "Business type not stated"}</p>
                {item.fixture ? <p className="meta"><strong>Fixture listing · demonstration data</strong></p> : null}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
