import Link from "next/link";
import { Logo } from "./logo";

export function LegalPage({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <div className="site-wrap">
      <header className="site-header">
        <Link href="/" aria-label="PostLocal home"><Logo /></Link>
        <nav className="btn-row" aria-label="Legal">
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
        </nav>
      </header>
      <main className="stack" style={{ maxWidth: 720, margin: "8px auto 72px", gap: 18 }}>
        <header>
          <p className="eyebrow">PostLocal</p>
          <h1 className="display" style={{ fontSize: "clamp(40px, 6vw, 64px)" }}>{title}</h1>
          <p className="meta">Updated {updated}</p>
        </header>
        {children}
      </main>
    </div>
  );
}
