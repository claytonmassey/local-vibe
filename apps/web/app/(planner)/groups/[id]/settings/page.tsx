import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PostingTimes } from "@/components/actions";
import { GroupSettingsTabs } from "@/components/group-settings";
import { PostArt } from "@/components/group-detail";
import { currentActor } from "@/lib/current";
import { getGroup } from "@/lib/services";
import { ApiError } from "@/lib/errors";
import { readStore } from "@/lib/store";
import { joinCategories } from "@marketmap/domain";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const group = readStore().groups.find((item) => item.id === id);
  return { title: group ? `${group.name} settings` : "Group settings" };
}

export default async function GroupSettingsPage({ params }: { params: Promise<{ id: string }> }) {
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
  const details = {
    county: group.county,
    region: group.region,
    zips: group.zips.join(", "),
    memberCount: group.memberCount == null ? "" : String(group.memberCount),
    category: joinCategories(group.categories),
    audience: group.audience,
    promotion: group.promotionStatus === "confirmed_allowed" ? "yes" : group.promotionStatus === "restricted" ? "conditional" : group.promotionStatus === "not_allowed" ? "no" : "",
    postingDays: group.postingDays,
    postingFrequency: group.postingFrequency,
    approvalRequired: group.approvalRequired == null ? "" : group.approvalRequired ? "yes" : "no",
    privacy: group.privacy === "public" || group.privacy === "private" ? group.privacy : "",
    rules: group.ruleSummary,
    notes: group.notes,
  };
  return (
    <div className="group-detail">
      <p className="meta"><Link href={`/groups/${group.id}`}>{group.name}</Link></p>
      <p className="eyebrow">Group settings</p>
      <h1 className="display" style={{ fontSize: "clamp(32px, 5vw, 48px)" }}>{group.name}</h1>
      <p className="lede">{group.canEdit ? "Your posting times stay on your account. Place and Rules update the listing. Settings holds admins and remove." : "Set the days and times this group can take your post."}</p>

      <GroupSettingsTabs
        canEdit={group.canEdit}
        canManageAdmins={group.canManageAdmins}
        canRemove={group.canRemove}
        admins={group.admins}
        you={(
          <section className="group-panel">
            <div className="group-panel-head">
              <PostArt />
              <div>
                <h2>Your posting times</h2>
                <p className="meta">These days and times are for your reminders. They do not change the group listing.</p>
              </div>
            </div>
            <PostingTimes
              groupId={group.id}
              joined={group.favorite}
              schedule={group.schedule}
              suggestion={group.windows[0] ? { weekdays: group.windows[0].weekdays, startLocal: group.windows[0].startLocal, endLocal: group.windows[0].endLocal } : null}
            />
          </section>
        )}
        listing={{ groupId: group.id, name: group.name, city: group.city, cities: group.cities, details }}
      />

      {!group.canEdit ? <p className="meta">Only the person who added this group, a group admin, or a publisher can change the listing.</p> : null}
    </div>
  );
}
