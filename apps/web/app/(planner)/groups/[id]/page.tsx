import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { addDays, assessEligibility, civilToday, civilWeekday, formatCivilDate } from "@marketmap/domain";
import { AddSlot, CorrectionForm, FavoriteButton, GroupDetailsForm, PostingTimes } from "@/components/actions";
import { GroupFact, GroupMembers, PostArt, RulesArt } from "@/components/group-detail";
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
    <div className="group-detail">
      <p className="meta"><Link href="/groups">Facebook groups</Link></p>
      <section className="group-detail-hero">
        <img src={group.image} alt="" />
        <div className="group-detail-hero-copy">
          <p className="eyebrow">{place || "Local group"}</p>
          <div className="split-line">
            <h1 className="display">{group.name}</h1>
            <Pill status={group.promotionStatus}>{group.statusLabel}</Pill>
          </div>
          <p className="lede">{group.ruleSummary}</p>
          {group.fixture ? <p className="notice">Fixture listing · demonstration data</p> : null}
          {source.submittedBy && source.listingStatus !== "published" ? (
            <p className="notice">{source.submittedBy === actor.user.id ? "Submitted by you · waiting for approval" : "Member submission · waiting for approval"}</p>
          ) : source.submittedBy ? <p className="meta">Approved · rules not verified</p> : null}
          {group.correction ? <p className="notice">{group.correction}</p> : null}
          <div className="btn-row">
            {group.url ? <a className="btn primary" href={group.url} target="_blank" rel="noreferrer">Open on Facebook</a> : <span className="meta">The direct link is part of the paid edition.</span>}
            <FavoriteButton groupId={group.id} favorite={group.favorite} />
            {group.canEdit ? <a className="btn ghost" href="#update-group">Update group</a> : null}
          </div>
        </div>
      </section>

      <div className="group-facts">
        <GroupFact icon="members" label="Facebook members" value={members(group.memberCount)} />
        <GroupFact icon="place" label="Place" value={`${group.locationLabel} · ${group.distanceLabel}`} />
        <GroupFact icon="privacy" label="Access" value={`${label(group.privacy)} · ${label(group.joinAccess)}`} />
        <GroupFact icon="post" label="Posting" value={group.postingDays || group.schedule?.daysLabel || "Days not stated"} />
      </div>

      <div className="group-detail-grid">
        <section className="group-panel">
          <div className="group-panel-head">
            <RulesArt />
            <div>
              <h2>Rules</h2>
              <p className="meta">What this group allows, and when it was last checked.</p>
            </div>
          </div>
          <p>{group.ruleSummary}</p>
          <dl className="group-rules">
            <div><dt>ZIP codes</dt><dd>{group.zips.join(", ") || "Unknown"}</dd></div>
            <div><dt>Business categories</dt><dd>{group.categories.join(", ") || "Unknown"}</dd></div>
            <div><dt>Community</dt><dd>{label(group.audience) || "Unknown"}</dd></div>
            <div><dt>Frequency</dt><dd>{group.postingFrequency || "Not stated"}</dd></div>
            <div><dt>Approval</dt><dd>{group.approvalRequired == null ? "Unknown" : group.approvalRequired ? "Required" : "Not required"}</dd></div>
            <div><dt>Rules checked</dt><dd>{group.evidenceDate ? formatCivilDate(group.evidenceDate, false) : "Unknown"}</dd></div>
          </dl>
          <p className="meta">{group.evidenceSummary}</p>
        </section>

        <section className="group-panel">
          <div className="group-panel-head">
            <PostArt />
            <div>
              <h2>When you can post</h2>
              <p className="meta">Join this group in Posternia, then set the days and times it allows a post.</p>
            </div>
          </div>
          <PostingTimes
            groupId={group.id}
            joined={group.favorite}
            schedule={group.schedule}
            suggestion={group.windows[0] ? { weekdays: group.windows[0].weekdays, startLocal: group.windows[0].startLocal, endLocal: group.windows[0].endLocal } : null}
          />
        </section>
      </div>

      <GroupMembers members={group.members} facebookCount={members(group.memberCount)} />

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

      {group.canEdit ? (
        <section className="group-panel group-edit" id="update-group">
          <h2>Update group</h2>
          <p className="meta">You added this group, so you can update its details, including when it allows a post.</p>
          <GroupDetailsForm
            groupId={group.id}
            name={group.name}
            city={group.city}
            cities={group.cities}
            details={{
              county: group.county,
              region: group.region,
              zips: group.zips.join(", "),
              memberCount: group.memberCount == null ? "" : String(group.memberCount),
              category: group.categories[0] ?? "",
              audience: group.audience,
              promotion: group.promotionStatus === "confirmed_allowed" ? "yes" : group.promotionStatus === "restricted" ? "conditional" : group.promotionStatus === "not_allowed" ? "no" : "",
              postingDays: group.postingDays,
              postingFrequency: group.postingFrequency,
              approvalRequired: group.approvalRequired == null ? "" : group.approvalRequired ? "yes" : "no",
              privacy: group.privacy === "public" || group.privacy === "private" ? group.privacy : "",
              rules: group.ruleSummary,
              notes: group.notes,
            }}
          />
        </section>
      ) : null}

      <section className="group-quiet">
        <h2>Change history</h2>
        {group.history.length === 0 ? <p className="muted">No buyer-visible changes yet.</p> : (
          <ul>{group.history.map((item) => <li key={item.at + item.text}>{formatCivilDate(item.at, false)} — {item.text}</li>)}</ul>
        )}
        <CorrectionForm groupId={group.id} />
      </section>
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
