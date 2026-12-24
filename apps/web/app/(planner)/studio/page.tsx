import { redirect } from "next/navigation";
import { civilToday, themeForDate } from "@marketmap/domain";
import { Studio } from "@/components/studio";
import { currentActor } from "@/lib/current";
import { listAllDrafts } from "@/lib/services";

export const metadata = { title: "Post studio" };

export default async function StudioPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const params = await searchParams;
  const actor = await currentActor();
  if (!actor) redirect("/login");
  const zone = actor.business?.timeZone ?? "America/Chicago";
  const date = params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date) ? params.date : civilToday(zone);
  const theme = themeForDate(date);
  const posts = actor.business ? listAllDrafts(actor).items : [];
  return (
    <div className="stack" style={{ gap: 18 }}>
      <header>
        <p className="eyebrow">Post studio</p>
        <h1 className="display" style={{ fontSize: "clamp(40px, 6vw, 64px)" }}>Your posts.</h1>
        <p className="lede">See every post, then create a new one for the day or days it should run.</p>
      </header>
      <Studio
        date={date}
        themeName={theme.name}
        tone={actor.business?.tone || "Friendly"}
        initial={posts}
        businessName={actor.business?.name || "Your business"}
        hasBusiness={Boolean(actor.business)}
      />
    </div>
  );
}
