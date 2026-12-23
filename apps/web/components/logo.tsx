export function Logo({ tone = "ink" }: { tone?: "ink" | "paper" }) {
  const door = tone === "paper" ? "#1e4a37" : "#f3ecdf";
  return (
    <span className={`brand ${tone === "paper" ? "paper" : ""}`} role="img" aria-label="Posternia">
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <rect x="4" y="6" width="40" height="36" rx="6" fill="currentColor" />
        <path d="M16 40V26a8 8 0 0 1 16 0v14H16Z" fill={door} />
        <circle cx="29" cy="31" r="1.7" fill="#a67c3d" />
      </svg>
      <span className="brand-name"><b>Postern</b><span>ia</span></span>
    </span>
  );
}
