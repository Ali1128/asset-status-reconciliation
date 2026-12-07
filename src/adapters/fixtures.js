// File-backed tracker and ingest source. Used for the sample data, tests and dry runs.
import { readFile, writeFile } from "node:fs/promises";

export class FixtureTracker {
  constructor(path) {
    this.path = path;
  }

  async listRequirements() {
    return JSON.parse(await readFile(this.path, "utf8"));
  }

  async markLinked(updates) {
    const rows = await this.listRequirements();
    const byId = new Map(rows.map((row) => [row.id, row]));
    let written = 0;
    for (const update of updates) {
      const row = byId.get(update.requirementId);
      if (!row || row.linked) continue; // never touch a row that is already linked
      row.linked = true;
      row.linkedEvidence = update.evidenceId;
      written += 1;
    }
    await writeFile(this.path, JSON.stringify(rows, null, 1) + "\n");
    return written;
  }
}

export async function readIngestFile(path) {
  return JSON.parse(await readFile(path, "utf8"));
}
