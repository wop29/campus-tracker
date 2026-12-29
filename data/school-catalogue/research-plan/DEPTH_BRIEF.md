# Depth task: more master's programs per field (Dec 28, 2026)

Read `/home/claude/research/BRIEF.md` and `/home/claude/campus-tracker/data/school-catalogue/RESEARCH_SPEC.md` first and follow their rules.

Your list (a depth_N.json file) names universities, their catalogue file and the graduate records they already have. For each university and each of the four field groups (business, cs_data_ai, engineering, policy_education_health):

- Add 2 more taught master's programs that are among the university's most popular with international students in that field, so the field ends with about 3 programs. Prefer programs Indonesian students commonly apply to (e.g. finance, business analytics, management, data science, AI, computer science, electrical/civil/mechanical engineering, public policy, public health, education, international relations).
- Do not repeat a program that already exists, and do not add an MBA (MBAs are handled separately). Skip part-time-only, online-only and research (MPhil/MRes) degrees.
- If the university offers fewer programs in a field, add what exists, or none.
- Record ids: the next free suffix in that field, e.g. `-grad-business-2`, `-grad-business-3` (check the existing ids in the file first).

Write records to your output file `{"batch_id": "...", "records": [...], "skipped": [...]}`, rewriting it after every record. A shared hourly web-fetch limit applies across many agents: if WebFetch starts failing with a limit error, save the file, wait until the next UTC hour (use `sleep` in Bash, up to 9 minutes per call) and continue; do not stop early. Keep to about 6 to 8 page reads per record.

Reply in under 100 words: records written, per-confidence counts, and anything you could not reach.
