#!/usr/bin/env node
import { writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";

import { FixtureTracker, readIngestFile } from "../src/adapters/fixtures.js";
import { applyPlan, buildPlan } from "../src/plan.js";
import { toMarkdown } from "../src/report.js";

const HELP = `Usage: reconcile [options]

Tracker (pick one)
  --requirements <file>   JSON file of tracker requirements
  --airtable              read and update Airtable (AIRTABLE_TOKEN, AIRTABLE_BASE, AIRTABLE_TABLE)

Ingest (pick one)
  --ingest <file>         JSON file of ingest records
  --ingest-url <url>      read from the signed-in browser on port 9222

Options
  --apply                 write verified matches to the tracker (default is a dry run)
  --report <file>         write the Markdown report here instead of printing it
  --json                  print the summary as JSON
`;

const { values } = parseArgs({
  options: {
    requirements: { type: "string" }, airtable: { type: "boolean" }, ingest: { type: "string" }, "ingest-url": { type: "string" },
    apply: { type: "boolean", default: false }, report: { type: "string" }, json: { type: "boolean", default: false }, help: { type: "boolean", short: "h" },
  },
});

if (values.help || (!values.requirements && !values.airtable)) {
  process.stdout.write(HELP);
  process.exit(values.help ? 0 : 2);
}

let tracker;
if (values.airtable) {
  const { AirtableTracker } = await import("../src/adapters/airtable.js");
  tracker = new AirtableTracker();
} else {
  tracker = new FixtureTracker(values.requirements);
}
const requirements = await tracker.listRequirements();

let ingest;
if (values["ingest-url"]) {
  const { readIngest } = await import("../src/adapters/ingest-browser.js");
  const open = requirements.filter((r) => !r.linked).map((r) => r.episodeCode);
  ingest = await readIngest([...new Set(open)], { url: values["ingest-url"] });
} else if (values.ingest) {
  ingest = await readIngestFile(values.ingest);
} else {
  process.stderr.write("Give --ingest <file> or --ingest-url <url>\n");
  process.exit(2);
}

const plan = buildPlan(requirements, ingest);
const result = await applyPlan(plan, tracker, { dryRun: !values.apply });
const markdown = toMarkdown(plan, { dryRun: result.dryRun });

if (values.report) await writeFile(values.report, markdown);
if (values.json) process.stdout.write(JSON.stringify({ ...plan.summary, written: result.written, dryRun: result.dryRun }) + "\n");
else if (!values.report) process.stdout.write(markdown + "\n");
else process.stdout.write(`${plan.summary.accepted} verified, ${plan.summary.ambiguous} ambiguous, ${plan.summary.rejected} not ready, ${plan.summary.missing} not in ingest. ${result.dryRun ? "Dry run." : `Wrote ${result.written}.`} Report: ${values.report}\n`);
