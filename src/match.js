// Deterministic matching: a requirement is satisfied only by exactly one completed ingest record.
//
// Outcomes
//   accepted   one candidate, and it finished ingest (status DONE)
//   rejected   candidates exist, but none has finished (delivered, processing or failed)
//   ambiguous  more than one finished candidate; a person has to pick
//   missing    nothing in ingest matches this requirement at all

export const COMPLETE = "DONE";

const norm = (value) => String(value ?? "").trim().toUpperCase();
const normLocale = (value) => norm(value).replace("_", "-");

/** The identity a requirement and an ingest record must share. */
export function matchKey({ episodeCode, assetClass, locale }) {
  return [norm(episodeCode), norm(assetClass), normLocale(locale)].join("|");
}

/** Group ingest records by match key once, so each requirement is a single lookup. */
export function indexIngest(records) {
  const index = new Map();
  for (const record of records) {
    const key = matchKey(record);
    if (!index.has(key)) index.set(key, []);
    index.get(key).push(record);
  }
  return index;
}

export function classify(requirement, index) {
  const candidates = index.get(matchKey(requirement)) ?? [];
  const finished = candidates.filter((record) => norm(record.status) === COMPLETE);

  if (candidates.length === 0) {
    return { outcome: "missing", reason: "No ingest record for this episode, asset class and locale.", candidates };
  }
  if (finished.length === 0) {
    const states = [...new Set(candidates.map((record) => norm(record.status)))].join(", ");
    return { outcome: "rejected", reason: `Found in ingest but not finished (${states}). Delivery alone does not satisfy readiness.`, candidates };
  }
  if (finished.length > 1) {
    return { outcome: "ambiguous", reason: `${finished.length} finished records match; a person must choose.`, candidates: finished };
  }
  return { outcome: "accepted", reason: "Exactly one finished ingest record.", candidates: finished, evidence: finished[0] };
}
