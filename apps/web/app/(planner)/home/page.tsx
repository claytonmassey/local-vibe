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

export default async function HomePage() {
  const actor = await currentActor();
  if (!actor) redirect("/login");
  const home = getHome(actor);
  const weekday = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][new Date(`${home.today}T12:00:00Z`).getUTCDay()];
  const day = Number(home.today.slice(8));
  const month = MONTHS[Number(home.today.slice(5, 7)) - 1];
  const tasksToday = home.plan.filter((item) => item.status !== "done").length;
  return (
    <div className="hub">
      <header className="hub-hello">
        <span className="avatar" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="28" height="28"><circle cx="12" cy="8" r="3.2" fill="none" stroke="currentColor" strokeWidth="1.8"/><path d="M5.5 19.2c1.4-3 3.6-4.4 6.5-4.4s5.1 1.4 6.5 4.4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/></svg>
        </span>
        <div>
          <h1>Hi {home.displayName}!</h1>
          <p>{home.businessName ? `${home.businessName}${home.businessCategory ? ` · ${home.businessCategory}` : ""}${home.businessTown ? ` · ${home.businessTown}` : ""}` : "Your business marketing hub"}</p>
        </div>
      </header>

      <Link className="day-card today" href={`/groups?day=${home.theme.weekday}`}>
        <span className="day-art-fill">
          <DayArt weekday={home.theme.weekday} size={148} inverted fill />
        </span>
        <span>
          <small>{weekday}, {month} {day}</small>
          <strong>{home.theme.name}</strong>
          <em>{home.theme.prompt}</em>
        </span>
        <span className="chev"><IconChevron size={20} /></span>
      </Link>

      <section className="stat-tiles">
        <Link href="/groups">
          <span className="glyph"><AppIcon name="people-outline" size={22} /></span>
          <strong>{home.counts.groups}</strong>
          <em>Groups you follow</em>
        </Link>
        <Link href="/studio">
          <span className="glyph"><AppIcon name="create-outline" size={22} /></span>
          <strong>{home.counts.drafts}</strong>
          <em>AI post ready</em>
        </Link>
        <Link href={`/today?date=${home.today}`}>
          <span className="glyph"><AppIcon name="checkmark-circle-outline" size={22} /></span>
          <strong>{tasksToday}</strong>
          <em>Tasks today</em>
        </Link>
      </section>

      <section>
        <h2 className="week-title">This week</h2>
        <div className="week-row">
          {home.week.map((dayItem) => (
            <Link
              key={dayItem.date}
              href={`/groups?day=${civilWeekday(dayItem.date)}`}
              className="week-day"
              aria-label={`${dayItem.weekdayShort} ${dayItem.dayNumber}, ${dayItem.theme}, ${dayItem.groupCount} ${dayItem.groupCount === 1 ? "group" : "groups"}`}
            >
              <span className={dayItem.active ? "week-day-pill active" : "week-day-pill"}>
                <DayArt weekday={civilWeekday(dayItem.date)} size={48} compact />
                <small>{dayItem.weekdayShort}</small>
                <strong>{dayItem.dayNumber}</strong>
                <em className="week-day-theme">{dayItem.theme}</em>
                <span className="week-day-count">{dayItem.groupCount} {dayItem.groupCount === 1 ? "group" : "groups"}</span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      {home.notices.filter((notice) => notice.tone === "warning").map((notice) => (
        <p key={notice.id} className="notice">{notice.text} <Link href={notice.href}>Open</Link></p>
      ))}

      <section className="stack">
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

      <section className="stack">
        <div className="section-head">
          <h2 className="week-title">Today</h2>
          <Link className="section-link" href={`/today?date=${home.today}`}>Open the day</Link>
        </div>
        {home.plan.length === 0 ? (
          <p className="meta">Nothing is on today’s plan yet.</p>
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
  );
}
