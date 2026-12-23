export function Logo({ tone = "ink" }: { tone?: "ink" | "paper" }) {
  const door = tone === "paper" ? "#111111" : "#ffffff";
  const knob = tone === "paper" ? "#ffffff" : "#111111";
  return (
    <span className={`brand ${tone === "paper" ? "paper" : ""}`} role="img" aria-label="Posternia">
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <rect width="64" height="64" rx="16" fill="currentColor" />
        <path d="M22 52V31.5a10 10 0 0 1 20 0V52H22Z" fill={door} />
        <circle cx="37.2" cy="40.2" r="2.15" fill={knob} />
      </svg>
      <span className="brand-name">Posternia</span>
    </span>
  );
}
