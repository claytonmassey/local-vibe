import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "./logo";

export function AuthFrame({ mode, children }: { mode: "signup" | "signin"; children: ReactNode }) {
  const other = mode === "signup" ? { href: "/login", label: "Log in" } : { href: "/sign-in", label: "Create account" };
  return (
    <div className="auth">
      <aside className="auth-aside">
        <Link href="/" aria-label="Posternia home"><Logo tone="paper" /></Link>
        <div>
          <p className="eyebrow">Founding edition</p>
          <h2>The week, planned before you open Facebook.</h2>
          <p>A researched window, a draft you can edit, and a handoff you finish yourself.</p>
        </div>
        <p className="meta">Magnolia, Texas · you post it yourself</p>
      </aside>
      <div className="auth-panel">
        <header className="auth-mobile-bar">
          <Link href="/" aria-label="Posternia home"><Logo /></Link>
          <Link href={other.href}>{other.label}</Link>
        </header>
        {children}
        <p className="auth-legal meta"><Link href="/privacy">Privacy</Link> · <Link href="/terms">Terms</Link></p>
      </div>
    </div>
  );
}
