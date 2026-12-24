import Link from "next/link";
import type { ReactNode } from "react";
import { IconChevron, IconFacebook } from "./icons";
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
  const showActions = Boolean(children || external);
  const avatar = <img src={`/group-covers/${id}?avatar=1`} alt="" />;
  const card = (
    <>
      <div className="group-card-top">
        {href && showActions ? (
          <Link className="group-card-avatar" href={href} aria-label={name}>{avatar}</Link>
        ) : (
          <div className="group-card-avatar">{avatar}</div>
        )}
        <div className="group-card-head">
          <h2>{href && showActions ? <Link href={href}>{name}</Link> : name}</h2>
          <Pill status={status}>{statusLabel}</Pill>
        </div>
        {href && !showActions ? <span className="group-card-chev" aria-hidden="true"><IconChevron size={18} /></span> : null}
      </div>
      <div className="group-card-copy">
        <p className="meta">{meta}</p>
        {summary ? <p className="summary">{summary}</p> : null}
        {note ? <p className="meta">{note}</p> : null}
        {fixture ? <p className="meta">Fixture listing · demonstration data</p> : null}
      </div>
      {showActions ? (
        <div className="group-card-actions">
          {children}
          {external ? <a className="btn ghost" href={external} target="_blank" rel="noreferrer"><IconFacebook size={16} />Facebook</a> : null}
        </div>
      ) : null}
    </>
  );
  if (href && !showActions) return <Link className="group-card" href={href}>{card}</Link>;
  return <article className={showActions ? "group-card has-actions" : "group-card"}>{card}</article>;
}
