import Link from "next/link";
import { LegalPage } from "@/components/legal-page";
import { findDeletion } from "@/lib/facebook-deletion";
import { catalog } from "@/lib/services";

export const metadata = { title: "Data deletion" };
export const dynamic = "force-dynamic";

export default async function DeletionPage({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const { code } = await searchParams;
  const { edition } = catalog();
  const record = code ? await findDeletion(code) : null;
  return (
    <LegalPage title="Data deletion" updated="December 1, 2026">
      <p className="lede">PostLocal does not sign you in with Facebook. A deletion request from Facebook is recorded here. An account created with an email is deleted when you write from that address.</p>
      {code && !record ? <p>That confirmation code is not on file.</p> : null}
      {record ? (
        <section className="card flat stack">
          <h2 className="serif">Request {record.code}</h2>
          <p>{record.status === "removed" ? "The PostLocal account linked to that Facebook user has been deleted." : "No PostLocal account is linked to that Facebook user, so there was no account data to remove."}</p>
          <p className="meta">Received {new Date(record.createdAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}.</p>
        </section>
      ) : null}
      <section className="stack">
        <h2 className="serif">Delete an email account</h2>
        <p>Email {edition.supportEmail} from the address on the account and ask for it to be deleted. That removes the business, sessions, plans, and drafts tied to the account.</p>
        <p>The <Link href="/privacy#deletion">privacy policy</Link> describes what is stored.</p>
      </section>
    </LegalPage>
  );
}
