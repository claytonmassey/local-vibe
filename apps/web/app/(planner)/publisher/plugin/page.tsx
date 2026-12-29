import Link from "next/link";
import { redirect } from "next/navigation";
import { currentActor } from "@/lib/current";

export const metadata = { title: "Chrome plugin" };

export default async function PublisherPluginPage() {
  const actor = await currentActor();
  if (!actor) redirect("/login");
  if (!["publisher", "admin", "super_admin"].includes(actor.user.role)) redirect("/home");
  return (
    <div className="stack" style={{ gap: 22, maxWidth: 720 }}>
      <header>
        <p className="meta"><Link href="/publisher">Approvals and research</Link> · Chrome plugin</p>
        <p className="eyebrow">Admin plugin</p>
        <h1 className="display" style={{ fontSize: "clamp(36px, 6vw, 60px)" }}>Install group capture</h1>
        <p className="lede">Download the Posternia Chrome plugin here, then add it to Chrome. It reads the Facebook group page you already have open and sends the listing fields back to Approvals.</p>
      </header>
      <section className="card flat stack">
        <h2>Download</h2>
        <p className="muted">Chrome does not allow a website to install this plugin by itself. Download the zip, then load the unzipped folder in Chrome.</p>
        <div className="btn-row">
          <a className="btn primary" href="/publisher/plugin/download">Download plugin</a>
        </div>
      </section>
      <section className="card flat stack">
        <h2>Install in Chrome</h2>
        <ol>
          <li>Download the plugin and unzip <span className="meta">posternia-group-capture.zip</span>.</li>
          <li>Open <span className="meta">chrome://extensions</span>.</li>
          <li>Turn on Developer mode.</li>
          <li>Choose Load unpacked and select the unzipped <span className="meta">posternia-group-capture</span> folder.</li>
          <li>Pin Posternia group capture, sign in with this Posternia account, then open a Facebook group page.</li>
        </ol>
      </section>
    </div>
  );
}
