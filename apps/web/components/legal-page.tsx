import Link from "next/link";
import { Logo } from "./logo";

export function LegalPage({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <div className="site">
      <header className="site-header">
        <div className="site-wrap">
          <Link href="/" aria-label="Posternia home"><Logo /></Link>
          <nav className="btn-row site-nav" aria-label="Legal">
            <Link href="/privacy">Privacy</Link>
            <Link href="/terms">Terms</Link>
          </nav>
        </div>
      </header>
      <main className="site-wrap stack" style={{ maxWidth: 720, margin: "8px auto 72px", gap: 18, paddingTop: 28 }}>
        <header>
          <p className="eyebrow">Posternia</p>
          <h1 className="display" style={{ fontSize: "clamp(40px, 6vw, 64px)" }}>{title}</h1>
          <p className="meta">Updated {updated}</p>
        </header>
        {children}
      </main>
    </div>
  );
}
