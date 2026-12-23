import type { GroupMemberDto } from "@marketmap/contracts";

export function GroupFact({
  icon,
  label,
  value,
}: {
  icon: "members" | "place" | "privacy" | "post";
  label: string;
  value: string;
}) {
  return (
    <div className="group-fact">
      <FactIcon name={icon} />
      <div>
        <p className="meta">{label}</p>
        <strong>{value}</strong>
      </div>
    </div>
  );
}

export function GroupMembers({ members, facebookCount }: { members: GroupMemberDto[]; facebookCount: string }) {
  return (
    <section className="group-panel">
      <div className="group-panel-head">
        <MembersArt />
        <div>
          <h2>Members</h2>
          <p className="meta">{facebookCount} on Facebook. The list below is businesses that joined in Posternia.</p>
        </div>
      </div>
      {members.length === 0 ? (
        <div className="group-members-empty">
          <EmptyMembersArt />
          <p>No businesses have joined this group in Posternia yet.</p>
        </div>
      ) : (
        <ul className="group-members">
          {members.map((member) => (
            <li key={member.id}>
              <span className="group-avatar" aria-hidden="true">{initials(member.name)}</span>
              <div>
                <strong>{member.name}{member.you ? " · You" : ""}</strong>
                <p className="meta">{[member.town, member.category].filter(Boolean).join(" · ") || "Local business"}</p>
                {member.fixture ? <p className="meta">Fixture listing · demonstration data</p> : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function RulesArt() {
  return (
    <svg className="group-art" viewBox="0 0 72 72" aria-hidden="true">
      <rect x="10" y="8" width="44" height="56" rx="8" fill="#fbf7f1" stroke="#1e4a37" strokeWidth="2" />
      <path d="M20 24h24M20 34h24M20 44h16" stroke="#5d6840" strokeWidth="2" strokeLinecap="round" />
      <circle cx="52" cy="50" r="12" fill="#1e4a37" />
      <path d="M47 50.5 50.5 54 58 46" fill="none" stroke="#f3ecdf" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function PostArt() {
  return (
    <svg className="group-art" viewBox="0 0 72 72" aria-hidden="true">
      <rect x="10" y="14" width="52" height="46" rx="10" fill="#1e4a37" />
      <path d="M10 26h52" stroke="#e7d7b2" strokeWidth="2" />
      <rect x="20" y="8" width="6" height="12" rx="2" fill="#a67c3d" />
      <rect x="46" y="8" width="6" height="12" rx="2" fill="#a67c3d" />
      <circle cx="26" cy="40" r="3.2" fill="#f3ecdf" />
      <circle cx="36" cy="40" r="3.2" fill="#e7d7b2" />
      <circle cx="46" cy="40" r="3.2" fill="#f3ecdf" />
      <path d="M22 52h28" stroke="#e7d7b2" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function MembersArt() {
  return (
    <svg className="group-art" viewBox="0 0 72 72" aria-hidden="true">
      <circle cx="28" cy="26" r="10" fill="#1e4a37" />
      <circle cx="46" cy="28" r="8" fill="#5d6840" />
      <path d="M12 56c2-12 10-18 16-18s14 6 16 18" fill="#1e4a37" />
      <path d="M38 56c1.5-9 7-14 12-14 6 0 11 5 12 14" fill="#5d6840" />
    </svg>
  );
}

function EmptyMembersArt() {
  return (
    <svg viewBox="0 0 88 64" aria-hidden="true">
      <circle cx="32" cy="24" r="10" fill="#d7e4dc" />
      <circle cx="54" cy="26" r="8" fill="#e7dfd0" />
      <path d="M16 54c2-12 10-18 16-18s14 6 16 18" fill="#d7e4dc" />
      <path d="M46 54c1.5-9 7-14 12-14 6 0 11 5 12 14" fill="#e7dfd0" />
    </svg>
  );
}

function FactIcon({ name }: { name: "members" | "place" | "privacy" | "post" }) {
  if (name === "members") {
    return (
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="16" cy="15" r="6" fill="#1e4a37" />
        <circle cx="26" cy="16" r="5" fill="#5d6840" />
        <path d="M6 32c1.5-7 6-10 10-10s8.5 3 10 10" fill="#1e4a37" />
        <path d="M22 32c1-5 4-8 7-8s6 3 7 8" fill="#5d6840" />
      </svg>
    );
  }
  if (name === "place") {
    return (
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <path d="M20 34s10-9.2 10-16a10 10 0 1 0-20 0c0 6.8 10 16 10 16Z" fill="#1e4a37" />
        <circle cx="20" cy="18" r="3.4" fill="#f3ecdf" />
      </svg>
    );
  }
  if (name === "privacy") {
    return (
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <rect x="10" y="18" width="20" height="14" rx="3" fill="#1e4a37" />
        <path d="M14 18v-4a6 6 0 0 1 12 0v4" fill="none" stroke="#1e4a37" strokeWidth="2.4" />
        <circle cx="20" cy="25" r="1.8" fill="#a67c3d" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true">
      <rect x="8" y="10" width="24" height="22" rx="4" fill="#1e4a37" />
      <path d="M8 16h24" stroke="#e7d7b2" strokeWidth="2" />
      <path d="M14 8v6M26 8v6" stroke="#a67c3d" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M14 24h12" stroke="#f3ecdf" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function initials(name: string) {
  return name.split(/\s+/).map((word) => word.replace(/[^A-Za-z]/g, "")[0] ?? "").filter(Boolean).slice(0, 2).join("").toUpperCase() || "PL";
}
