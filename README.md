# Asset Status Reconciliation

A command-line tool that compares what a tracker says is still needed with what ingest says has actually finished, and checks off only the rows it can prove. Anything ambiguous or unfinished is listed for a person instead of guessed.

![The walkthrough in `demo/`: tracker requirements, automation activity and ingest records side by side](docs/reconciliation-demo.jpg)

*The walkthrough in `demo/`: tracker requirements, automation activity and ingest records side by side.*

## Run it

```sh
npm start            # dry run on the sample data: 328 requirements against 367 ingest records
npm test             # 14 tests, no dependencies

node bin/reconcile.js --requirements data/requirements.json --ingest data/ingest.json --report report.md
node bin/reconcile.js --requirements data/requirements.json --ingest data/ingest.json --apply
```

A run is a dry run unless you pass `--apply`. `demo/index.html` is a visual walkthrough of one run; open it in a browser.

## Deploy

To run against a real tracker and ingest tool:

```sh
export AIRTABLE_TOKEN=...  AIRTABLE_BASE=app...  AIRTABLE_TABLE=Readiness
npm install puppeteer-core
# start your browser with --remote-debugging-port=9222 and sign in to the ingest tool
node bin/reconcile.js --airtable --ingest-url https://ingest.example.com/assets --report run.md
node bin/reconcile.js --airtable --ingest-url https://ingest.example.com/assets --apply
```

It can run from a laptop, a scheduled job or CI. The Airtable token is used only for the tracker; ingest is read through the operator's own signed-in browser, so the tool never stores a second credential.

## How it is built

- **Accepted means exactly one finished record.** Delivered or processing is not ready; two finished versions is a question for a person.
- **Writes only ever check a box.** Nothing is unchecked or cleared, and rows already linked are skipped, so running it twice is harmless.
- **Dry run by default**, with a report that lists what needs a person first.
- **Read-only on ingest.** It attaches to a browser the operator already signed in to and never clicks anything that changes state.
- **Adapters are small.** `FixtureTracker` and `AirtableTracker` share two methods, so another tracker is a short file.

## What is in this repository

| Path | What it is |
| --- | --- |
| `bin/reconcile.js` | Command-line entry |
| `src/match.js` | Accepted, rejected, ambiguous or missing |
| `src/plan.js` | Builds the update plan and applies it through a tracker |
| `src/report.js` | Markdown run report |
| `src/adapters/` | Fixture files, Airtable REST, signed-in browser reader |
| `data/` | Synthetic tracker and ingest exports |
| `demo/index.html` | Visual walkthrough of a run |
| `test/` | Matching rules, dry run, idempotent apply, Airtable paging and batching |

## Background

Used Puppeteer inside an operator's authenticated browser context to hydrate and read ingest records, verify completed asset matches, and update only the corresponding unchecked Airtable readiness fields.

**The problem**

- Delivery presence alone did not prove that an asset had completed ingest and was linked successfully.
- Operators had to compare Airtable requirements against a separate authenticated ingest interface and update asset-specific linked fields one row at a time.
- The ingest list was lazy-loaded, so automation could miss valid rows unless it actively scrolled and hydrated the browser-visible inventory.

**Limits**

- The automation depended on the operator's authenticated browser access and stable enough rendered UI surfaces.
- A refresh, session expiry or interface change could require relaunching or updating the browser automation.
- Some edge cases required manual review by design.
- The public demo is a reconstruction and does not include private selectors, session data or Airtable credentials.

## About this code and data

The original automation ran against a private tracker and ingest system for a media-operations team, so its source and data are not public. This repository is a clean public implementation of the same rules.

All data in this repository is synthetic and is produced by the scripts in `scripts/`. No real people, titles, studios or records are included.

Built with AI coding assistance. I defined the problem, the rules, the safeguards and the tests each project has to pass.

---

Ali Aslam · [Portfolio](https://ali1128.github.io/ali-aslam-portfolio/) · [LinkedIn](https://www.linkedin.com/in/aliaslam2/) · MIT licence
