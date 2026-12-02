import Link from "next/link";
import { redirect } from "next/navigation";
import { AddGroupForm } from "@/components/actions";
import { GroupCard } from "@/components/group-card";
import { members } from "@/components/ui";
import { currentActor } from "@/lib/current";
import { listGroups } from "@/lib/services";
import { PREVIEW_VERSION } from "@/lib/preview-version";

export const metadata = { title: "Groups" };

export default async function GroupsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const query = await searchParams;
  const actor = await currentActor();
  if (!actor) redirect("/login");
  const result = listGroups(actor, query);
  const chip = query.chip || "all";
  return (
    <div>
      <p className="eyebrow">Facebook groups</p>
      <div className="split-line">
        <h1 className="display" style={{ fontSize: "clamp(36px, 5vw, 52px)" }}>Find a local Facebook group.</h1>
        <AddGroupForm />
      </div>
      <p className="lede">Browse local groups and their posting rules. A group you add stays marked not verified until its rules are checked. Preview v{PREVIEW_VERSION}.</p>
      {!result.entitled ? <p className="notice info">The directory below is the fixture preview. The downloadable files still unlock at checkout. <Link href="/library">Library</Link></p> : null}
      <div className="chips" style={{ marginTop: 16 }}>
        {[
          ["all", "All groups"],
          ["business_ads", "Business ads"],
          ["local", "Local only"],
          ["favorites", "Favorites"],
        ].map(([value, label]) => (
          <Link key={value} href={hrefWith(query, { chip: value === "all" ? undefined : value })} aria-current={chip === value ? "page" : undefined}>{label}</Link>
        ))}
      </div>
      <form className="filters directory-filters" action="/groups">
        <label className="field"><span>Search</span><input name="q" defaultValue={query.q} placeholder="Name, city or keyword" /></label>
        <label className="field"><span>Location</span>
          <select name="city" defaultValue={query.city || ""}>
            <option value="">Any location</option>
            {result.filterOptions.cities.map((city) => <option key={city} value={city}>{city}</option>)}
          </select>
        </label>
        <label className="field"><span>Business category</span>
          <select name="category" defaultValue={query.category || ""}>
            <option value="">Any business category</option>
            {result.filterOptions.categories.map((category) => <option key={category} value={category}>{category}</option>)}
          </select>
        </label>
        <label className="field"><span>Community / audience type</span>
          <select name="audience" defaultValue={query.audience || ""}>
            <option value="">Any community type</option>
            {result.filterOptions.audiences.map((audience) => <option key={audience} value={audience}>{audienceLabel(audience)}</option>)}
          </select>
        </label>
        <label className="field"><span>Status</span>
          <select name="status" defaultValue={query.status || ""}>
            <option value="">Any status</option>
            <option value="confirmed_allowed">Confirmed allowed</option>
            <option value="restricted">Restricted</option>
            <option value="not_allowed">Not allowed</option>
            <option value="unknown">Unknown</option>
          </select>
        </label>
        <label className="field"><span>Posting day</span>
          <select name="day" defaultValue={query.day || ""}>
            <option value="">Any day</option>
            {["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].map((day, index) => <option key={day} value={index}>{day}</option>)}
          </select>
        </label>
        <label className="field"><span>Privacy</span>
          <select name="privacy" defaultValue={query.privacy || ""}>
            <option value="">Any privacy</option>
            <option value="public">Public</option>
            <option value="private">Private</option>
            <option value="unknown">Unknown</option>
          </select>
        </label>
        <label className="field"><span>Members</span>
          <select name="membership" defaultValue={query.membership || ""}>
            <option value="">Any size</option>
            <option value="under-5000">Under 5,000</option>
            <option value="5000-15000">5,000–15,000</option>
            <option value="15000-plus">15,000+</option>
          </select>
        </label>
        {query.chip ? <input type="hidden" name="chip" value={query.chip} /> : null}
        <div className="btn-row">
          <button className="btn primary">Apply filters</button>
          <Link className="btn ghost" href="/groups">Clear filters</Link>
        </div>
      </form>
      <p className="meta">Business category describes who may promote. Community type describes the group’s audience; check its rules for eligibility.</p>
      <p className="meta">{result.total} {result.total === 1 ? "group" : "groups"}</p>
      {result.items.length === 0 && result.added.length === 0 ? <div className="empty"><h2>No groups match</h2><p>Clear a filter or search a town in the edition.</p></div> : (
        <div className="group-grid">
          {result.added.map((group) => (
            <GroupCard key={group.id} id={group.id} name={group.name} meta={`${group.city} · Waiting for approval`} summary={group.ruleSummary} status="unknown" statusLabel="Not verified" href={`/groups/${group.id}`} external={group.url} />
          ))}
          {result.items.map((group) => (
            <GroupCard
              key={group.id}
              id={group.id}
              name={group.name}
              meta={`${group.city} · ${group.distanceLabel} · ${members(group.memberCount)}${group.favorite ? " · Favorited" : ""}`}
              summary={group.ruleSummary}
              status={group.promotionStatus}
              statusLabel={group.statusLabel}
              href={`/groups/${group.id}`}
              external={group.url}
            >
              {group.fixture ? <p className="meta"><strong>Fixture listing · demonstration data</strong></p> : null}
              <p className="meta"><strong>Business categories:</strong> {group.categories.join(", ") || "Unknown"}</p>
              <p className="meta"><strong>Community:</strong> {audienceLabel(group.audience)}</p>
              <p className="meta">{group.windows.map((window) => `${window.weekdays.map((day) => ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][day]).join(", ")}: ${window.timeLabel}`).join(" · ") || "No verified window"}</p>
            </GroupCard>
          ))}
        </div>
      )}
    </div>
  );
}

function audienceLabel(value: string) {
  return value.replaceAll("_", " ").replace(/^\w/, (letter) => letter.toUpperCase()) || "Unknown";
}

function hrefWith(query: Record<string, string | undefined>, patch: Record<string, string | undefined>) {
  const params = new URLSearchParams();
  const next = { ...query, ...patch };
  for (const [key, value] of Object.entries(next)) if (value) params.set(key, value);
  const text = params.toString();
  return text ? `/groups?${text}` : "/groups";
}
