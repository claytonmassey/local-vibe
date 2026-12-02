import Link from "next/link";
import { redirect } from "next/navigation";
import { addDays, civilToday, formatCivilDate, isIsoDate, weekDates } from "@marketmap/domain";
import { PrintPlanButton } from "@/components/actions";
import { currentActor } from "@/lib/current";
import { getPlan } from "@/lib/services";

export const metadata = { title: "Weekly plan" };

export default async function PrintPlanPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const params = await searchParams;
  const actor = await currentActor();
  if (!actor) redirect("/login");
  if (!actor.business) redirect("/onboarding");
  const anchor = params.date && isIsoDate(params.date) ? params.date : civilToday(actor.business.timeZone);
  const week = weekDates(anchor);
  const plan = getPlan(actor, week[0], week[6]).items;
  return (
    <article className="stack" style={{ gap: 18 }}>
      <div className="btn-row no-print">
        <Link className="btn ghost" href={`/calendar?view=week&date=${anchor}`}>Back to this week</Link>
        <PrintPlanButton />
      </div>
      <form className="form-grid no-print" action="/plan/print">
        <label className="field"><span>Choose a date in the week to print</span><input type="date" name="date" defaultValue={anchor} required /></label>
        <div className="btn-row">
          <button className="btn ghost">Show week</button>
          <Link className="btn ghost" href={`/plan/print?date=${addDays(week[0], -7)}`}>Previous week</Link>
          <Link className="btn ghost" href={`/plan/print?date=${addDays(week[0], 7)}`}>Next week</Link>
        </div>
      </form>
      <p className="eyebrow">Personal plan · not an edition file</p>
      <h1 className="display" style={{ fontSize: 48 }}>Week of {formatCivilDate(week[0], false)}</h1>
      <p>{actor.business.name}. Posting happens manually in Facebook.</p>
      <p className="meta">{formatCivilDate(week[0], false)}–{formatCivilDate(week[6], false)} · {plan.length} planned {plan.length === 1 ? "item" : "items"}</p>
      <div className="stack">
        {week.map((date) => (
          <section key={date}>
            <h2 className="serif">{formatCivilDate(date)}</h2>
            {plan.filter((item) => item.date === date).length === 0 ? <p className="muted">Nothing planned.</p> : plan.filter((item) => item.date === date).map((item) => (
              <article key={item.id} className="card flat print-plan-item" style={{ marginBottom: 12, overflowWrap: "anywhere" }}>
                <h3>{item.groupName}</h3>
                <p><strong>{item.timeLabel}</strong>{"timeZone" in item && typeof item.timeZone === "string" ? ` · ${item.timeZone}` : ""}</p>
                <p>{item.kindLabel} · {item.status === "done" ? "Posted" : "Planned"}</p>
                {item.conditions ? <p><strong>Conditions:</strong> {item.conditions}</p> : null}
                {item.notes ? <p><strong>Your notes:</strong> {item.notes}</p> : null}
                {item.groupUrl ? <p><a href={item.groupUrl}>{item.groupUrl}</a></p> : null}
              </article>
            ))}
          </section>
        ))}
      </div>
    </article>
  );
}
