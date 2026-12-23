import Link from "next/link";
import type { ReactNode } from "react";
import { IconFacebook, IconGear } from "./icons";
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
  fixture,
  note,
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
  fixture?: boolean;
  note?: string | null;
  children?: ReactNode;
}) {
  return (
    <article className="group-card">
      {href ? (
        <Link className="group-card-cover" href={href} aria-label={name}>
          <img src={`/group-covers/${id}`} alt="" />
        </Link>
      ) : (
        <div className="group-card-cover">
          <img src={`/group-covers/${id}`} alt="" />
        </div>
      )}
      <div className="body">
        <div className="group-card-head">
          <h2>{href ? <Link href={href}>{name}</Link> : name}</h2>
          <Pill status={status}>{statusLabel}</Pill>
        </div>
        <p className="meta">{meta}</p>
        {summary ? <p className="summary">{summary}</p> : null}
        {note ? <p className="meta">{note}</p> : null}
        {fixture ? <p className="meta">Fixture listing · demonstration data</p> : null}
        {external || children ? (
          <div className="group-card-actions">
            {children}
            {external ? <a className="btn ghost" href={external} target="_blank" rel="noreferrer"><IconFacebook size={16} />Facebook</a> : null}
          </div>
        ) : null}
      </div>
    </article>
  );
}
