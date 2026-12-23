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

export function GroupRule({
  icon,
  label,
  value,
}: {
  icon: "zip" | "category" | "community" | "frequency" | "approval" | "checked";
  label: string;
  value: string;
}) {
  return (
    <div className="group-rule">
      <RuleIcon name={icon} />
      <div>
        <p className="meta">{label}</p>
        <strong>{value}</strong>
      </div>
    </div>
  );
}

export function RulesArt() {
  return (
    <svg className="group-art" viewBox="0 0 72 72" aria-hidden="true">
      <rect x="10" y="8" width="44" height="56" rx="8" fill="#ffffff" stroke="#111111" strokeWidth="2" />
      <path d="M20 24h24M20 34h24M20 44h16" stroke="#525252" strokeWidth="2" strokeLinecap="round" />
      <circle cx="52" cy="50" r="12" fill="#111111" />
      <path d="M47 50.5 50.5 54 58 46" fill="none" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function PostArt() {
  return (
    <svg className="group-art" viewBox="0 0 72 72" aria-hidden="true">
      <rect x="10" y="14" width="52" height="46" rx="10" fill="#111111" />
      <path d="M10 26h52" stroke="#e5e5e5" strokeWidth="2" />
      <rect x="20" y="8" width="6" height="12" rx="2" fill="#525252" />
      <rect x="46" y="8" width="6" height="12" rx="2" fill="#525252" />
      <circle cx="26" cy="40" r="3.2" fill="#ffffff" />
      <circle cx="36" cy="40" r="3.2" fill="#e5e5e5" />
      <circle cx="46" cy="40" r="3.2" fill="#ffffff" />
      <path d="M22 52h28" stroke="#e5e5e5" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function MembersArt() {
  return (
    <svg className="group-art" viewBox="0 0 72 72" aria-hidden="true">
      <circle cx="28" cy="26" r="10" fill="#111111" />
      <circle cx="46" cy="28" r="8" fill="#525252" />
      <path d="M12 56c2-12 10-18 16-18s14 6 16 18" fill="#111111" />
      <path d="M38 56c1.5-9 7-14 12-14 6 0 11 5 12 14" fill="#525252" />
    </svg>
  );
}

function EmptyMembersArt() {
  return (
    <svg viewBox="0 0 88 64" aria-hidden="true">
      <circle cx="32" cy="24" r="10" fill="#e5e5e5" />
      <circle cx="54" cy="26" r="8" fill="#d4d4d4" />
      <path d="M16 54c2-12 10-18 16-18s14 6 16 18" fill="#e5e5e5" />
      <path d="M46 54c1.5-9 7-14 12-14 6 0 11 5 12 14" fill="#d4d4d4" />
    </svg>
  );
}

function RuleIcon({ name }: { name: "zip" | "category" | "community" | "frequency" | "approval" | "checked" }) {
  if (name === "zip") {
    return (
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <path d="M20 34s10-9.2 10-16a10 10 0 1 0-20 0c0 6.8 10 16 10 16Z" fill="#111111" />
        <circle cx="20" cy="18" r="3.4" fill="#ffffff" />
      </svg>
    );
  }
  if (name === "category") {
    return (
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <path d="M8 16.5 11 9h18l3 7.5" fill="none" stroke="#111111" strokeWidth="2.2" strokeLinejoin="round" />
        <rect x="8" y="16.5" width="24" height="14.5" rx="3" fill="#111111" />
        <rect x="16" y="22" width="8" height="9" rx="1.5" fill="#ffffff" />
      </svg>
    );
  }
  if (name === "community") {
    return (
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="16" cy="15" r="6" fill="#111111" />
        <circle cx="26" cy="16" r="5" fill="#525252" />
        <path d="M6 32c1.5-7 6-10 10-10s8.5 3 10 10" fill="#111111" />
        <path d="M22 32c1-5 4-8 7-8s6 3 7 8" fill="#525252" />
      </svg>
    );
  }
  if (name === "frequency") {
    return (
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="20" cy="21" r="11" fill="none" stroke="#111111" strokeWidth="2.4" />
        <path d="M20 15v6.5l4.5 2.5" fill="none" stroke="#111111" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M14 9.5h12" stroke="#525252" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    );
  }
  if (name === "approval") {
    return (
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="20" cy="20" r="12" fill="#111111" />
        <path d="M14.5 20.4 18.2 24 26 16.5" fill="none" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true">
      <rect x="8" y="10" width="24" height="22" rx="4" fill="#111111" />
      <path d="M8 16h24" stroke="#e5e5e5" strokeWidth="2" />
      <path d="M14 8v6M26 8v6" stroke="#525252" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M14 24h12" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function FactIcon({ name }: { name: "members" | "place" | "privacy" | "post" }) {
  if (name === "members") {
    return (
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="16" cy="15" r="6" fill="#111111" />
        <circle cx="26" cy="16" r="5" fill="#525252" />
        <path d="M6 32c1.5-7 6-10 10-10s8.5 3 10 10" fill="#111111" />
        <path d="M22 32c1-5 4-8 7-8s6 3 7 8" fill="#525252" />
      </svg>
    );
  }
  if (name === "place") {
    return (
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <path d="M20 34s10-9.2 10-16a10 10 0 1 0-20 0c0 6.8 10 16 10 16Z" fill="#111111" />
        <circle cx="20" cy="18" r="3.4" fill="#ffffff" />
      </svg>
    );
  }
  if (name === "privacy") {
    return (
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <rect x="10" y="18" width="20" height="14" rx="3" fill="#111111" />
        <path d="M14 18v-4a6 6 0 0 1 12 0v4" fill="none" stroke="#111111" strokeWidth="2.4" />
        <circle cx="20" cy="25" r="1.8" fill="#525252" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true">
      <rect x="8" y="10" width="24" height="22" rx="4" fill="#111111" />
      <path d="M8 16h24" stroke="#e5e5e5" strokeWidth="2" />
      <path d="M14 8v6M26 8v6" stroke="#525252" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M14 24h12" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function initials(name: string) {
  return name.split(/\s+/).map((word) => word.replace(/[^A-Za-z]/g, "")[0] ?? "").filter(Boolean).slice(0, 2).join("").toUpperCase() || "PL";
}
