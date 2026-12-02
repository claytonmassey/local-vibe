import Link from "next/link";
import type { ReactNode } from "react";
import { Pill } from "./ui";

export function GroupCard({
  id,
  name,
  meta,
  summary,
  status,
  statusLabel,
  href,
  external,
  children,
}: {
  id: string;
  name: string;
  meta: string;
  summary: string;
  status: string;
  statusLabel: string;
  href?: string;
  external?: string | null;
  children?: ReactNode;
}) {
  return (
    <article className="group-card">
      <img src={`/group-covers/${id}`} alt="" />
      <div className="body">
        <div className="split-line">
          <h2>{href ? <Link href={href}>{name}</Link> : name}</h2>
          <Pill status={status}>{statusLabel}</Pill>
        </div>
        <p className="meta">{meta}</p>
        {summary ? <p className="summary">{summary}</p> : null}
        {external ? <a href={external}>Open on Facebook</a> : null}
        {children}
      </div>
    </article>
  );
}
