import Link from "next/link";
import { redirect } from "next/navigation";
import { AddGroupForm, FavoriteButton } from "@/components/actions";
import { GroupCard } from "@/components/group-card";
import { GroupsSearch } from "@/components/groups-search";
import { members } from "@/components/ui";
import { currentActor } from "@/lib/current";
import { listGroups } from "@/lib/services";

export const metadata = { title: "Groups" };

export default async function GroupsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const query = await searchParams;
  const actor = await currentActor();
  if (!actor) redirect("/login");
  const result = listGroups(actor, { q: query.q });
  return (
    <div>
      <p className="eyebrow">Facebook groups</p>
      <h1 className="display" style={{ fontSize: "clamp(36px, 5vw, 52px)" }}>Groups</h1>
      {!result.entitled ? <p className="notice info">The directory below is the fixture preview. The downloadable files still unlock at checkout. <Link href="/library">Library</Link></p> : null}
      <div className="groups-toolbar">
        <GroupsSearch query={query.q} />
        <AddGroupForm />
      </div>
      <p className="meta">{result.total} {result.total === 1 ? "group" : "groups"}{query.q ? ` matching “${query.q}”` : ""}</p>
      {result.items.length === 0 && result.added.length === 0 ? <div className="empty"><h2>No groups match</h2><p>Try another name or town.</p></div> : (
        <div className="group-grid">
          {result.added.map((group) => (
            <GroupCard key={group.id} id={group.id} name={group.name} meta={`${group.locationLabel} · Waiting for approval`} summary={group.ruleSummary} status="unknown" statusLabel="Not verified" href={`/groups/${group.id}`} external={group.url}>
              <FavoriteButton groupId={group.id} favorite={group.favorite} />
              {group.canEdit ? <Link href={`/groups/${group.id}#update-group`}>Update group</Link> : null}
              {group.favorite ? <Link href={`/groups/${group.id}`}>{group.schedule ? `${group.schedule.daysLabel} · ${group.schedule.timeLabel}` : "Set posting times"}</Link> : null}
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
            >
              {group.fixture ? <p className="meta"><strong>Fixture listing · demonstration data</strong></p> : null}
              {group.schedule ? <p className="meta">You can post {group.schedule.daysLabel} · {group.schedule.timeLabel}</p> : null}
              <FavoriteButton groupId={group.id} favorite={group.favorite} />
              {group.canEdit ? <Link href={`/groups/${group.id}#update-group`}>Update group</Link> : null}
              {group.favorite && !group.schedule ? <Link href={`/groups/${group.id}`}>Set posting times</Link> : null}
            </GroupCard>
          ))}
        </div>
      )}
    </div>
  );
}
