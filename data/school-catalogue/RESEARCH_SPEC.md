# Campus Quest school data: research spec (v1, Dec 22, 2026)

Campus Quest helps Indonesian students apply to universities abroad. Students see this data as a ready-made checklist, so every value must be correct, sourced, and current for the cycle starting in 2027.

## Hard rules

1. **Official sources only** for facts: the university's own pages (admissions, program, fees, scholarships, international/Indonesia country pages), application platforms (Common App, UCAS, OUAC, UAC, VTAC, QTAC, JUPAS), and government pages. Rankings sites, agents, forums and blogs are never sources.
2. **Never guess.** If a value is not published, write `null` and add the field to `status.gaps` with a short reason (e.g. "essay prompts not published until application opens"). A missing value is fine; a wrong one is not.
3. **Every block has a `source_url`** (the exact page where you read it). Keep `accessed` = the date you read it (YYYY-MM-DD).
4. **Cycle:** admissions for entry in 2027 (Fall/September 2027, Semester 1 2027 for Australia, Feb/Mar 2027 if that is the main intake). If only the 2026 cycle is published, record it and say so in `notes` and add to gaps.
5. **International / Indonesian applicant view.** Where rules differ for international students, record the international version. Look for the university's Indonesia country page (e.g. "Indonesia" under international entry requirements); it often says whether Ijazah SMA / SMA certificate is accepted directly or a foundation year is needed.
6. Dates as `YYYY-MM-DD`. Money as numbers with ISO currency. Keep text short and factual, in plain English.
7. Do not copy long passages. Essay prompts may be copied exactly (they are short and needed verbatim); everything else is summarized in your own words.

## Records

One JSON object per **program record**. For each university in your batch produce:

- **1 undergraduate record** (`level: "undergraduate"`): general international first-year admission to the university. Use `program.name` = "Undergraduate admission (first-year, international)" and `program.field_group` = "general". If a popular faculty has extra requirements (e.g. engineering needs Maths/Physics, business needs Maths, design needs a portfolio), put them in `undergrad_faculty_notes`.
- **Up to 4 graduate records** (`level: "graduate"`), one per field group where the university has a well-known taught master's program open to international students. Pick the flagship or most-applied-to program in each group:
  - `business`: MiM / Master of Management, MSc Finance, MS Business Analytics, Master of Commerce, MBA (include MBA only if it is the university's main business master's for internationals)
  - `cs_data_ai`: MS/MSc Computer Science, Data Science, AI
  - `engineering`: one taught engineering master's (civil, electrical, mechanical or industrial; prefer the one most relevant to Indonesians, e.g. civil/infrastructure)
  - `policy_education_health`: public policy / development / MPA, education (MEd/MA), or public health (MPH). Pick one.
  Skip a group if the university has no suitable taught master's. Research-only (thesis) degrees are out of scope.

## Record shape

```json
{
  "record_id": "uk-university-of-leeds-ug",            // country code-school slug-ug | grad-<field_group>
  "level": "undergraduate | graduate",
  "school": {
    "name": "University of Leeds",
    "country": "United Kingdom",                        // United States | Canada | United Kingdom | Australia | Singapore | Hong Kong
    "city": "Leeds",
    "control": "public | private",
    "website": "https://www.leeds.ac.uk",
    "international_page_url": "https://... (Indonesia country page if one exists)"
  },
  "program": {
    "name": "MSc Data Science and Analytics",
    "degree_type": "bachelor | mba | master",
    "field_group": "general | business | cs_data_ai | engineering | policy_education_health",
    "duration_months": 12,
    "format": "full-time",
    "start_terms": ["September 2027"],
    "stem_designated": true,                           // US only; null elsewhere
    "program_url": "https://...",
    "source_url": "https://..."
  },
  "application": {
    "platforms": ["UCAS"],                             // Common App, Coalition, UCAS, OUAC, UAC, VTAC, QTAC, TISC, SATAC, JUPAS, Direct (own portal)
    "rounds": [
      {"name": "Regular Decision", "type": "early_decision | early_action | restrictive_early_action | regular | rolling | priority | other",
       "binding": false, "deadline": "2027-01-15", "deadline_time": "23:59", "timezone": "America/New_York",
       "decision_date": "2027-03-31", "applies_to_international": true, "note": ""}
    ],
    "rolling": false,
    "apply_url": "https://...",                        // the official page where the application form starts (portal login or form); null if not found
    "notes": "",
    "source_url": "https://..."
  },
  "eligibility_indonesia": {
    "ijazah_sma_accepted": "yes | no | with_conditions | unknown",   // undergrad only; null for grad
    "foundation_required": "yes | no | depends | unknown",          // undergrad only
    "accepted_alternatives": ["IB Diploma", "A-levels"],             // undergrad
    "indonesian_bachelor_accepted": "yes | with_conditions | unknown", // grad: is a 4-year Indonesian S1 accepted as equivalent?
    "academic_requirement_note": "e.g. Indonesian S1 with GPA 3.0/4.0 from a recognised institution", // short; as published
    "source_url": "https://..."
  },
  "english": {
    "ielts_overall": 6.5, "ielts_min_band": 6.0,
    "toefl_ibt": 92, "toefl_note": "",
    "duolingo": 120, "pte": 64, "other": "Cambridge C1 Advanced 176",
    "waiver_note": "",
    "source_url": "https://..."
  },
  "tests": {
    "sat_act": "required | optional | not_considered | not_applicable",       // undergrad (US mainly)
    "gmat_gre": "required | optional | waivable | not_required | not_applicable", // grad
    "note": "e.g. test-optional for 2026-27; median SAT 1500",
    "source_url": "https://..."
  },
  "essays": {
    "items": [{"prompt": "verbatim prompt", "word_limit": 250, "required": true}],
    "personal_statement": "e.g. UCAS personal statement (3 questions, 4,000 characters) | Common App essay (650 words) | 1-2 page statement of purpose",
    "note": "",
    "source_url": "https://..."
  },
  "recommendations": {"count": 2, "from": "academic or professional", "note": "", "source_url": "https://..."},
  "other_documents": ["CV", "transcripts", "portfolio", "writing sample", "passport", "financial statement"],
  "interview": {"type": "none | by_invitation | required | video_assessment | unknown", "note": "", "source_url": "https://..."},
  "costs": {
    "application_fee": 90, "fee_currency": "USD", "fee_waiver_note": "",
    "tuition_per_year": 64000, "tuition_currency": "USD", "tuition_academic_year": "2026-27",
    "tuition_note": "international rate; total program fee if one-year",
    "living_cost_per_year": 22000, "living_currency": "USD", "living_source_note": "university's own estimate",
    "source_url": "https://..."
  },
  "funding": {
    "scholarships": [
      {"name": "", "amount_text": "", "international_eligible": true, "auto_considered": true, "deadline": null, "url": "https://..."}
    ],
    "need_based_aid_for_international": "yes | limited | no | unknown",
    "note": ""
  },
  "outcomes": {
    "class_profile": {"note": "admit rate, class size, % international, median scores, as published", "source_url": null},
    "employment": {"note": "employment rate / median salary as published", "source_url": null}
  },
  "undergrad_faculty_notes": [{"faculty": "Engineering", "note": "Requires Mathematics and Physics"}],
  "notes": "",
  "status": {
    "last_verified": "2026-12-22",
    "confidence": "high | medium | low",
    "gaps": ["application_fee: not published for 2027 entry"]
  }
}
```

Fields you cannot find: set to `null` (or empty list) and list them in `status.gaps`. Do not drop keys.

`confidence`: high = all core fields (deadlines, English, tests, essays, recommendations, fee, tuition) found on official pages for the 2027 cycle; medium = most found, or some from the 2026 cycle; low = many gaps.

## Output

Write a single JSON file: `{"batch_id": "...", "generated_on": "2026-12-22", "records": [ ... ]}` to the path given in your task. Validate it parses (`python3 -c "import json;json.load(open(PATH))"`). Then reply with: number of records, number per confidence level, and the 5 most important gaps or doubts.
