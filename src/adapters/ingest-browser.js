// Reads ingest status from a web tool the operator is already signed in to.
//
// It attaches to the operator's running browser (remote debugging port) instead of
// logging in, so no credential is stored or typed by this tool. It only reads what the
// page shows; it never clicks anything that changes ingest state.
//
// Needs `puppeteer-core` (an optional dependency) and a browser started with
// --remote-debugging-port=9222.

export const DEFAULT_SELECTORS = {
  search: "input[type=search]",
  row: "table tbody tr",
  cells: { id: 0, filename: 1, type: 2, locale: 3, status: 4 }, // column positions
};

/** Split "riverside_signal_s01e07_caption_en-us.scc" style rows into matchable fields. */
export function toIngestRecord(cells, episodeCode) {
  return {
    id: cells.id.trim(),
    filename: cells.filename.trim(),
    episodeCode,
    assetClass: cells.type.trim().toUpperCase(),
    locale: cells.locale.trim(),
    status: cells.status.trim().toUpperCase(),
  };
}

export async function readIngest(episodeCodes, { url, browserURL = "http://127.0.0.1:9222", selectors = DEFAULT_SELECTORS, settleMs = 600 } = {}) {
  const { default: puppeteer } = await import("puppeteer-core");
  const browser = await puppeteer.connect({ browserURL });
  const page = await browser.newPage();
  const records = [];
  try {
    await page.goto(url, { waitUntil: "networkidle2" });
    for (const episodeCode of episodeCodes) {
      await page.click(selectors.search, { clickCount: 3 });
      await page.type(selectors.search, episodeCode);
      await page.keyboard.press("Enter");
      await page.waitForNetworkIdle({ idleTime: settleMs });
      const rows = await page.$$eval(selectors.row, (trs, positions) =>
        trs.map((tr) => {
          const tds = [...tr.querySelectorAll("td")].map((td) => td.textContent ?? "");
          return Object.fromEntries(Object.entries(positions).map(([name, at]) => [name, tds[at] ?? ""]));
        }), selectors.cells);
      for (const cells of rows) records.push(toIngestRecord(cells, episodeCode));
    }
  } finally {
    await page.close();
    browser.disconnect(); // leave the operator's browser running
  }
  return records;
}
