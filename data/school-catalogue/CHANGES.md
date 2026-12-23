# School data changes

Newest first. Each weekly check adds one entry: what changed, which records, and the migration that carries it.

## 2026-12-23: first full research pass

- 144 universities in the US (50), UK (32), Australia (26), Canada (22), Singapore (6) and Hong Kong (8).
- 691 records: one undergraduate record per university and up to four taught master's per university (business, computer science/data/AI, engineering, and policy/education/health).
- Confidence: 112 high, 455 medium, 124 low. Every gap is listed in the record's `status.gaps`.
- Independent spot check of 30 records: 104 of 106 verifiable fields correct (about 2% error). The two errors (NUS MPP tuition stored as per year, Alberta undergrad application fee missing) are fixed.
- LPDP status comes from LPDP's 2026 Universitas Unggulan list (`reference.json`).
- Loaded by migrations `042_school_catalogue_2027_part1.sql` to `part6.sql`. The 11 MBAs already curated by hand (HBS, Stanford GSB, Wharton and others) keep their existing rows.
