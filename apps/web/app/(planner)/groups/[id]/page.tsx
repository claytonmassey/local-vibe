import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { addDays, assessEligibility, civilToday, civilWeekday, formatCivilDate } from "@marketmap/domain";
import { AddSlot, FavoriteButton } from "@/components/actions";
import { CoverParallax } from "@/components/cover-parallax";
import { GroupFact, GroupMembers, GroupRule, RulesArt } from "@/components/group-detail";
import { GroupHelp } from "@/components/group-help";
import { Pill, members } from "@/components/ui";
import { currentActor } from "@/lib/current";
import { getGroup } from "@/lib/services";
import { ApiError } from "@/lib/errors";
import { readStore } from "@/lib/store";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const group = readStore().groups.find((item) => item.id === id);
  return { title: group?.name ?? "Group" };
}

export default async function GroupPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await currentActor();
  if (!actor) redirect("/login");
  let group;
  try {
    group = getGroup(actor, id);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }
  const source = readStore().groups.find((item) => item.id === id)!;
  const place = [group.locationLabel, group.county, group.region].filter(Boolean).join(" · ");
  return (
    <div className="group-takeover">
      <section className="group-takeover-cover">
        <img src={group.image} alt="" />
        <CoverParallax />
        <div className="group-takeover-bar">
          <Link className="group-takeover-back" href="/groups">Groups</Link>
          <GroupHelp groupId={group.id} history={group.history.map((item) => ({ at: formatCivilDate(item.at, false), text: item.text }))} />
        </div>
      </section>
      <div className="group-takeover-body">
      <section className="group-takeover-identity">
          <p className="eyebrow">{place || "Local group"}</p>
          <p className="group-status"><Pill status={group.promotionStatus}>{group.statusLabel}</Pill></p>
          <h1 className="display">{group.name}</h1>
          <p className="lede">{group.ruleSummary}</p>
          {group.fixture ? <p className="meta">Fixture listing · demonstration data</p> : null}
          {source.submittedBy && source.listingStatus !== "published" ? (
            <p className="notice">{source.submittedBy === actor.user.id ? "Submitted by you · waiting for approval" : "Member submission · waiting for approval"}</p>
          ) : source.submittedBy ? <p className="meta">Approved · rules not verified</p> : null}
          {group.correction ? <p className="notice">{group.correction}</p> : null}
          <div className="btn-row">
            <FavoriteButton groupId={group.id} favorite={group.favorite} primary />
            {group.url ? <a className="btn ghost" href={group.url} target="_blank" rel="noreferrer">Facebook</a> : <span className="meta">The direct link is part of the paid edition.</span>}
            <Link className="btn ghost" href={`/groups/${group.id}/settings`}>Settings</Link>
          </div>
      </section>

      <div className="group-facts">
        <GroupFact icon="members" label="Facebook members" value={members(group.memberCount)} />
        <GroupFact icon="place" label="Place" value={`${group.locationLabel} · ${group.distanceLabel}`} />
        <GroupFact icon="privacy" label="Access" value={`${label(group.privacy)} · ${label(group.joinAccess)}`} />
        <GroupFact icon="post" label="Posting" value={group.postingDays || group.schedule?.daysLabel || "Days not stated"} />
      </div>

      <div className="group-takeover-split">
      <section className="group-panel">
        <div className="group-panel-head">
          <RulesArt />
          <div>
            <h2>Rules</h2>
            <p className="meta">What this group allows, and when it was last checked.</p>
          </div>
        </div>
        <p className="group-rule-summary">{group.ruleSummary}</p>
        <div className="group-rules">
          <GroupRule icon="zip" label="ZIP codes" value={group.zips.join(", ") || "Unknown"} />
          <GroupRule icon="category" label="Business categories" value={group.categories.join(", ") || "Unknown"} />
          <GroupRule icon="community" label="Community" value={label(group.audience) || "Unknown"} />
          <GroupRule icon="frequency" label="Frequency" value={group.postingFrequency || "Not stated"} />
          <GroupRule icon="approval" label="Approval" value={group.approvalRequired == null ? "Unknown" : group.approvalRequired ? "Required" : "Not required"} />
          <GroupRule icon="checked" label="Rules checked" value={group.evidenceDate ? formatCivilDate(group.evidenceDate, false) : "Unknown"} />
        </div>
        <p className="meta">{group.evidenceSummary}</p>
      </section>

      <GroupMembers members={group.members} facebookCount={members(group.memberCount)} />
      </div>

      <section className="group-panel">
        <h2>Checked posting windows</h2>
        {group.windows.length === 0 ? <div className="empty">No determinable window. This cannot become a verified slot.</div> : null}
        <div className="group-windows">
          {group.windows.map((window) => {
            const timeZone = window.timeZone || actor.business?.timeZone || "America/Chicago";
            const date = nextMatching(civilToday(timeZone), window.weekdays);
            const eligibility = assessEligibility(source, civilToday("America/Chicago"));
            return (
              <article key={window.id} className="group-window">
                <p className="eyebrow">{window.timeLabel}</p>
                <h3>{formatCivilDate(date)}</h3>
                <p className="meta">{timeZone} · Up to {window.maxPerWeek} {window.maxPerWeek === 1 ? "post" : "posts"} per week</p>
                <p>{window.conditions}</p>
                {!eligibility.ok && eligibility.code !== "needs_confirmation" ? <p className="meta">{eligibility.message}</p> : null}
                {actor?.entitled && (eligibility.ok || eligibility.code === "needs_confirmation") ? (
                  <AddSlot groupId={group.id} windowId={window.id} date={date} restricted={group.promotionStatus === "restricted"} />
                ) : null}
              </article>
            );
          })}
        </div>
      </section>
      </div>
    </div>
  );
}

function nextMatching(from: string, weekdays: number[]): string {
  for (let offset = 0; offset < 14; offset += 1) {
    const date = addDays(from, offset);
    if (weekdays.includes(civilWeekday(date))) return date;
  }
  return from;
}

function label(value: string): string {
  return value.replaceAll("_", " ").replace(/^\w/, (char) => char.toUpperCase());
}
