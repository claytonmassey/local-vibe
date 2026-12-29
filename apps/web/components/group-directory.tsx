import Link from "next/link";
import type { GroupCardDto } from "@marketmap/contracts";
import { IconChevron } from "@/components/icons";
import { KeepDayToggle } from "@/components/keep-day-toggle";
import { Pill } from "@/components/ui";

const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAY_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function shortStatus(group: Pick<GroupCardDto, "promotionStatus" | "confidence" | "correction">): string {
  if (group.correction || group.confidence === "low") return "Check rules";
  if (group.promotionStatus === "confirmed_allowed") return "Allowed";
  if (group.promotionStatus === "restricted") return "Restricted";
  if (group.promotionStatus === "not_allowed") return "Not allowed";
  return "Check rules";
}

export function memberLabel(count: number | null): string {
  if (count == null) return "—";
  return count.toLocaleString("en-US");
}

export function placeLabel(town: string): string {
  const value = town.trim();
  if (!value || value === "Your town" || value.includes(",")) return value || "Your town";
  return `${value}, TX`;
}

function timeOfDay(start: string | null): string {
  if (!start) return "";
  const hour = Number(start.slice(0, 2));
  if (!Number.isFinite(hour)) return "";
  if (hour < 12) return "mornings";
  if (hour < 17) return "afternoons";
  return "evenings";
}

function shortDays(weekdays: number[]): string {
  const labels = weekdays.filter((day) => day >= 0 && day <= 6).map((day) => DAY_SHORT[day]);
  if (labels.length === 0) return "";
  if (labels.length === 1) return DAY_LONG[weekdays[0]] ?? labels[0];
  if (labels.length === 2) return `${labels[0]} & ${labels[1]}`;
  return labels.join(", ");
}

function firstSentence(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return "";
  return trimmed.split(/(?<=\.)\s/)[0].replace(/\.$/, "");
}

export function scheduleCopy(group: Pick<GroupCardDto, "postingDays" | "postingFrequency" | "ruleSummary" | "approvalRequired" | "schedule" | "windows" | "promotionStatus" | "confidence" | "correction" | "joinAccess">) {
  if (group.correction) {
    return { primary: "Schedule unconfirmed", secondary: "" };
  }
  if (group.promotionStatus === "not_allowed") {
    return { primary: firstSentence(group.ruleSummary) || "Personal items only", secondary: "" };
  }
  const window = group.windows[0];
  if (window?.weekdays.length) {
    const days = shortDays(window.weekdays);
    const when = timeOfDay(window.startLocal);
    const primary = [days, when].filter(Boolean).join(" ");
    const secondary = group.postingFrequency
      || (/promo thread/i.test(group.ruleSummary) ? "Community promo thread" : "")
      || (group.approvalRequired || group.joinAccess === "admin_approval" ? "Admin approval required" : "")
      || (window.maxPerWeek === 1 ? "1 post per week" : window.maxPerWeek > 1 ? `${window.maxPerWeek} posts per week` : "");
    return { primary: primary || "Schedule unconfirmed", secondary };
  }
  if (group.schedule?.weekdays.length) {
    const days = group.schedule.daysLabel || shortDays(group.schedule.weekdays);
    return { primary: days, secondary: group.postingFrequency || group.schedule.timeLabel };
  }
  const postingDays = group.postingDays.trim();
  if (postingDays && !/^no specific date$/i.test(postingDays)) {
    return { primary: postingDays, secondary: group.postingFrequency || (group.approvalRequired || group.joinAccess === "admin_approval" ? "Admin approval required" : "") };
  }
  if (group.approvalRequired || group.joinAccess === "admin_approval") return { primary: "Admin approval required", secondary: group.postingFrequency };
  return { primary: "Schedule unconfirmed", secondary: "" };
}

function statusTone(group: Pick<GroupCardDto, "promotionStatus" | "confidence" | "correction">, pending: boolean) {
  if (pending || group.correction || group.confidence === "low") return "unknown";
  return group.promotionStatus;
}

export function GroupDirectoryRow({
  group,
  pending = false,
  day = null,
}: {
  group: GroupCardDto;
  pending?: boolean;
  day?: number | null;
}) {
  const schedule = scheduleCopy(group);
  const kept = Boolean(group.favorite && (group.schedule?.weekdays.includes(day ?? -1) || (!group.schedule && day != null)));
  const countyName = group.county.replace(/ County$/i, "").trim();
  const county = countyName && !(group.locationLabel || group.city).toLowerCase().includes(countyName.toLowerCase())
    ? `${countyName} County`
    : "";
  const place = [group.locationLabel || group.city, county, group.distanceLabel].filter(Boolean).join(" · ");
  const status = pending ? "Waiting" : shortStatus(group);
  return (
    <div className={day != null ? "group-row-wrap with-keep" : "group-row-wrap"}>
      {day != null ? (
        <KeepDayToggle
          groupId={group.id}
          day={day}
          kept={kept}
          schedule={group.schedule}
        />
      ) : null}
    <Link className="group-row" href={`/groups/${group.id}`}>
      <span className="group-row-identity">
        <img src={group.image || `/group-covers/${group.id}?avatar=1`} alt="" />
        <span>
          <strong>
            {group.name.split("/").map((part, index, parts) => (
              <span key={`${part}-${index}`}>
                {part}
                {index < parts.length - 1 ? <>/<wbr /></> : null}
              </span>
            ))}
          </strong>
          <em>
            {place}
            {group.memberCount != null ? <span className="members-inline"> · {memberLabel(group.memberCount)} members</span> : null}
            {group.favorite ? " · Joined" : ""}
            {pending ? " · Waiting for approval" : ""}
          </em>
          {group.fixture ? <small>Fixture listing · demonstration data</small> : null}
        </span>
      </span>
      <span className="group-row-members">{memberLabel(group.memberCount)}</span>
      <span className="group-row-status">
        <Pill status={statusTone(group, pending)}>{status}</Pill>
      </span>
      <span className="group-row-schedule">
        <strong>{schedule.primary}</strong>
        {schedule.secondary ? <em>{schedule.secondary}</em> : null}
      </span>
      <span className="group-row-chev" aria-hidden="true"><IconChevron size={18} /></span>
    </Link>
    </div>
  );
}
