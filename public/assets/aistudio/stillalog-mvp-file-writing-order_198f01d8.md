# StillaLog MVP: Logical File-by-File Writing Order

Write your files in this exact sequence so that every file you create only imports from files that **already exist**. This eliminates TypeScript circular dependency errors and lets you test each layer immediately as you build it.

---

## Step 1: Project Config & Entry Shell (Foundation)

Get Vite + React + TypeScript running first with a clean blank screen.

1. `.gitignore` — Exclude `node_modules/`, `dist/`, `.env`, `*.local`, `*.json.bak`.
2. `.env.example` — Document optional API key placeholder (no live keys).
3. `package.json` — Dependencies (`react`, `react-dom`) and devDependencies (`vite`, `@vitejs/plugin-react`, `typescript`, `vitest`).
4. `tsconfig.json` — Strict mode enabled (`"strict": true`, `"noImplicitAny": true`) to protect `null` semantics.
5. `index.html` — Root HTML mounting `<div id="root">`, UTF-8 charset, viewport meta, and manifest link.
6. `README.md` — Already drafted (EU MDR / non-diagnostic disclaimer + overview).

---

## Step 2: Data Contracts & Seed Data (Zero Dependencies)

Define the shapes of your data and synthetic examples before writing any logic.

7. `src/types/schema.ts` — **The single source of truth.** Strict interfaces for `LogEntry`, `MedScheduleHistory`, `Vitals`, `DoctorQuestion`, `ReportWindow`, and `AppSettings`.
8. `src/data/fassReference.ts` — Your personal medication alias dictionary (e.g., `Elvanse 30mg`, `Alvedon 500mg`, Ukrainian/Swedish/English aliases).
9. `src/data/demoData.ts` — Synthetic 7-day & 30-day dataset covering `null`, `0`, `[]`, PRN meds, dose changes, vitals, and doctor questions.

---

## Step 3: Core Storage Layer (Depends only on `schema.ts`)

Build local-first persistence so you can save, merge, and export data safely.

10. `src/core/storage/jsonMerge.ts` — Pure conflict-free merge function (`id`/`timestamp`) + UTF-8 JSON export/import helpers.
11. `src/core/storage/db.ts` — `localStorage` / `IndexedDB` read/write wrapper using `schema.ts` and `jsonMerge.ts`.

---

## Step 4: Core Parser & Safety Guardrails (Depends on `schema.ts` & `fassReference.ts`)

Build the deterministic safety checks and the LLM parsing pipeline.

12. `src/core/parser/piiScrubber.ts` — Local regex/dictionary replacement (`[NAME]`, `[CLINIC]`) before any external API call.
13. `src/core/parser/redFlagCheck.ts` — Deterministic multilingual keyword matcher (SV/EN/UK) returning `112` / `1177` flag level.
14. `src/core/parser/llmPrompt.ts` — System prompt enforcing macro expansion, exception handling, relative dates, vitals shorthand, and strict `null` / `0` / `[]` rules.
15. `src/core/parser/parseEntry.ts` — Orchestrator: `rawInput` → `piiScrubber` → `redFlagCheck` → LLM/mock parser → strict schema validation.

---

## Step 5: Core Report Engine (Depends only on `schema.ts`)

Keep all math 100% deterministic TypeScript—no LLM math.

16. `src/core/report/aggregator.ts` — Filters `!== null`, calculates sample sizes, audit rule (`Taken + Skipped + Unlogged = Window`), median `meds_time`, vitals mean/range, and window bucketing (`7d`–`365d`).
17. `src/core/report/printTemplate.ts` — Converts the aggregated summary into EN/SV HTML/JSX data for Page 1 (*Besöksunderlag*) and automatic Page 2 overflow (*Frågor till läkaren*).

---

## Step 6: Styling (Independent)

Establish the calm, zero-guilt visual language and A4 print rules.

18. `src/styles/global.css` — AuDHD-friendly, low-contrast palette, soft chips, no red failure badges or streak counters.
19. `src/styles/print.css` — `@media print` A4 rules with grayscale-safe patterns (45° hatch for `null`, `○` for `0 h`, `×` for skipped).

---

## Step 7: UI Components & App Shell (Depends on Steps 2–6)

Wire the working core layers into your 3-tab interface from simplest component to root.

20. `src/components/RedFlagBanner.tsx` — Neutral, accessible `112 / 1177` banner driven by `redFlagCheck.ts`.
21. `src/components/SetupView.tsx` — Manage `med_schedule_history`, aliases, `effective_from`, PII scrubber toggle, **Load Demo Data**, and UTF-8 JSON export/import.
22. `src/components/LogView.tsx` — Mic button + equal-footing **Type instead** box, soft status chips, one-tap **Low Energy** check-in, and quick-append chips.
23. `src/components/ReportView.tsx` — Window selector (`7d`–`365d`), live preview, and **Print / Save PDF** trigger.
24. `src/App.tsx` — 3-tab shell (`Log` | `Setup` | `Report`) connecting state and `db.ts`.
25. `src/main.tsx` — Renders `<App />` and imports `global.css` and `print.css`.

---

## Step 8: Tests (Verify Your Core Logic)

Lock down your data integrity guarantees.

26. `tests/nullEvals.test.ts` — Asserts `sleep_hours: null` never becomes `0` in storage or `aggregator.ts`.
27. `tests/negation.test.ts` — Tests *"didn't sleep"* (`0`) vs. omitted (`null`) vs. *"didn't take meds"* (`[]`) + red-flag triggers.
28. `tests/jsonMerge.test.ts` — Verifies conflict-free merge across simulated iPhone, Kubuntu, and Windows exports.

---

## Step 9: PWA & Docs (Ship & Portfolio Polish)

Make it installable on iPhone Home Screen and document the finished architecture.

29. `public/manifest.json` — App name, theme colors, standalone display, and icon references.
30. `public/sw.js` — Offline caching Service Worker.
31. `public/icons/` — Add `192x192` and `512x512` PNG icons (e.g., *Ove skarven* mascot).
32. `docs/architecture.md` — Final 3-layer architecture summary for your portfolio.
33. `docs/sample-report.md` — Reference EN/SV 1-page + Page 2 wireframe.