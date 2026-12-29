import Link from "next/link";
import { redirect } from "next/navigation";
import { civilToday, civilWeekday, dateForWeekday, themeForDate } from "@marketmap/domain";
import { AddGroupForm } from "@/components/add-group";
import { DraftPostButton, PostsButton } from "@/components/draft-post-modal";
import { GroupDirectoryRow, placeLabel } from "@/components/group-directory";
import { GroupActiveFilters, GroupDaySwitch, GroupsToolbar } from "@/components/groups-search";
import { groupsHref } from "@/lib/groups-href";
import { IconPin } from "@/components/icons";
import { currentActor } from "@/lib/current";
import { listGroupsForActor } from "@/lib/services";

export const metadata = { title: "Groups" };

const PAGE_SIZE = 6;
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export default async function GroupsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const query = await searchParams;
  const actor = await currentActor();
  if (!actor) redirect("/login");
  const result = await listGroupsForActor(actor, query);
  const dayName = query.day != null && query.day !== "" ? DAYS[Number(query.day)] : "";
  const filtered = Boolean(query.q || query.city || query.radius || query.category || query.audience || query.status || query.membership || query.day || query.chip);
  const rows = [...result.added, ...result.items];
  const selectedDay = query.day != null && query.day !== "" ? Number(query.day) : null;
  const daySpecific = selectedDay == null ? rows : rows.filter((group) => !group.everyday);
  const everyday = selectedDay == null ? [] : rows.filter((group) => group.everyday);
  const pageCount = Math.max(1, Math.ceil(daySpecific.length / PAGE_SIZE));
  const page = Math.min(pageCount, Math.max(1, Number(query.page) || 1));
  const start = (page - 1) * PAGE_SIZE;
  const visible = daySpecific.slice(start, start + PAGE_SIZE);
  const town = query.city || actor.business?.town || "";
  const radius = query.radius || (query.city ? "25" : "any");
  const place = placeLabel(town || "Your town");
  const radiusCopy = radius === "any" ? "" : `within ${result.radiusMiles ?? radius} mi`;
  const demo = rows.some((group) => group.fixture);
  const today = civilToday(actor.business?.timeZone || "America/Chicago");
  const artDay = selectedDay != null && selectedDay >= 0 && selectedDay <= 6
    ? selectedDay
    : civilWeekday(today);
  const draftDate = dateForWeekday(today, artDay);
  const draftTheme = themeForDate(draftDate);

  return (
    <div className="groups-page">
      <div className="groups-hero">
        <div className="groups-hero-copy">
          <div className="groups-title-row">
            <h1>Groups</h1>
            <span className="groups-count-badge">{result.total}</span>
          </div>
          <p className="groups-place"><IconPin size={16} />{place}{radiusCopy ? ` · ${radiusCopy}` : ""}</p>
        </div>
        <div className="groups-art">
          <img src={`/days/groups-${artDay}.jpg`} alt="" />
        </div>
        <div className="groups-hero-actions">
          <PostsButton
            date={draftDate}
            businessName={actor.business?.name || "Your business"}
            hasBusiness={Boolean(actor.business)}
          />
          <DraftPostButton
            date={draftDate}
            themeName={draftTheme.name}
            tone={actor.business?.tone || "Friendly"}
            businessName={actor.business?.name || "Your business"}
            hasBusiness={Boolean(actor.business)}
            autoOpen={query.draft === "1"}
            buttonClassName="btn blue"
          />
          <AddGroupForm label="+ Add group" />
        </div>
      </div>

      <div className="groups-toolbar">
        <GroupsToolbar filters={query} filterOptions={result.filterOptions} defaultTown={town} />
        <GroupDaySwitch filters={query} />
      </div>
      <GroupActiveFilters filters={query} />
      {result.nearby.length ? (
        <div className="groups-nearby">
          <p className="meta">Nearby towns</p>
          <div className="groups-nearby-list">
            {result.nearby.map((item) => (
              <Link
                key={item.town}
                className={query.city && query.city.toLowerCase().includes(item.town.toLowerCase()) ? "groups-nearby-chip on" : "groups-nearby-chip"}
                href={groupsHref({ ...query, city: item.town, radius: query.radius || "25" })}
              >
                {item.town}
                <span>{item.miles.toFixed(1)} mi · {item.count}</span>
              </Link>
            ))}
          </div>
        </div>
      ) : null}
      {!result.entitled ? <p className="notice info">The directory below is the fixture preview. The downloadable files still unlock at checkout. <Link href="/library">Library</Link></p> : null}
      {filtered ? (
        <div className="groups-count">
          <p className="meta">{result.total} {result.total === 1 ? "group" : "groups"}{dayName ? ` posting ${dayName}` : " matching this search"}</p>
          <Link className="btn quiet" href="/groups">Clear</Link>
        </div>
      ) : dayName ? (
        <p className="meta">{result.total} {result.total === 1 ? "group" : "groups"} on {dayName}</p>
      ) : null}

      {rows.length === 0 ? <div className="empty"><h2>No groups match</h2><p>Try another name, town, or filter.</p></div> : (
        <div className={selectedDay != null ? "groups-day-split" : undefined}>
          <div className="group-table">
            {selectedDay != null ? <h2 className="groups-day-heading">{dayName} groups</h2> : null}
            <div className="group-table-head">
              <span>Facebook group</span>
              <span>Members</span>
              <span>Business posts</span>
              <span>Posting schedule</span>
              <span />
            </div>
            {visible.length === 0 ? <p className="meta">No groups are limited to {dayName}.</p> : visible.map((group) => (
              <GroupDirectoryRow key={group.id} group={group} pending={result.added.some((item) => item.id === group.id)} day={selectedDay} />
            ))}
          </div>
          {selectedDay != null ? (
            <aside className="group-table everyday-column">
              <h2 className="groups-day-heading">Every day</h2>
              <p className="meta">These groups allow posting every day. Keep the ones you want on {dayName}.</p>
              {everyday.length === 0 ? <p className="meta">No everyday groups in this list.</p> : everyday.map((group) => (
                <GroupDirectoryRow key={group.id} group={group} pending={result.added.some((item) => item.id === group.id)} day={selectedDay} />
              ))}
            </aside>
          ) : null}
        </div>
      )}

      {daySpecific.length > 0 ? (
        <div className="groups-pager">
          <p className="meta">
            {start + 1}–{Math.min(start + PAGE_SIZE, daySpecific.length)} of {daySpecific.length} {daySpecific.length === 1 ? "group" : "groups"}
            {demo ? " · Demo data" : ""}
          </p>
          {pageCount > 1 ? (
            <nav className="groups-pages" aria-label="Group pages">
              <Link className={page === 1 ? "groups-page-btn disabled" : "groups-page-btn"} href={pageHref(query, page - 1)} aria-disabled={page === 1}>‹</Link>
              {Array.from({ length: pageCount }, (_, index) => index + 1).map((number) => (
                <Link key={number} className={number === page ? "groups-page-btn on" : "groups-page-btn"} href={pageHref(query, number)}>{number}</Link>
              ))}
              <Link className={page === pageCount ? "groups-page-btn disabled" : "groups-page-btn"} href={pageHref(query, page + 1)} aria-disabled={page === pageCount}>›</Link>
            </nav>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function pageHref(query: Record<string, string | undefined>, page: number) {
  const href = groupsHref({
    q: query.q,
    city: query.city,
    radius: query.radius,
    category: query.category,
    audience: query.audience,
    status: query.status,
    membership: query.membership,
    day: query.day,
    chip: query.chip,
  });
  if (page <= 1) return href;
  return href.includes("?") ? `${href}&page=${page}` : `${href}?page=${page}`;
}
