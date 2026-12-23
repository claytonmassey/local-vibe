import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { GroupDetailsForm, PostingTimes } from "@/components/actions";
import { PostArt } from "@/components/group-detail";
import { currentActor } from "@/lib/current";
import { getGroup } from "@/lib/services";
import { ApiError } from "@/lib/errors";
import { readStore } from "@/lib/store";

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
  return (
    <div className="group-detail">
      <p className="meta"><Link href={`/groups/${group.id}`}>{group.name}</Link></p>
      <p className="eyebrow">Group settings</p>
      <h1 className="display" style={{ fontSize: "clamp(32px, 5vw, 48px)" }}>Settings</h1>
      <p className="lede">Set when you can post, and update the listing if you added this group.</p>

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

      {group.canEdit ? (
        <section className="group-panel group-edit">
          <h2>Update group</h2>
          <p className="meta">You can update this group’s details, including when it allows a post.</p>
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
      ) : (
        <p className="meta">Only the person who added this group, or a publisher, can change the listing.</p>
      )}
    </div>
  );
}
