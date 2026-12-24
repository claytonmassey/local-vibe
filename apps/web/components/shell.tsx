"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { SignOutButton } from "./actions";
import { AppIcon, type AppIconName } from "./app-icon";
import { Logo } from "./logo";
import { NotificationWatcher } from "./notification-watcher";

const links: { href: string; label: string; on: AppIconName; off: AppIconName; count?: number }[] = [
  { href: "/home", label: "Home", on: "home", off: "home-outline" },
  { href: "/calendar", label: "Calendar", on: "calendar", off: "calendar-outline" },
  { href: "/events", label: "Events", on: "location", off: "location-outline" },
  { href: "/studio", label: "Post Studio", on: "create", off: "create-outline" },
  { href: "/groups", label: "Facebook groups", on: "people", off: "people-outline" },
  { href: "/businesses", label: "Businesses", on: "storefront", off: "storefront-outline" },
  { href: "/today", label: "Today", on: "today", off: "today-outline" },
  { href: "/library", label: "Library", on: "library", off: "library-outline" },
  { href: "/more", label: "More", on: "ellipsis-horizontal-circle", off: "ellipsis-horizontal" },
  { href: "/notifications", label: "Settings", on: "settings", off: "settings-outline" },
];

export function Shell({
  children,
  name,
  business,
  role,
  pending = 0,
}: {
  children: React.ReactNode;
  name: string;
  business: string;
  role: string;
  pending?: number;
}) {
  const path = usePathname();
  const [open, setOpen] = useState(true);
  const staff = role === "admin" || role === "super_admin" || role === "publisher";
  const approvals = { href: "/publisher", label: role === "publisher" ? "Publisher" : "Approvals", on: "checkmark-circle" as const, off: "checkmark-circle-outline" as const, count: pending };
  const items = staff ? [...links.slice(0, 5), approvals, ...links.slice(5)] : links;

  useEffect(() => {
    const narrow = window.matchMedia("(max-width: 720px)");
    const apply = () => {
      if (narrow.matches) setOpen(false);
      else setOpen(localStorage.getItem("pl_nav") !== "closed");
    };
    apply();
    narrow.addEventListener("change", apply);
    return () => narrow.removeEventListener("change", apply);
  }, []);

  function toggle() {
    setOpen((value) => {
      localStorage.setItem("pl_nav", value ? "closed" : "open");
      return !value;
    });
  }

  return (
    <div className={open ? "shell" : "shell nav-collapsed"}>
      <a className="skip" href="#content">Skip to content</a>
      <aside className="sidebar">
        <div className="side-head">
          <Link href="/home" prefetch={false} aria-label="Posternia home"><Logo /></Link>
          <button type="button" className="nav-toggle" aria-expanded={open} aria-controls="planner-nav" aria-label={open ? "Collapse menu" : "Expand menu"} onClick={toggle}>
            <AppIcon name="menu-outline" size={20} />
          </button>
        </div>
        <nav className="nav" id="planner-nav" aria-label="Planner">
          {items.map((item) => {
            const current = path === item.href || (item.href !== "/home" && path.startsWith(item.href));
            const count = item.count ?? 0;
            return (
              <Link key={item.href} href={item.href} prefetch={false} aria-current={current ? "page" : undefined} title={item.label}>
                <AppIcon name={current ? item.on : item.off} size={22} />
                <span>{item.label}</span>
                {count ? <span className="nav-count">{count}</span> : null}
              </Link>
            );
          })}
        </nav>
        <div className="who">
          <div className="who-name">
            <strong>{name}</strong>
            {business ? <span>{business}</span> : null}
          </div>
          <SignOutButton className="btn quiet nav-signout">
            <AppIcon name="log-out-outline" size={18} />
            <span>Sign out</span>
          </SignOutButton>
        </div>
      </aside>
      <NotificationWatcher />
      <div className="main" id="content">{children}</div>
    </div>
  );
}
