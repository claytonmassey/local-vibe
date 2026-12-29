import Link from "next/link";
import { LegalPage } from "@/components/legal-page";
import { catalog } from "@/lib/services";

export const metadata = { title: "Privacy" };
export const dynamic = "force-dynamic";

export default function PrivacyPage() {
  const { edition } = catalog();
  return (
    <LegalPage title="Privacy" updated="December 9, 2026">
      <p className="lede">Posternia stores the account and planning details you give it. It does not post to Facebook for you, and it does not ask you to sign in with Facebook.</p>

      <section className="stack">
        <h2 className="serif">What we store</h2>
        <p>When you create an account we store your name, email, and a hashed password. A session cookie keeps you signed in on this browser. The cookie is named <span className="meta">mm_session</span>, is not readable by page scripts, and lasts until you sign out or it expires.</p>
        <p>If you add a business, we store your name, the business name, logo, categories, town, ZIP, timezone, about text, services, what you offer, who it is for, where else you work, hours, website, phone, public email, how people reach you, anything you asked us to leave out, and the tone you prefer. If you turn reminders on, we also store that choice, the local time, and whether posting windows and personal reminders are included. The phone schedules those reminders on the device. The website can show a browser notification while Posternia is open. We do not send reminder email.</p>
        <p>The planner stores the groups you submit, including the link, town, notes, and a cover photo if you add one or if a public cover is available. It also stores the groups you join, the days and times you say those groups can take a post, your week plan, drafts, and corrections you send.</p>
        <p>The menu remembers whether it is collapsed, in this browser only.</p>
      </section>

      <section className="stack">
        <h2 className="serif">Facebook</h2>
        <p>When you paste a public Facebook group link, our server requests that page and reads the public name, about text, and cover photo when Facebook includes them. It does not use your Facebook login, and it cannot publish, comment, or message anyone. From some networks Facebook returns a login page instead, and those details are left for you to add.</p>
        <p>If Facebook does not share those details, you can type them and upload a cover photo. A photo you upload is stored so the group card can show it.</p>
      </section>

      <section className="stack">
        <h2 className="serif">Payments</h2>
        <p>The founding edition is listed at {edition.priceLabel}. Until Stripe is connected, checkout unlocks the edition on this account without charging a card. When Stripe is connected, Stripe processes the payment. Posternia stores the order status and does not store full card numbers.</p>
      </section>

      <section className="stack">
        <h2 className="serif">Who else handles it</h2>
        <p>The site is hosted on Vercel. Accounts and sessions are stored in a Neon Postgres database. Facebook receives the group link you paste when we request the public preview. Stripe receives payment details only after live selling is turned on.</p>
        <p>We do not sell your personal information.</p>
      </section>

      <section className="stack" id="deletion">
        <h2 className="serif">Deletion and questions</h2>
        <p>Email {edition.supportEmail} from the address on the account to ask for a copy of your data or to delete the account. Deleting the account removes the business, sessions, plans, and drafts tied to it. Group listings you submitted may remain in the directory if they were approved, without your account attached.</p>
        <p>If you remove Posternia from Facebook, Facebook can send a deletion request to <span className="meta">/api/facebook/deletion</span>. The status of that request is shown at <Link href="/deletion">/deletion</Link>.</p>
        <p>The <Link href="/terms">terms</Link> describe how the planner is meant to be used.</p>
      </section>
    </LegalPage>
  );
}
