# School data still to compile

The researched catalogue now covers 144 universities in the US, UK, Australia, Canada, Singapore and Hong Kong (undergraduate plus taught master's). See [SCHOOL_DATA.md](./SCHOOL_DATA.md) for how it is kept current.

## Open gaps worth a human check
- Records marked `low` confidence (124 of 691): mostly pages that only load in a browser (fee calculators, country selectors) or that had not published 2027 data yet. `node scripts/school-data/plan-week.mjs` lists them.
- Essay prompts marked as summaries (not the school's own wording): copy the exact text from the application portal when it opens.
- LPDP STEM list: universities on the STEM-only part of the list need the exact program checked against LPDP's 1,319-row table. Import that table into `reference.json`.
- Country blocks in `reference.json`: Australia (subclass 500, 485), US OPT lengths and Singapore post-study rules are still null.

## Not covered yet
- PhD programs, Europe (Netherlands, Germany, France), and New Zealand.
- Scholarships open to Indonesians as their own list (Australia Awards, Chevening, Fulbright, university awards beyond those inside program records).
