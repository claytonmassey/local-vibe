import Link from "next/link";
import { redirect } from "next/navigation";
import { NotificationSettings } from "@/components/notification-settings";
import { currentActor } from "@/lib/current";
import { getMe } from "@/lib/services";

export const metadata = { title: "Settings" };

export default async function NotificationsPage() {
  const actor = await currentActor();
  if (!actor) redirect("/login");
  const me = getMe(actor);
  return (
    <div className="stack reminder-page">
      <header>
        <p className="eyebrow">Settings</p>
        <h1 className="display">Reminders</h1>
        <p className="lede">Choose the hour and minutes for a notification when you can post in a group.</p>
      </header>
      {me.business ? (
        <NotificationSettings initial={me.business} />
      ) : (
        <p>Add a business first. Reminders use its timezone. <Link href="/onboarding">Business profile</Link></p>
      )}
    </div>
  );
}
