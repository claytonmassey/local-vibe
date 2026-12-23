import Link from "next/link";
import { redirect } from "next/navigation";
import { NotificationSettings } from "@/components/notification-settings";
import { currentActor } from "@/lib/current";
import { getMe } from "@/lib/services";

export const metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const actor = await currentActor();
  if (!actor) redirect("/login");
  const me = getMe(actor);
  return (
    <div className="stack" style={{ gap: 18, maxWidth: 720 }}>
      <header>
        <p className="eyebrow">Notifications</p>
        <h1 className="display" style={{ fontSize: "clamp(40px, 6vw, 64px)" }}>Reminders</h1>
        <p className="lede">Choose when reminders arrive. Joined groups notify you on the days that group allows a post.</p>
      </header>
      {me.business ? (
        <NotificationSettings initial={me.business} />
      ) : (
        <p>Add a business first. Reminders use its timezone. <Link href="/onboarding">Business profile</Link></p>
      )}
    </div>
  );
}
