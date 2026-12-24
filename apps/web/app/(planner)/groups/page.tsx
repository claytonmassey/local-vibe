import Link from "next/link";
import { redirect } from "next/navigation";
import { FavoriteButton } from "@/components/actions";
import { GroupCard } from "@/components/group-card";
import { IconGear } from "@/components/icons";
import { GroupActiveFilters, GroupDaySwitch, GroupsToolbar } from "@/components/groups-search";
import { members } from "@/components/ui";
import { currentActor } from "@/lib/current";
import { listGroups } from "@/lib/services";

export const metadata = { title: "Groups" };

export default async function GroupsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const query = await searchParams;
  const actor = await currentActor();
  if (!actor) redirect("/login");
  const result = listGroups(actor, query);
  const dayName = query.day != null && query.day !== "" ? ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][Number(query.day)] : "";
  const filtered = Boolean(query.q || query.city || query.category || query.audience || query.status || query.membership || query.day || query.chip);
  return (
    <div className="groups-page">
      <div className="groups-head">
        <div>
          <p className="eyebrow">Facebook groups</p>
          <h1 className="display" style={{ fontSize: "clamp(36px, 5vw, 52px)" }}>Groups</h1>
        </div>
        <GroupsToolbar filters={query} filterOptions={result.filterOptions} />
      </div>
      <GroupDaySwitch filters={query} />
      <GroupActiveFilters filters={query} />
      {!result.entitled ? <p className="notice info">The directory below is the fixture preview. The downloadable files still unlock at checkout. <Link href="/library">Library</Link></p> : null}
      <div className="groups-count">
        <p className="meta">{result.total} {result.total === 1 ? "group" : "groups"}{dayName ? ` posting ${dayName}` : filtered ? " matching this search" : ""}</p>
        {filtered ? <Link className="btn quiet" href="/groups">Clear</Link> : null}
      </div>
      {result.items.length === 0 && result.added.length === 0 ? <div className="empty"><h2>No groups match</h2><p>Try another name, town, or filter.</p></div> : (
        <div className="group-grid">
          {result.added.map((group) => (
            <GroupCard key={group.id} id={group.id} name={group.name} meta={`${group.locationLabel} · Waiting for approval`} summary={group.ruleSummary} status="unknown" statusLabel="Waiting for review" href={`/groups/${group.id}`} external={group.url} fixture={group.fixture} note={group.favorite ? (group.schedule ? `You can post ${group.schedule.daysLabel} · ${group.schedule.timeLabel}` : "Set posting times after you join") : null}>
              <FavoriteButton groupId={group.id} favorite={group.favorite} primary />
              <Link className="btn ghost" href={`/groups/${group.id}/settings`}><IconGear size={16} />Settings</Link>
            </GroupCard>
          ))}
          {result.items.map((group) => (
            <GroupCard
              key={group.id}
              id={group.id}
              name={group.name}
              meta={`${group.locationLabel} · ${group.distanceLabel} · ${members(group.memberCount)}${group.favorite ? " · Joined" : ""}`}
              summary={group.ruleSummary}
              status={group.promotionStatus}
              statusLabel={group.statusLabel}
              href={`/groups/${group.id}`}
              external={group.url}
              fixture={group.fixture}
              note={group.schedule ? `You can post ${group.schedule.daysLabel} · ${group.schedule.timeLabel}` : null}
            >
              <FavoriteButton groupId={group.id} favorite={group.favorite} primary />
              <Link className="btn ghost" href={`/groups/${group.id}/settings`}><IconGear size={16} />Settings</Link>
            </GroupCard>
          ))}
        </div>
      )}
    </div>
  );
}
