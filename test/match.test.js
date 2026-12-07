import assert from "node:assert/strict";
import { test } from "node:test";

import { classify, indexIngest, matchKey } from "../src/match.js";

const requirement = { id: "REQ-1", show: "Riverside Signal", episodeCode: "RIVS01007", locale: "en-US", assetClass: "SCC", linked: false };
const record = (id, status, extra = {}) => ({ id, filename: `${id}.scc`, episodeCode: "RIVS01007", assetClass: "SCC", locale: "en-US", status, ...extra });
const run = (...records) => classify(requirement, indexIngest(records));

test("one finished record is accepted, with the record as evidence", () => {
  const result = run(record("R1", "DONE"));
  assert.equal(result.outcome, "accepted");
  assert.equal(result.evidence.id, "R1");
});

test("delivered or processing is not ready", () => {
  assert.equal(run(record("R1", "DELIVERED")).outcome, "rejected");
  assert.equal(run(record("R1", "PROCESSING"), record("R2", "FAILED")).outcome, "rejected");
});

test("two finished records are ambiguous and nothing is chosen", () => {
  const result = run(record("R1", "DONE"), record("R2", "DONE"));
  assert.equal(result.outcome, "ambiguous");
  assert.equal(result.evidence, undefined);
});

test("a failed delivery plus one finished redelivery is accepted", () => {
  assert.equal(run(record("R1", "FAILED"), record("R2", "DONE")).evidence.id, "R2");
});

test("nothing in ingest is missing", () => {
  assert.equal(run().outcome, "missing");
});

test("a different locale, class or episode never matches", () => {
  assert.equal(run(record("R1", "DONE", { locale: "es-LA" })).outcome, "missing");
  assert.equal(run(record("R1", "DONE", { assetClass: "DFXP" })).outcome, "missing");
  assert.equal(run(record("R1", "DONE", { episodeCode: "RIVS01008" })).outcome, "missing");
});

test("matching ignores case, padding and locale separator", () => {
  assert.equal(matchKey({ episodeCode: " rivs01007 ", assetClass: "scc", locale: "en_us" }), matchKey(requirement));
  assert.equal(run(record("R1", "done", { locale: "EN-us" })).outcome, "accepted");
});
