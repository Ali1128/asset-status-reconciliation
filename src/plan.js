import { classify, indexIngest } from "./match.js";

/**
 * Compare every unlinked requirement with ingest and decide what, if anything, to write.
 *
 * Rules that keep the tracker safe:
 *  - only a field that is currently unchecked is ever considered
 *  - only an "accepted" outcome produces a write
 *  - a write only ever sets a checkbox to true; nothing is unchecked or cleared
 *  - running it twice produces no second write (already-linked rows are skipped)
 */
export function buildPlan(requirements, ingestRecords) {
  const index = indexIngest(ingestRecords);
  const decisions = [];
  const updates = [];

  for (const requirement of requirements) {
    if (requirement.linked) {
      decisions.push({ requirement, outcome: "already-linked", reason: "Tracker field is already checked.", candidates: [] });
      continue;
    }
    const decision = { requirement, ...classify(requirement, index) };
    decisions.push(decision);
    if (decision.outcome === "accepted") {
      updates.push({
        requirementId: requirement.id,
        field: requirement.field ?? `${requirement.assetClass} linked`,
        value: true,
        evidenceId: decision.evidence.id,
        evidenceFile: decision.evidence.filename,
      });
    }
  }
  return { decisions, updates, summary: summarize(decisions) };
}

export function summarize(decisions) {
  const counts = { accepted: 0, rejected: 0, ambiguous: 0, missing: 0, "already-linked": 0 };
  for (const decision of decisions) counts[decision.outcome] += 1;
  return { total: decisions.length, ...counts };
}

/** Apply a plan through a tracker adapter. Returns what was actually written. */
export async function applyPlan(plan, tracker, { dryRun = true } = {}) {
  if (dryRun || plan.updates.length === 0) return { written: 0, dryRun };
  const written = await tracker.markLinked(plan.updates);
  return { written, dryRun: false };
}
