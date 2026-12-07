const ORDER = ["ambiguous", "rejected", "missing", "accepted", "already-linked"];
const TITLES = {
  ambiguous: "Needs a person: more than one finished record",
  rejected: "Not ready: found in ingest but not finished",
  missing: "Not in ingest",
  accepted: "Verified and linked",
  "already-linked": "Already linked before this run",
};

export function toMarkdown(plan, { dryRun, generatedAt = new Date() } = {}) {
  const s = plan.summary;
  const lines = [
    "# Reconciliation run",
    "",
    `${generatedAt.toISOString().slice(0, 16).replace("T", " ")} UTC | ${dryRun ? "**Dry run: nothing was written**" : "**Applied**"}`,
    "",
    "| Checked | Verified | Not ready | Ambiguous | Not in ingest | Already linked |",
    "| --- | --- | --- | --- | --- | --- |",
    `| ${s.total} | ${s.accepted} | ${s.rejected} | ${s.ambiguous} | ${s.missing} | ${s["already-linked"]} |`,
    "",
  ];
  for (const outcome of ORDER) {
    const rows = plan.decisions.filter((d) => d.outcome === outcome);
    if (rows.length === 0 || outcome === "already-linked") continue;
    lines.push(`## ${TITLES[outcome]} (${rows.length})`, "", "| Show | Episode | Asset | Locale | Ingest records |", "| --- | --- | --- | --- | --- |");
    for (const { requirement: r, candidates } of rows) {
      const found = candidates.map((c) => `${c.id} ${c.status}`).join(", ") || "none";
      lines.push(`| ${r.show} | ${r.episodeCode} | ${r.assetClass} | ${r.locale} | ${found} |`);
    }
    lines.push("");
  }
  return lines.join("\n");
}
