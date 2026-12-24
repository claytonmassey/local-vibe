import Link from "next/link";
import { redirect } from "next/navigation";
import { PlanButtons } from "@/components/actions";
import { DayArt } from "@/components/day-art";
import { AppIcon } from "@/components/app-icon";
import { IconChevron } from "@/components/icons";
import { Pill } from "@/components/ui";
import { currentActor } from "@/lib/current";
import { getHome } from "@/lib/services";
import { civilWeekday } from "@marketmap/domain";

export const metadata = { title: "Home" };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function weekRange(week: { date: string }[]) {
  const start = week[0]?.date;
  const end = week[week.length - 1]?.date;
  if (!start || !end) return "";
  const startMonth = MONTHS[Number(start.slice(5, 7)) - 1];
  const endMonth = MONTHS[Number(end.slice(5, 7)) - 1];
  const startDay = Number(start.slice(8));
  const endDay = Number(end.slice(8));
  return startMonth === endMonth ? `${startMonth} ${startDay} – ${endDay}` : `${startMonth} ${startDay} – ${endMonth} ${endDay}`;
}

export default async function HomePage() {
  const actor = await currentActor();
  if (!actor) redirect("/login");
  const home = getHome(actor);
  const weekdayIndex = new Date(`${home.today}T12:00:00Z`).getUTCDay();
  const day = Number(home.today.slice(8));
  const month = MONTHS[Number(home.today.slice(5, 7)) - 1];
  const tasksToday = home.plan.filter((item) => item.status !== "done").length;
  const businessLine = home.businessName
    ? `${home.businessName}${home.businessCategory ? ` · ${home.businessCategory}` : ""}${home.businessTown ? ` · ${home.businessTown}` : ""}`
    : "Your business marketing hub";

  return (
    <div className="hub hub-home">
      <header className="hub-hello">
        <div>
          <h1>
            {home.greeting}, {home.displayName}
            <AppIcon name="sunny-outline" size={28} />
          </h1>
          <p>{businessLine}</p>
        </div>
        <Link className="btn primary" href="/studio">+ New post</Link>
      </header>

      <div className="hub-hero">
        <article className="idea-card">
          <div className="idea-copy">
            <p className="eyebrow">Today’s idea · {WEEKDAYS[weekdayIndex]}, {month} {day}</p>
            <h2>{home.theme.name}</h2>
            <p>{home.theme.prompt}</p>
            <div className="idea-actions">
              <Link className="btn primary" href={`/groups?day=${home.theme.weekday}&draft=1`}>Draft a post</Link>
              <Link className="btn ghost" href={`/groups?day=${home.theme.weekday}`}>New idea</Link>
            </div>
          </div>
          <div className="idea-art">
            <DayArt weekday={home.theme.weekday} size={260} fill />
          </div>
        </article>

        <aside className="glance-card">
          <h2>At a glance</h2>
          <Link href="/groups">
            <span className="glyph"><AppIcon name="people-outline" size={20} /></span>
            <span>Groups followed</span>
            <strong>{home.counts.groups}</strong>
            <IconChevron size={16} />
          </Link>
          <Link href="/studio">
            <span className="glyph"><AppIcon name="create-outline" size={20} /></span>
            <span>Saved drafts</span>
            <strong>{home.counts.drafts}</strong>
            <IconChevron size={16} />
          </Link>
          <Link href={`/today?date=${home.today}`}>
            <span className="glyph"><AppIcon name="checkmark-circle-outline" size={20} /></span>
            <span>Tasks today</span>
            <strong>{tasksToday}</strong>
            <IconChevron size={16} />
          </Link>
        </aside>
      </div>

      <section className="glance-chips">
        <Link href="/groups"><strong>{home.counts.groups}</strong><span>Groups</span></Link>
        <Link href="/studio"><strong>{home.counts.drafts}</strong><span>Drafts</span></Link>
        <Link href={`/today?date=${home.today}`}><strong>{tasksToday}</strong><span>Tasks</span></Link>
      </section>

      {home.notices.filter((notice) => notice.tone === "warning").map((notice) => (
        <p key={notice.id} className="notice">{notice.text} <Link href={notice.href}>Open</Link></p>
      ))}

      <section>
        <div className="section-head week-head">
          <h2 className="week-title">This week <span>{weekRange(home.week)}</span></h2>
          <Link className="section-link" href="/calendar">Open planner</Link>
        </div>
        <div className="week-row">
          {home.week.map((dayItem) => (
            <Link
              key={dayItem.date}
              href={`/groups?day=${civilWeekday(dayItem.date)}`}
              className="week-day"
              aria-label={`${dayItem.weekdayShort} ${dayItem.dayNumber}, ${dayItem.theme}, ${dayItem.groupCount} ${dayItem.groupCount === 1 ? "group" : "groups"}`}
            >
              <span className={dayItem.active ? "week-day-pill active" : "week-day-pill"}>
                <small>{dayItem.weekdayShort} {dayItem.dayNumber}</small>
                <DayArt weekday={civilWeekday(dayItem.date)} size={48} compact inverted={dayItem.active} />
                <em className="week-day-theme">{dayItem.theme}</em>
                <span className="week-day-count">{dayItem.groupCount} {dayItem.groupCount === 1 ? "group" : "groups"}</span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      <div className="hub-split">
        <section className="hub-panel stack">
          <div className="section-head">
            <h2 className="week-title">Groups you follow</h2>
            <Link className="section-link" href="/groups">Find groups</Link>
          </div>
          {home.followed.length === 0 ? (
            <p className="meta">Join a group and it will show here. Recommendations use your town and business type.</p>
          ) : (
            <div className="follow-list">
              {home.followed.map((group) => (
                <Link key={group.id} href={`/groups/${group.id}`} className="follow-row">
                  <img src={group.image || `/group-covers/${group.id}`} alt="" />
                  <div>
                    <strong>{group.name}</strong>
                    <p className="meta">{[group.city, group.postingLabel].filter(Boolean).join(" · ")}</p>
                    {group.fixture ? <p className="meta"><strong>Fixture listing · demonstration data</strong></p> : null}
                  </div>
                  <IconChevron size={18} />
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="hub-panel stack">
          <div className="section-head">
            <h2 className="week-title">Today’s tasks</h2>
            <Link className="section-link" href={`/today?date=${home.today}`}>+ Add task</Link>
          </div>
          {home.plan.length === 0 ? (
            <div className="task-empty">
              <AppIcon name="checkmark-circle-outline" size={20} />
              <p>No tasks for today</p>
            </div>
          ) : home.plan.map((item) => (
            <article key={item.id} className="card flat item">
              <header>
                <div>
                  <p className="meta">{item.timeLabel} · {item.city}</p>
                  <h3><Link href={`/groups/${item.groupId}`}>{item.groupName}</Link></h3>
                </div>
                <Pill status={item.kind === "personal_reminder" ? "neutral" : item.promotionStatus}>{item.statusLabel}</Pill>
              </header>
              <p>{item.conditions}</p>
              <PlanButtons item={item} />
            </article>
          ))}
        </section>
      </div>

      {home.followed.length === 0 && home.recommended.length > 0 ? (
        <section className="stack">
          <h2 className="week-title">Recommended for you</h2>
          <div className="follow-list">
            {home.recommended.map((group) => (
              <Link key={group.id} href={`/groups/${group.id}`} className="follow-row">
                <img src={group.image || `/group-covers/${group.id}`} alt="" />
                <div>
                  <strong>{group.name}</strong>
                  <p className="meta">{group.city} · {group.reason}</p>
                  {group.fixture ? <p className="meta"><strong>Fixture listing · demonstration data</strong></p> : null}
                </div>
                <IconChevron size={18} />
              </Link>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
