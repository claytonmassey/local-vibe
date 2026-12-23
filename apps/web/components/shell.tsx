"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { SignOutButton } from "./actions";
import { IconBook, IconCalendar, IconCheck, IconDots, IconGear, IconHome, IconLeave, IconMenu, IconPen, IconPin, IconShop, IconSun, IconUsers } from "./icons";
import { Logo } from "./logo";
import { NotificationWatcher } from "./notification-watcher";

const links: { href: string; label: string; icon: typeof IconHome; count?: number }[] = [
  { href: "/home", label: "Home", icon: IconHome },
  { href: "/calendar", label: "Calendar", icon: IconCalendar },
  { href: "/events", label: "Events", icon: IconPin },
  { href: "/studio", label: "Post Studio", icon: IconPen },
  { href: "/groups", label: "Facebook groups", icon: IconUsers },
  { href: "/businesses", label: "Businesses", icon: IconShop },
  { href: "/today", label: "Today", icon: IconSun },
  { href: "/library", label: "Library", icon: IconBook },
  { href: "/more", label: "More", icon: IconDots },
  { href: "/notifications", label: "Settings", icon: IconGear },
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
  const approvals = { href: "/publisher", label: role === "publisher" ? "Publisher" : "Approvals", icon: IconCheck, count: pending };
  const items = staff ? [...links.slice(0, 5), approvals, ...links.slice(5)] : links;

  useEffect(() => {
    if (localStorage.getItem("pl_nav") === "closed") setOpen(false);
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
            <IconMenu size={20} />
          </button>
        </div>
        <nav className="nav" id="planner-nav" aria-label="Planner">
          {items.map((item) => {
            const Icon = item.icon;
            const current = path === item.href || (item.href !== "/home" && path.startsWith(item.href));
            const count = item.count ?? 0;
            return (
              <Link key={item.href} href={item.href} prefetch={false} aria-current={current ? "page" : undefined} title={item.label}>
                <Icon size={20} />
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
            <IconLeave size={18} />
            <span>Sign out</span>
          </SignOutButton>
        </div>
      </aside>
      <NotificationWatcher />
      <div className="main" id="content">{children}</div>
    </div>
  );
}
