# School data: how it is kept and updated

Campus Quest shows each university's requirements, deadlines and costs from a researched catalogue. This page explains where that data lives, how it gets into the app, and how it is checked every week.

## Where the data lives

| What | Where |
|---|---|
| One file per university, with every researched program | `data/school-catalogue/universities/<country>/<university>.json` |
| LPDP list and country rules (visas, post-study work) | `data/school-catalogue/reference.json` |
| The rules researchers follow (fields, sources, what to do when a value is missing) | `data/school-catalogue/RESEARCH_SPEC.md` |
| Log of every change | `data/school-catalogue/CHANGES.md` |
| What the app reads | the `program_requirements` table in Supabase, loaded by migrations |

Each record has a `record_id`, a source link for every block, the date it was last checked (`status.last_verified`), a confidence level and a list of gaps. Missing values are `null`; they are never guessed.

## From files to the app

```bash
node scripts/school-data/build.mjs --check                          # validate everything
node scripts/school-data/build.mjs --out 043_school_data_2027_01_05.sql --since main   # only what changed
```

`build.mjs` validates the files (dates, score ranges, currencies, duplicates), turns each record into the shape `lib/programs.ts` reads, and writes a migration that upserts on (school name, program name). With `--since <git ref>` it only includes records that changed since that commit, and deletes rows for records that were removed. Large builds are split into parts of about 120 programs so they fit in the Supabase SQL editor.

The 11 MBAs that were curated by hand earlier (HBS, Stanford GSB, Wharton, Booth, Columbia, Tuck and others, see `CURATED_MBA` in `scripts/school-data/lib.mjs`) are kept in the research files for weekly checks but are not loaded over the curated rows.

**To make a change live:** merge the pull request, then run the new migration file(s) in the Supabase SQL editor, in number order.

## The weekly check

Every Monday a scheduled Claude session:

1. Runs `node scripts/school-data/plan-week.mjs --budget 60` to pick about 60 records. Records with a deadline in the next 45 days come first, then low-confidence ones, then the ones checked longest ago. Over about 12 weeks every record is checked at least once.
2. Opens each record's official pages and compares deadlines, decision dates, English minimums, test policy, essay prompts, application fee, tuition and scholarships.
3. Edits only what changed, sets `status.last_verified`, and updates `status.gaps` and `confidence`.
4. Runs `build.mjs --check`, then builds a migration with `--since main`.
5. Adds an entry to `CHANGES.md` and opens a pull request titled "School data: week of <date>", listing every changed value with its old value, new value and source.

Nothing reaches students until the pull request is merged and the migration is run. A page that cannot be read is listed in the pull request, never guessed.

## A quick change between weekly checks

If you hear that something changed (a deadline moved, a fee went up), tell Claude in the Campus Tracker project, for example: "UCL moved its MSc Data Science deadline to 15 March 2027, here is the link". Claude edits that record, rebuilds with `--since main` and opens a small pull request.

## Adding a university

Add a new file under `data/school-catalogue/universities/<country>/`, following `RESEARCH_SPEC.md` (one undergraduate record and up to four graduate records), then build with `--since main`.

## Known limits

- The web tools can read about 800 pages an hour in total, so a full re-check of all 691 records takes several sessions. The weekly rotation is sized for that.
- Some university pages only load in a browser (fee calculators, country selectors). Those fields stay `null` with a gap note until someone checks them by hand.
- TOEFL moved to a 1 to 6 band scale for tests taken from 21 January 2026. Records keep the old 0 to 120 minimum where a university still publishes one, and the new score in the note.
