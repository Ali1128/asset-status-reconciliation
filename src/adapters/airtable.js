// Airtable tracker adapter (REST API, no SDK).
//
// Environment:
//   AIRTABLE_TOKEN   personal access token limited to this base, with data.records:read and :write
//   AIRTABLE_BASE    base id (app...)
//   AIRTABLE_TABLE   table name or id
//
// The token is only ever used for the tracker. Reading ingest state uses the operator's
// own browser session (see ingest-browser.js), so the two systems never share credentials.

const API = "https://api.airtable.com/v0";
const BATCH = 10; // Airtable accepts at most 10 records per write

export class AirtableTracker {
  constructor({ token = process.env.AIRTABLE_TOKEN, base = process.env.AIRTABLE_BASE, table = process.env.AIRTABLE_TABLE,
                fields = DEFAULT_FIELDS, fetchImpl = fetch, pauseMs = 220 } = {}) {
    if (!token || !base || !table) throw new Error("AIRTABLE_TOKEN, AIRTABLE_BASE and AIRTABLE_TABLE are required");
    Object.assign(this, { token, fields, fetchImpl, pauseMs });
    this.url = `${API}/${base}/${encodeURIComponent(table)}`;
  }

  async #request(url, init = {}) {
    const response = await this.fetchImpl(url, {
      ...init,
      headers: { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json", ...init.headers },
    });
    if (!response.ok) throw new Error(`Airtable ${response.status}: ${await response.text()}`);
    return response.json();
  }

  /** One requirement per (record, asset class) whose checkbox is still empty. */
  async listRequirements() {
    const f = this.fields;
    const requirements = [];
    let offset;
    do {
      const query = new URLSearchParams({ pageSize: "100" });
      if (offset) query.set("offset", offset);
      const page = await this.#request(`${this.url}?${query}`);
      for (const record of page.records) {
        for (const [assetClass, field] of Object.entries(f.checkboxes)) {
          requirements.push({
            id: `${record.id}:${field}`,
            recordId: record.id,
            field,
            show: record.fields[f.show] ?? "",
            episodeCode: record.fields[f.episodeCode] ?? "",
            locale: record.fields[f.locale] ?? "",
            assetClass,
            linked: record.fields[field] === true,
          });
        }
      }
      offset = page.offset;
    } while (offset);
    return requirements;
  }

  /** Check the boxes for verified matches, ten records at a time. Only ever writes `true`. */
  async markLinked(updates) {
    const byRecord = new Map();
    for (const update of updates) {
      const [recordId] = update.requirementId.split(":");
      if (!byRecord.has(recordId)) byRecord.set(recordId, {});
      byRecord.get(recordId)[update.field] = true;
    }
    const records = [...byRecord].map(([id, fields]) => ({ id, fields }));
    for (let i = 0; i < records.length; i += BATCH) {
      await this.#request(this.url, { method: "PATCH", body: JSON.stringify({ records: records.slice(i, i + BATCH) }) });
      if (i + BATCH < records.length) await new Promise((resolve) => setTimeout(resolve, this.pauseMs)); // stay under 5 requests/second
    }
    return updates.length;
  }
}

export const DEFAULT_FIELDS = {
  show: "Show",
  episodeCode: "Episode code",
  locale: "Locale",
  checkboxes: { "A/V": "A/V linked", DFXP: "DFXP linked", SCC: "SCC linked" },
};
