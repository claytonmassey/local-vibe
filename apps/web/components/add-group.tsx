"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChoiceRow, CoverageTowns, DayChips, FREQUENCIES } from "@/components/group-fields";
import { IconPlus } from "@/components/icons";
import { TownSearch } from "@/components/town-search";

const groupLink = /(?:facebook|fb)\.com\/groups\/[^/?#\s]+/i;
const SAMPLE_CSV = `Group Name,Facebook Group URL,City,County,Region,ZIP Code(s) Served,Member Count,Business Category,Community / Audience Type,Promotion Allowed?,Allowed Posting Days,Posting Frequency,Approval Required?,Rules Summary,Group Privacy,Research Source / Notes
Magnolia Makers,https://www.facebook.com/groups/magnolia-makers,Magnolia,Montgomery,North Houston,"77354, 77355",1200,Handmade goods,Local makers,Conditional,"Monday, Wednesday",Two posts a week,Yes,Share one business post on allowed days.,Private,Ask an admin before the first post.`;

const STEPS = [
  { id: "link", label: "Link", hint: "Paste the Facebook group." },
  { id: "place", label: "Place", hint: "Name the group, set a coverage radius, and add the towns it serves." },
  { id: "area", label: "Area", hint: "County, region, ZIP codes, and who the group is for." },
  { id: "rules", label: "Rules", hint: "When posting is allowed." },
  { id: "review", label: "Review", hint: "Check the details, then add it." },
] as const;

type Details = {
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

const emptyDetails: Details = {
  county: "",
  region: "",
  zips: "",
  memberCount: "",
  category: "",
  audience: "",
  promotion: "",
  postingDays: "",
  postingFrequency: "",
  approvalRequired: "",
  privacy: "",
  rules: "",
  notes: "",
};

async function send(path: string, init?: RequestInit) {
  const response = await fetch(path, {
    ...init,
    credentials: "same-origin",
    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error?.message || "Try again.");
  return data;
}

export function AddGroupForm({ label }: { label?: string }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const filled = useRef({ name: "", city: "", note: "" });
  const request = useRef(0);
  const [path, setPath] = useState<"choose" | "csv" | "steps">("choose");
  const [step, setStep] = useState(0);
  const [url, setUrl] = useState("");
  const [name, setName] = useState("");
  const [towns, setTowns] = useState([""]);
  const [coverage, setCoverage] = useState("15");
  const [details, setDetails] = useState<Details>(emptyDetails);
  const [image, setImage] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [csv, setCsv] = useState("");
  const [fileName, setFileName] = useState("");
  const [preview, setPreview] = useState<{ total: number; accepted: number; issues: Array<{ row: number; message: string }> } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    const trimmed = url.trim();
    if (!groupLink.test(trimmed)) {
      setReading(false);
      setDuplicate(null);
      return;
    }
    const ticket = ++request.current;
    const timer = window.setTimeout(() => {
      void readLink(trimmed, ticket);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [url]);

  function keepOrFill(current: string, previous: string, next: string | null) {
    if (!next) return current;
    if (current === "" || current === previous) return next;
    return current;
  }

  async function readLink(value: string, ticket: number) {
    setReading(true);
    setHint(null);
    setDuplicate(null);
    try {
      const page = await send("/api/v1/groups/preview", {
        method: "POST",
        body: JSON.stringify({ url: value }),
      }) as { name: string | null; city: string | null; about: string | null; image: string | null; existing: { message: string } | null };
      if (ticket !== request.current) return;
      if (page.existing) {
        setDuplicate(page.existing.message);
        setHint(null);
        return;
      }
      const previous = filled.current;
      setName((current) => keepOrFill(current, previous.name, page.name));
      setTowns((current) => {
        const next = page.city;
        if (!next) return current;
        if (current[0] === "" || current[0] === previous.city) return [next, ...current.slice(1)];
        return current;
      });
      setDetails((current) => ({ ...current, rules: keepOrFill(current.rules, previous.note, page.about) }));
      setImage(page.image);
      filled.current = {
        name: page.name ?? previous.name,
        city: page.city ?? previous.city,
        note: page.about ?? previous.note,
      };
      if (!page.name && !page.image) {
        setHint("Type the name and town. Facebook did not share the public page.");
        return;
      }
      setHint(page.name ? "Filled what Facebook shared." : "Add the name and town yourself.");
    } catch (err) {
      if (ticket !== request.current) return;
      setHint(err instanceof Error ? err.message : "Could not read that link. You can still fill the form.");
    } finally {
      if (ticket === request.current) setReading(false);
    }
  }

  function reset() {
    request.current += 1;
    filled.current = { name: "", city: "", note: "" };
    setPath("choose");
    setStep(0);
    setUrl("");
    setName("");
    setTowns([""]);
    setCoverage("15");
    setDetails(emptyDetails);
    setImage(null);
    setHint(null);
    setDuplicate(null);
    setReading(false);
    setCsv("");
    setFileName("");
    setPreview(null);
    setError(null);
    setPending(false);
    setDone(null);
  }

  function setDetail<K extends keyof Details>(key: K, value: string) {
    setDetails((current) => ({ ...current, [key]: value }));
  }

  function canContinue() {
    if (step === 0) return groupLink.test(url.trim()) && !reading && !duplicate;
    if (step === 1) return name.trim().length >= 2 && towns.some((town) => town.trim().length >= 2);
    return true;
  }

  async function readCsv(file: File) {
    setError(null);
    setPreview(null);
    setDone(null);
    if (!file.name.toLowerCase().endsWith(".csv") && file.type !== "text/csv") {
      setError("Choose a CSV file.");
      return;
    }
    const text = await file.text();
    setCsv(text);
    setFileName(file.name);
    setPending(true);
    try {
      const result = await send("/api/v1/groups/csv", { method: "POST", body: JSON.stringify({ csv: text, commit: false }) });
      setPreview(result.preview);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read that CSV.");
    } finally {
      setPending(false);
    }
  }

  const selectedTowns = towns.map((town) => town.trim()).filter(Boolean);
  const originTown = selectedTowns[0] ?? "";

  return (
    <>
      <button type="button" className={label ? "btn primary" : "icon-btn primary"} aria-label="Add a group" onClick={() => { reset(); dialog.current?.showModal(); }}>
        {label ? label : <IconPlus />}
      </button>
      <dialog className="modal group-modal" ref={dialog} aria-labelledby="add-group-title" onClose={reset}>
        <div className="add-group">
          <header className="add-group-hero">
            <AddGroupArt />
            <div>
              <p className="eyebrow">Facebook groups</p>
              <h2 id="add-group-title" className="serif">Add a Facebook group</h2>
              <p>Add one group or a CSV. New groups stay not verified until the rules are checked.</p>
            </div>
            <button type="button" className="nav-toggle" aria-label="Close" onClick={() => dialog.current?.close()}>×</button>
          </header>

          {path === "choose" ? (
            <div className="add-group-choices">
              <button type="button" className="add-group-choice" onClick={() => setPath("csv")}>
                <CsvArt />
                <strong>Upload a CSV</strong>
                <span>Add many groups from a spreadsheet export. Include the Facebook link, name, and town.</span>
              </button>
              <button type="button" className="add-group-choice" onClick={() => setPath("steps")}>
                <StepsArt />
                <strong>Add step by step</strong>
                <span>Paste one link, then fill the place, coverage, posting rules, and notes.</span>
              </button>
            </div>
          ) : null}

          {path === "csv" ? (
            <div className="add-group-body">
              <button type="button" className="text-back" onClick={() => { setPath("choose"); setError(null); setPreview(null); setDone(null); }}>Back to choices</button>
              <label
                className="csv-drop"
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault();
                  const file = event.dataTransfer.files[0];
                  if (file) void readCsv(file);
                }}
              >
                <CsvArt />
                <strong>{fileName || "Drop a CSV here, or choose a file"}</strong>
                <span>Group Name and Facebook Group URL are required. Town, county, ZIP codes, posting days, and rules can come along too.</span>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void readCsv(file);
                  }}
                />
              </label>
              <p className="meta">
                Need a starting file?{" "}
                <a
                  href={`data:text/csv;charset=utf-8,${encodeURIComponent(SAMPLE_CSV)}`}
                  download="posternia-groups.csv"
                >
                  Download a sample CSV
                </a>
              </p>
              {preview ? (
                <div className="csv-preview">
                  <p><strong>{preview.accepted}</strong> of {preview.total} rows are ready to add.</p>
                  {preview.issues.length ? (
                    <ul>
                      {preview.issues.slice(0, 8).map((issue) => (
                        <li key={`${issue.row}-${issue.message}`}>Row {issue.row}: {issue.message}</li>
                      ))}
                    </ul>
                  ) : <p className="meta">No row issues found.</p>}
                </div>
              ) : null}
              {done ? <p className="notice info">{done}</p> : null}
              {error ? <p className="error" role="alert">{error}</p> : null}
              <div className="add-group-actions">
                <button
                  type="button"
                  className="btn primary"
                  disabled={pending || !csv || !preview || preview.accepted === 0}
                  onClick={async () => {
                    setPending(true);
                    setError(null);
                    try {
                      const result = await send("/api/v1/groups/csv", { method: "POST", body: JSON.stringify({ csv, commit: true }) });
                      setDone(`Added ${result.inserted} ${result.inserted === 1 ? "group" : "groups"}${result.existing ? `. ${result.existing} already listed.` : "."}`);
                      router.refresh();
                    } catch (err) {
                      setError(err instanceof Error ? err.message : "Could not import that CSV.");
                    } finally {
                      setPending(false);
                    }
                  }}
                >
                  {pending ? "Adding…" : "Add these groups"}
                </button>
              </div>
            </div>
          ) : null}

          {path === "steps" ? (
            <form
              className="add-group-body"
              onSubmit={async (event) => {
                event.preventDefault();
                if (step < STEPS.length - 1) {
                  if (!canContinue()) {
                    setError(step === 0 ? (duplicate || (reading ? "Checking that group…" : "Paste a facebook.com/groups link.")) : "Enter the group name and at least one town.");
                    return;
                  }
                  setError(null);
                  setStep((current) => current + 1);
                  return;
                }
                setPending(true);
                setError(null);
                try {
                  await send("/api/v1/groups", {
                    method: "POST",
                    body: JSON.stringify({ name, url, city: towns.find((town) => town.trim()) ?? "", cities: towns.map((town) => town.trim()).filter(Boolean), note: details.rules, image: image ?? "", ...details }),
                  });
                  dialog.current?.close();
                  router.refresh();
                } catch (err) {
                  setError(err instanceof Error ? err.message : "Try again.");
                } finally {
                  setPending(false);
                }
              }}
            >
              <div className="add-group-scroll">
              <button type="button" className="text-back" onClick={() => { setPath("choose"); setStep(0); setError(null); }}>Back to choices</button>
              <ol className="add-group-steps">
                {STEPS.map((item, index) => (
                  <li key={item.id} className={index === step ? "on" : index < step ? "done" : ""}>
                    <span>{index + 1}</span>
                    {item.label}
                  </li>
                ))}
              </ol>
              <p className="meta">{STEPS[step].hint}</p>

              {step === 0 ? (
                <label className="field">
                  <span>Facebook link</span>
                  <input
                    name="url"
                    required
                    value={url}
                    autoCapitalize="off"
                    autoCorrect="off"
                    spellCheck={false}
                    placeholder="https://www.facebook.com/groups/…"
                    onChange={(event) => { setUrl(event.target.value); setDuplicate(null); setError(null); }}
                  />
                </label>
              ) : null}
              {step === 0 && reading ? <p className="meta">Checking that group…</p> : null}
              {step === 0 && duplicate ? <p className="error" role="alert">{duplicate}</p> : null}
              {step === 0 && hint ? <p className="meta">{hint}</p> : null}

              {step === 1 ? (
                <div className="add-group-place">
                  <label className="field"><span>Group name</span><input required minLength={2} value={name} placeholder="Magnolia Makers" onChange={(event) => setName(event.target.value)} /></label>
                  <TownFields towns={towns} onChange={setTowns} />
                  <CoverageTowns
                    towns={towns}
                    coverage={coverage}
                    onCoverage={setCoverage}
                    onAddTown={(town) => setTowns((current) => [...current.filter((item) => item.trim()), town])}
                  />
                </div>
              ) : null}

              {step === 2 ? (
                <div className="form-grid two">
                  <label className="field"><span>County</span><input value={details.county} placeholder="Montgomery" onChange={(event) => setDetail("county", event.target.value)} /></label>
                  <label className="field"><span>Region</span><input value={details.region} placeholder="North Houston" onChange={(event) => setDetail("region", event.target.value)} /></label>
                  <label className="field"><span>ZIP codes</span><input value={details.zips} placeholder="77354, 77355" onChange={(event) => setDetail("zips", event.target.value)} /></label>
                  <label className="field"><span>Member count</span><input value={details.memberCount} inputMode="numeric" placeholder="1200" onChange={(event) => setDetail("memberCount", event.target.value)} /></label>
                  <label className="field"><span>Business category</span><input value={details.category} placeholder="Handmade goods" onChange={(event) => setDetail("category", event.target.value)} /></label>
                  <label className="field"><span>Community / audience</span><input value={details.audience} placeholder="Local makers" onChange={(event) => setDetail("audience", event.target.value)} /></label>
                </div>
              ) : null}

              {step === 3 ? (
                <div className="add-group-rules">
                  <ChoiceRow label="Promotion allowed" value={details.promotion} options={[["", "Unknown"], ["yes", "Yes"], ["conditional", "Conditional"], ["no", "No"]]} onChange={(value) => setDetail("promotion", value)} />
                  <DayChips value={details.postingDays} onChange={(value) => setDetail("postingDays", value)} />
                  <ChoiceRow label="Posting frequency" value={FREQUENCIES.includes(details.postingFrequency) ? details.postingFrequency : ""} options={[["", "Unknown"], ...FREQUENCIES.map((item) => [item, item] as [string, string])]} onChange={(value) => setDetail("postingFrequency", value)} />
                  {details.postingFrequency && !FREQUENCIES.includes(details.postingFrequency) ? <label className="field"><span>Posting frequency</span><input value={details.postingFrequency} onChange={(event) => setDetail("postingFrequency", event.target.value)} /></label> : null}
                  <ChoiceRow label="Approval required" value={details.approvalRequired} options={[["", "Unknown"], ["yes", "Yes"], ["no", "No"]]} onChange={(value) => setDetail("approvalRequired", value)} />
                  <ChoiceRow label="Privacy" value={details.privacy} options={[["", "Unknown"], ["public", "Public"], ["private", "Private"]]} onChange={(value) => setDetail("privacy", value)} />
                  <label className="field"><span>Rules summary</span><textarea value={details.rules} placeholder="What the group allows" onChange={(event) => setDetail("rules", event.target.value)} /></label>
                  <label className="field"><span>Research notes</span><textarea value={details.notes} placeholder="Anything a reviewer should know" onChange={(event) => setDetail("notes", event.target.value)} /></label>
                </div>
              ) : null}

              {step === 4 ? (
                <div className="add-group-review">
                  <ReviewArt />
                  <dl>
                    <div><dt>Group</dt><dd>{name || "—"}</dd></div>
                    <div><dt>Towns</dt><dd>{selectedTowns.join(" · ") || "—"}</dd></div>
                    <div><dt>Coverage</dt><dd>{originTown ? `Within ${coverage} miles of ${originTown}` : "Not added yet"}</dd></div>
                    <div><dt>Link</dt><dd>{url || "—"}</dd></div>
                    <div><dt>Area</dt><dd>{[details.county, details.region, details.zips].filter(Boolean).join(" · ") || "Not added yet"}</dd></div>
                    <div><dt>Posting</dt><dd>{[details.postingDays, details.postingFrequency].filter(Boolean).join(" · ") || "Not added yet"}</dd></div>
                    <div><dt>Rules</dt><dd>{details.rules || "Not added yet"}</dd></div>
                  </dl>
                </div>
              ) : null}

              {error ? <p className="error" role="alert">{error}</p> : null}
              </div>
              <div className="add-group-actions">
                {step > 0 ? <button type="button" className="btn ghost" onClick={() => { setError(null); setStep((current) => current - 1); }}>Back</button> : null}
                <button className="btn primary" disabled={pending || (step === 0 && (reading || Boolean(duplicate)))}>{step === STEPS.length - 1 ? (pending ? "Adding…" : "Add group") : "Continue"}</button>
              </div>
            </form>
          ) : null}
        </div>
      </dialog>
    </>
  );
}

function TownFields({ towns, onChange }: { towns: string[]; onChange: (towns: string[]) => void }) {
  const selected = towns.map((town) => town.trim()).filter(Boolean);
  return (
    <div className="town-list">
      {selected.length ? (
        <div className="groups-nearby-list">
          {selected.map((town) => (
            <button key={town} type="button" className="groups-nearby-chip on" onClick={() => {
              const next = towns.filter((item) => item.trim() && item.trim() !== town);
              onChange(next.length ? next : [""]);
            }}>
              {town}
              <span>Remove</span>
            </button>
          ))}
        </div>
      ) : null}
      {towns.map((town, index) => (
        town.trim() ? null : (
          <div className="town-row" key={index}>
            <TownSearch
              label={selected.length ? "Add a town" : "Town"}
              value={town}
              required={selected.length === 0}
              placeholder={selected.length ? "Search another town" : "Search a town"}
              onChange={(value) => onChange(towns.map((item, itemIndex) => itemIndex === index ? value : item))}
            />
          </div>
        )
      ))}
      {selected.length > 0 && selected.length < 12 && towns.every((town) => town.trim()) ? (
        <button type="button" className="btn ghost" onClick={() => onChange([...towns.filter((town) => town.trim()), ""])}>Add another town</button>
      ) : null}
    </div>
  );
}

function AddGroupArt() {
  return (
    <svg className="add-group-mark" viewBox="0 0 88 88" aria-hidden="true">
      <rect x="6" y="10" width="76" height="68" rx="16" fill="#111111" />
      <path d="M28 70V42a16 16 0 0 1 32 0v28H28Z" fill="#ffffff" />
      <circle cx="52" cy="52" r="2.4" fill="#525252" />
      <circle cx="68" cy="24" r="8" fill="#e5e5e5" />
      <path d="M65 24h6M68 21v6" stroke="#111111" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function CsvArt() {
  return (
    <svg viewBox="0 0 72 72" aria-hidden="true">
      <rect x="14" y="8" width="36" height="48" rx="6" fill="#ffffff" stroke="#111111" strokeWidth="2" />
      <path d="M22 22h20M22 30h20M22 38h14" stroke="#525252" strokeWidth="2" strokeLinecap="round" />
      <rect x="34" y="28" width="24" height="28" rx="6" fill="#111111" />
      <path d="M46 36v12M40 42h12" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

function StepsArt() {
  return (
    <svg viewBox="0 0 72 72" aria-hidden="true">
      <circle cx="18" cy="20" r="8" fill="#111111" />
      <circle cx="36" cy="36" r="8" fill="#525252" />
      <circle cx="54" cy="52" r="8" fill="#525252" />
      <path d="M24 24 30 30M42 42l6 6" stroke="#111111" strokeWidth="2" strokeLinecap="round" />
      <path d="M15 20h6M18 17v6" stroke="#ffffff" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function ReviewArt() {
  return (
    <svg viewBox="0 0 120 88" aria-hidden="true">
      <rect x="8" y="14" width="70" height="60" rx="12" fill="#f4f4f5" />
      <rect x="42" y="8" width="70" height="60" rx="12" fill="#111111" />
      <path d="M58 40h38M58 50h26" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" />
      <circle cx="96" cy="28" r="7" fill="#525252" />
    </svg>
  );
}
