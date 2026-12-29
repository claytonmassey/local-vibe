"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { GroupAdminDto } from "@marketmap/contracts";
import { GroupDetailsForm } from "@/components/actions";
import { RemoveGroup } from "@/components/publisher";

const TABS = [
  { id: "you", label: "You" },
  { id: "place", label: "Place" },
  { id: "rules", label: "Rules" },
  { id: "settings", label: "Settings" },
] as const;

type SettingsTab = (typeof TABS)[number]["id"];

type ListingProps = {
  groupId: string;
  name: string;
  city: string;
  cities?: string[];
  details: {
    county: string;
    region: string;
    zips: string;
    memberCount: string;
    category: string;
    audience: string;
    promotion: string;
    postingDays: string;
    postingFrequency: string;
    approvalRequired: string;
    privacy: string;
    rules: string;
    notes: string;
  };
};

export function GroupSettingsTabs({
  canEdit,
  canManageAdmins,
  canRemove,
  you,
  listing,
  admins,
}: {
  canEdit: boolean;
  canManageAdmins: boolean;
  canRemove: boolean;
  you: ReactNode;
  listing: ListingProps;
  admins: GroupAdminDto[];
}) {
  const [tab, setTab] = useState<SettingsTab>("you");
  const showSettings = canManageAdmins || canRemove;
  const tabs = TABS.filter((item) => {
    if (item.id === "you") return true;
    if (item.id === "settings") return showSettings;
    return canEdit;
  });
  const listingOpen = tab === "place" || tab === "rules";
  return (
    <div className="stack" style={{ gap: 18 }}>
      {tabs.length > 1 ? (
        <div className="profile-tabs" role="tablist" aria-label="Group settings">
          {tabs.map((item) => (
            <button key={item.id} type="button" role="tab" aria-selected={tab === item.id} className={tab === item.id ? "on" : undefined} onClick={() => setTab(item.id)}>
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
      <div hidden={tab !== "you"}>{you}</div>
      {canEdit ? (
        <section className="group-panel group-edit" hidden={!listingOpen}>
          <h2>{tab === "rules" ? "Rules" : "Place"}</h2>
          <p className="meta">{tab === "rules" ? "Record when this group allows a business post." : "Name the group and the towns it serves."}</p>
          <GroupDetailsForm {...listing} section={tab === "rules" ? "rules" : "place"} />
        </section>
      ) : null}
      {showSettings ? (
        <section className="group-panel" hidden={tab !== "settings"}>
          <h2>Settings</h2>
          <p className="meta">Add other Posternia users as admins of this group. Admins can edit the listing and remove it.</p>
          {canManageAdmins ? <GroupAdminManager groupId={listing.groupId} admins={admins} /> : null}
          {canRemove ? (
            <div className="stack" style={{ marginTop: 18 }}>
              <h3>Remove group</h3>
              <p className="meta">Take this listing out of Posternia. Follows and planned posts for this group are cleared.</p>
              <RemoveGroup id={listing.groupId} name={listing.name} />
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}

function GroupAdminManager({ groupId, admins }: { groupId: string; admins: GroupAdminDto[] }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function add() {
    setPending(true);
    setError(null);
    try {
      const response = await fetch(`/api/v1/groups/${groupId}/admins`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const payload = await response.json().catch(() => null) as { message?: string } | null;
      if (!response.ok) throw new Error(payload?.message || "Could not add that admin.");
      setEmail("");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add that admin.");
    } finally {
      setPending(false);
    }
  }

  async function remove(userId: string) {
    setRemoving(userId);
    setError(null);
    try {
      const response = await fetch(`/api/v1/groups/${groupId}/admins/${userId}`, { method: "DELETE" });
      const payload = await response.json().catch(() => null) as { message?: string } | null;
      if (!response.ok) throw new Error(payload?.message || "Could not remove that admin.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove that admin.");
    } finally {
      setRemoving(null);
    }
  }

  return (
    <div className="admin-panel">
      <div className="person-list">
        {admins.length === 0 ? <p className="meta">No admins are listed for this group yet.</p> : null}
        {admins.map((person) => (
          <div key={person.id} className="person-row">
            <span className="person-mark" aria-hidden="true">{person.name.trim().charAt(0).toUpperCase() || "?"}</span>
            <div>
              <strong>{person.name}</strong>
              <p className="meta">{person.email}</p>
            </div>
            <span className={person.owner ? "pill allowed" : "pill neutral"}>{person.owner ? "Owner" : "Admin"}</span>
            {person.owner ? <span /> : (
              <button type="button" className="btn ghost small" disabled={removing === person.id} onClick={() => void remove(person.id)}>
                {removing === person.id ? "Removing…" : "Remove"}
              </button>
            )}
          </div>
        ))}
      </div>
      <div className="admin-add">
        <h3>Add admins</h3>
        <label className="field">
          <span>Account email</span>
          <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@example.com" />
        </label>
        <button type="button" className="btn primary" disabled={pending || !email.trim()} onClick={() => void add()}>
          {pending ? "Adding…" : "Add admin"}
        </button>
        {error ? <p className="error" role="alert">{error}</p> : null}
      </div>
    </div>
  );
}
