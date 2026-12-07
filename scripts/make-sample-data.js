// Builds a synthetic tracker and ingest export with a known mix of outcomes.
// Every show, code and filename is invented. Output is the same on every run.
import { writeFile } from "node:fs/promises";

let seed = 20260716;
const random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const pick = (list) => list[Math.floor(random() * list.length)];

const SHOWS = [
  ["Riverside Signal", "RIVS"], ["Northstar Kitchen", "NORK"], ["Quiet Harbor", "QHAR"],
  ["Paper Lanterns", "PLAN"], ["Glass Orchard", "GORC"], ["Signal House", "SIGH"],
];
const LOCALES = ["en-US", "es-LA", "pt-BR", "fr-FR", "de-DE"];
const CLASSES = { "A/V": "mov", DFXP: "dfxp", SCC: "scc" };

const requirements = [];
const ingest = [];
let reqNumber = 1;
let ingestNumber = 7100;
const slug = (name) => name.toLowerCase().replace(/ /g, "_");

for (const [show, prefix] of SHOWS) {
  for (let episode = 1; episode <= 8; episode += 1) {
    const episodeCode = `${prefix}0100${episode}`;
    for (const locale of LOCALES.slice(0, 2 + Math.floor(random() * 3))) {
      for (const [assetClass, extension] of Object.entries(CLASSES)) {
        if (assetClass === "A/V" && locale !== "en-US") continue; // picture is delivered once
        const id = `REQ-${String(reqNumber++).padStart(4, "0")}`;
        const roll = random();
        const linked = roll < 0.22;
        requirements.push({ id, show, episodeCode, locale, assetClass, linked });

        const base = { episodeCode, assetClass, locale };
        const file = (suffix = "") => `${slug(show)}_s01e${String(episode).padStart(2, "0")}_${assetClass === "A/V" ? "master_1080p" : "caption"}_${locale.toLowerCase()}${suffix}.${extension}`;
        const add = (status, suffix) => ingest.push({ id: `R${ingestNumber++}`, filename: file(suffix), ...base, status });

        if (linked || roll < 0.62) add("DONE");                              // clean, finished
        else if (roll < 0.74) add(pick(["PROCESSING", "DELIVERED"]));        // arrived, not finished
        else if (roll < 0.80) { add("FAILED"); add("PROCESSING", "_v2"); }   // redelivery in flight
        else if (roll < 0.87) { add("DONE"); add("DONE", "_v2"); }           // two finished versions
        else if (roll < 0.92) { add("FAILED"); add("DONE", "_v2"); }         // failed, then fixed
        // else: nothing in ingest yet
      }
    }
  }
}
// Noise that must never match: right show, wrong locale spelling handled; unrelated episode ignored.
ingest.push({ id: `R${ingestNumber++}`, filename: "riverside_signal_s01e99_master_1080p_en-us.mov", episodeCode: "RIVS01099", assetClass: "A/V", locale: "en-US", status: "DONE" });

await writeFile(new URL("../data/requirements.json", import.meta.url), JSON.stringify(requirements, null, 1) + "\n");
await writeFile(new URL("../data/ingest.json", import.meta.url), JSON.stringify(ingest, null, 1) + "\n");
console.log(`${requirements.length} requirements, ${ingest.length} ingest records`);
