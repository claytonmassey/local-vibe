import Link from "next/link";
import { LegalPage } from "@/components/legal-page";
import { catalog } from "@/lib/services";

export const metadata = { title: "Terms" };
export const dynamic = "force-dynamic";

export default function TermsPage() {
  const { edition } = catalog();
  return (
    <LegalPage title="Terms" updated="December 1, 2026">
      <p className="lede">PostLocal is a planner for promoting in local Facebook groups. You write the post, you publish it on Facebook, and you follow each group’s rules.</p>

      <section className="stack">
        <h2 className="serif">The service</h2>
        <p>The app helps you find groups, keep a week plan, draft words, and mark a post done after you have published it yourself. PostLocal does not post, comment, or message on Facebook for you.</p>
        <p>Group details can be incomplete. A listing is not a verified posting slot unless it is marked that way. Fixture groups are sample data and are labeled as such. You are responsible for checking the current rules before you post.</p>
      </section>

      <section className="stack">
        <h2 className="serif">Your account</h2>
        <p>You need an email and a password of at least 8 characters. Keep the password to yourself. You are responsible for activity on the account.</p>
        <p>Submit groups you have a reason to list. Do not use the app to break Facebook’s rules, to collect personal information from group members, or to interfere with the service.</p>
      </section>

      <section className="stack">
        <h2 className="serif">The edition</h2>
        <p>{edition.name} is listed at {edition.priceLabel}. Until Stripe is connected, checkout is a test unlock and does not charge a card. {edition.refundSummary}</p>
      </section>

      <section className="stack">
        <h2 className="serif">Availability</h2>
        <p>The planner is provided as it is available. Group previews depend on what Facebook shares publicly, so a name or cover may be missing. We can suspend an account that misuses the service.</p>
        <p>Questions go to {edition.supportEmail}. The <Link href="/privacy">privacy policy</Link> describes what the account stores.</p>
      </section>
    </LegalPage>
  );
}
