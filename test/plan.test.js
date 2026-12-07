import assert from "node:assert/strict";
import { copyFile, mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { AirtableTracker } from "../src/adapters/airtable.js";
import { FixtureTracker, readIngestFile } from "../src/adapters/fixtures.js";
import { toIngestRecord } from "../src/adapters/ingest-browser.js";
import { applyPlan, buildPlan } from "../src/plan.js";
import { toMarkdown } from "../src/report.js";

const data = (name) => new URL(`../data/${name}`, import.meta.url).pathname;

test("only accepted rows produce writes, and every write sets true", async () => {
  const plan = buildPlan(JSON.parse(await readFile(data("requirements.json"), "utf8")), await readIngestFile(data("ingest.json")));
  assert.equal(plan.updates.length, plan.summary.accepted);
  assert.ok(plan.summary.accepted > 0 && plan.summary.ambiguous > 0 && plan.summary.rejected > 0 && plan.summary.missing > 0);
  assert.ok(plan.updates.every((u) => u.value === true && u.evidenceId));
  const total = plan.summary.accepted + plan.summary.rejected + plan.summary.ambiguous + plan.summary.missing + plan.summary["already-linked"];
  assert.equal(total, plan.summary.total);
});

test("a dry run writes nothing", async () => {
  const dir = await mkdtemp(join(tmpdir(), "reconcile-"));
  const path = join(dir, "requirements.json");
  await copyFile(data("requirements.json"), path);
  const before = await readFile(path, "utf8");
  const tracker = new FixtureTracker(path);
  const plan = buildPlan(await tracker.listRequirements(), await readIngestFile(data("ingest.json")));
  assert.deepEqual(await applyPlan(plan, tracker), { written: 0, dryRun: true });
  assert.equal(await readFile(path, "utf8"), before);
});

test("applying is idempotent: the second run has nothing left to write", async () => {
  const dir = await mkdtemp(join(tmpdir(), "reconcile-"));
  const path = join(dir, "requirements.json");
  await copyFile(data("requirements.json"), path);
  const tracker = new FixtureTracker(path);
  const ingest = await readIngestFile(data("ingest.json"));

  const first = buildPlan(await tracker.listRequirements(), ingest);
  const { written } = await applyPlan(first, tracker, { dryRun: false });
  assert.equal(written, first.summary.accepted);

  const second = buildPlan(await tracker.listRequirements(), ingest);
  assert.equal(second.updates.length, 0);
  assert.equal(second.summary["already-linked"], first.summary["already-linked"] + written);
  assert.equal(second.summary.ambiguous, first.summary.ambiguous, "ambiguous rows are left for a person");
});

test("the report lists what needs a person first", async () => {
  const plan = buildPlan(JSON.parse(await readFile(data("requirements.json"), "utf8")), await readIngestFile(data("ingest.json")));
  const markdown = toMarkdown(plan, { dryRun: true, generatedAt: new Date("2026-07-16T15:00:00Z") });
  assert.match(markdown, /Dry run: nothing was written/);
  assert.ok(markdown.indexOf("Needs a person") < markdown.indexOf("Verified and linked"));
});

test("Airtable adapter pages through records and writes in batches of ten", async () => {
  const calls = [];
  const pages = [
    { records: [{ id: "rec1", fields: { Show: "Quiet Harbor", "Episode code": "QHAR01005", Locale: "en-US", "A/V linked": true } }], offset: "next" },
    { records: [{ id: "rec2", fields: { Show: "Quiet Harbor", "Episode code": "QHAR01006", Locale: "en-US" } }] },
  ];
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url: String(url), method: init.method ?? "GET", body: init.body && JSON.parse(init.body), auth: init.headers.Authorization });
    return { ok: true, json: async () => (init.method === "PATCH" ? { records: [] } : pages.shift()) };
  };
  const tracker = new AirtableTracker({ token: "test-token", base: "appTEST", table: "Readiness", fetchImpl, pauseMs: 0 });

  const requirements = await tracker.listRequirements();
  assert.equal(requirements.length, 6); // 2 records x 3 checkbox fields
  assert.equal(requirements.find((r) => r.id === "rec1:A/V linked").linked, true);
  assert.match(calls[1].url, /offset=next/);

  const updates = Array.from({ length: 23 }, (_, i) => ({ requirementId: `rec${i}:SCC linked`, field: "SCC linked" }));
  assert.equal(await tracker.markLinked(updates), 23);
  const writes = calls.filter((c) => c.method === "PATCH");
  assert.deepEqual(writes.map((w) => w.body.records.length), [10, 10, 3]);
  assert.ok(writes.every((w) => w.body.records.every((r) => r.fields["SCC linked"] === true)));
  assert.ok(calls.every((c) => c.auth === "Bearer test-token"));
});

test("Airtable adapter refuses to start without configuration", () => {
  assert.throws(() => new AirtableTracker({ token: "", base: "", table: "" }), /required/);
});

test("browser rows are normalised into ingest records", () => {
  const record = toIngestRecord({ id: " R7103 ", filename: "riverside_signal_s01e07_caption_en-us.scc ", type: "scc", locale: "en-US", status: "done" }, "RIVS01007");
  assert.deepEqual(record, { id: "R7103", filename: "riverside_signal_s01e07_caption_en-us.scc", episodeCode: "RIVS01007", assetClass: "SCC", locale: "en-US", status: "DONE" });
});
