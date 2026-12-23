import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { addDays, assessEligibility, civilToday, civilWeekday, formatCivilDate } from "@marketmap/domain";
import { AddSlot, FavoriteButton } from "@/components/actions";
import { GroupFact, GroupMembers, GroupRule, RulesArt } from "@/components/group-detail";
import { IconBack, IconFacebook, IconGear } from "@/components/icons";
import { GroupHelp } from "@/components/group-help";
import { GroupProfile } from "@/components/group-profile";
import { Pill, members } from "@/components/ui";
import { readGroupCover } from "@/lib/covers";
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
  const photo = await readGroupCover(id, source.coverFile);
  const initials = group.name.split(/\s+/).map((word) => word.replace(/[^A-Za-z]/g, "")[0] ?? "").filter(Boolean).slice(0, 2).join("").toUpperCase() || "PL";
  const place = [group.locationLabel, group.county, group.region].filter(Boolean).join(" · ");
  return (
    <div className="group-takeover">
      <GroupProfile>
        <div className="group-profile-bar">
          <Link className="group-profile-icon" href="/groups" aria-label="Back to groups"><IconBack size={22} /></Link>
          <div className="group-profile-tools">
            <GroupHelp compact groupId={group.id} history={group.history.map((item) => ({ at: formatCivilDate(item.at, false), text: item.text }))} />
            <Link className="group-profile-icon" href={`/groups/${group.id}/settings`} aria-label="Settings"><IconGear size={22} /></Link>
          </div>
        </div>
        <div className="group-profile-stage">
          <div className="group-profile-photo">
            {photo ? <img src={group.image} alt="" /> : <span className="group-profile-fallback" aria-hidden="true">{initials}</span>}
            <Pill status={group.promotionStatus}>{group.statusLabel}</Pill>
          </div>
          <h1 className="display group-profile-title">{group.name}</h1>
          <p className="group-profile-place">{group.locationLabel || group.city || place || "Local group"}</p>
        </div>
      </GroupProfile>
      <div className="group-takeover-body">
      <section className="group-takeover-identity">
          <p className="lede">{group.ruleSummary}</p>
          {group.fixture ? <p className="meta">Fixture listing · demonstration data</p> : null}
          {source.submittedBy && source.listingStatus !== "published" ? (
            <p className="notice">{source.submittedBy === actor.user.id ? "Submitted by you · waiting for approval" : "Member submission · waiting for approval"}</p>
          ) : source.submittedBy ? <p className="meta">Approved · rules not verified</p> : null}
          {group.correction ? <p className="notice">{group.correction}</p> : null}
          <div className="btn-row">
            <FavoriteButton groupId={group.id} favorite={group.favorite} primary />
            {group.url ? <a className="btn ghost" href={group.url} target="_blank" rel="noreferrer"><IconFacebook size={16} />Facebook</a> : <span className="meta">The direct link is part of the paid edition.</span>}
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
