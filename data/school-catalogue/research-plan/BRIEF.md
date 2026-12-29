# Campus Quest research task brief (Dec 28, 2026)

You are researching official admissions data for Campus Quest, an app that helps Indonesian students apply to universities abroad. Students see this data as a ready-made checklist, so it must be correct and sourced.

Read the full rules first: `/home/claude/campus-tracker/data/school-catalogue/RESEARCH_SPEC.md`. Follow its hard rules and its record shape exactly (every key present; `null` plus a `status.gaps` entry when something is not published; never guess; official university pages only; entry in 2027 cycle; international applicant view; `last_verified` = 2026-12-28).

Look at one or two existing files in `/home/claude/campus-tracker/data/school-catalogue/universities/` to see finished records. Do NOT edit any file in the repository. Write only your own output file.

## Record ids

- MBA: `<cc>-<school-slug>-grad-mba`, with `program.degree_type: "mba"` and `program.field_group: "business"`.
- Other graduate records: `<cc>-<school-slug>-grad-<field_group>` for the first in a field; extra programs in the same field add `-2`, `-3`.
- Undergraduate: `<cc>-<school-slug>-ug`.
- `cc` is us, uk, ca, au, sg or hk. `school-slug` is the lowercase school name with spaces as hyphens and punctuation removed, matching the slug used in the existing file name when the school already exists (e.g. `university-of-michigan`).

## Web reading

Use WebSearch and WebFetch. If a page cannot be read with WebFetch (it needs a browser), try a different official page (PDF brochure, fees page, international page) and otherwise leave the field `null` with a gap note. Do not use agents, rankings sites, forums or blogs as sources. Keep moving: about 6 to 10 page reads per record is normal; do not spend more than 15 on one record.

## Output

Write a single JSON file to the output path in your task: `{"batch_id": "...", "generated_on": "2026-12-28", "records": [ ... ], "skipped": [{"school": "...", "reason": "..."}]}`. Validate it parses with `python3 -c "import json;json.load(open(PATH))"`. Save progress to the file after every 2 or 3 records so work is not lost.

Then reply in under 120 words: records written, count per confidence level, schools skipped and why, and the 3 biggest doubts.
