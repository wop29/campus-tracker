# Gap-fill task (Dec 28, 2026)

Read `/home/claude/research/BRIEF.md` and `/home/claude/campus-tracker/data/school-catalogue/RESEARCH_SPEC.md` first and follow their rules.

Your list (a gap_N.json file) names existing graduate records, the catalogue file each lives in, and the fields that are empty (`missing`). For each record:

1. Read the record from its file (do not edit the file).
2. For every field in `missing`, check the program's official pages and fill it when published. When it truly does not apply (Australian master's with no essay or references, UK course with rolling admission and no fee, no published deadline), leave it `null` and make sure `status.gaps` says so clearly, e.g. "recommendations: not required (official page)".
3. While on the pages, also correct anything in the record that is clearly out of date for 2027 entry (deadlines from the 2026 cycle, changed fees). Do not rewrite fields you did not verify.
4. Set `status.last_verified` to 2026-12-28 and update `confidence`.

Write the complete updated records (whole record, same record_id) to your output file `{"batch_id": "...", "records": [...], "skipped": [...]}`. Rewrite the file after every record. Keep to about 6 to 8 page reads per record.

Reply in under 100 words: records updated, fields filled, fields confirmed not applicable, and any record you could not reach.
