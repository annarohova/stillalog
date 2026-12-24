# StillaLog MVP: Development Plan & Timeline

**Role:** Senior Software Developer  
**Scope:** Personal MVP (iPhone, Kubuntu, Windows) | Single-user, local-first PWA  
**Target Stack:** Vite + React + TypeScript + CSS (`@media print`)  
**Estimated Total Effort:** ~40–50 focused engineering hours (4-Week Solo Sprint)

---

## 1. Strategic Approach: "Vertical Slice First"

Because StillaLog is both a daily-use AuDHD tool and a portfolio piece for Google AI Professional Certificate (Courses 7 & 8), we will avoid building all the UI before the data works, and we will avoid premature scaling features (like the onboarding goal-picker). 

Instead, we build **inside-out in 4 phases**:
1. Lock the strict TypeScript contracts and deterministic safety/storage logic.
2. Build the LLM parser & prompt with strict `null` / `0` / `[]` semantics.
3. Wire up the 3-tab zero-guilt UI (Log, Setup, Report).
4. Polish the A4 grayscale print engine, PWA manifest/icons, and run the evaluation suite.

---

## 2. Four-Week Development Timeline

### Phase 1: Data Contracts, Storage & Deterministic Guardrails (Week 1 | ~10 hrs)
**Goal:** A rock-solid, zero-UI foundation that guarantees your data can never be corrupted or silently miscalculated.

* **Key Files:**
  * `package.json`, `tsconfig.json`, `index.html`, `vite.config.ts` (Initialize Vite + React + TS)
  * `src/types/schema.ts` — Define strict interfaces: `LogEntry`, `MedScheduleHistory`, `Vitals`, `DoctorQuestion`, `ReportWindow`, and `AppSettings`.
  * `src/core/storage/db.ts` — `localStorage` / `IndexedDB` wrapper with safe read/write and UTF-8 JSON export.
  * `src/core/storage/jsonMerge.ts` — Conflict-free merge by `id`/`timestamp` so moving JSON between iPhone, Kubuntu, and Windows never overwrites newer entries.
  * `src/core/parser/piiScrubber.ts` — Local regex/dictionary replacement (`[NAME]`, `[CLINIC]`) before any external API call.
  * `src/core/parser/redFlagCheck.ts` — Deterministic keyword check (Swedish/English/Ukrainian) to immediately trigger `112 / 1177` banners without waiting for the LLM.
  * `src/data/demoData.ts` & `src/data/fassReference.ts` — Synthetic 7-day & 30-day dataset for testing and portfolio demo mode.
* **Exit Criteria (Milestone 1):** Unit tests pass for `tests/jsonMerge.test.ts` and `tests/nullEvals.test.ts` (confirming `null` stays `null` during storage round-trips).

---

### Phase 2: The Parsing Engine & Strict Null Semantics (Week 2 | ~12 hrs)
**Goal:** Reliable conversion of messy multilingual voice/text notes (UK/EN/SV) into strict JSON.

* **Key Files:**
  * `src/core/parser/llmPrompt.ts` — System prompt enforcing:
    * `med_schedule` macro expansion (*"випила всі ранкові"* → explicit routine array).
    * Exception handling (*"крім вітаміну D"*).
    * Strict semantics: unmentioned → `null`, explicit skip → `[]`, explicit zero sleep → `0`.
    * Vitals shorthand parsing (`"125/82 p74"` → `bp_systolic`, `bp_diastolic`, `pulse_bpm`).
    * Relative date anchoring (*"yesterday I forgot..."*).
  * `src/core/parser/parseEntry.ts` — Unified pipeline: `rawInput` → `piiScrubber` → `redFlagCheck` → LLM call (or local mock fallback for demo mode) → schema validation.
  * `.env.example` — Document environment variables for the API proxy or user-supplied key (never commit live keys).
* **Exit Criteria (Milestone 2):** All 5–7 scenarios in `tests/negation.test.ts` pass (negations, omitted fields, bilingual phrasing, vitals shorthand, and red-flag triggers).

---

### Phase 3: Zero-Guilt UI & Cross-Device Accessibility (Week 3 | ~12 hrs)
**Goal:** Complete the 3-tab interface that works equally well for 15-second voice notes and nonverbal text-first days.

* **Key Files:**
  * `src/styles/global.css` — Calm, low-contrast, zero-guilt styling (no streaks, no red failure badges).
  * `src/components/RedFlagBanner.tsx` — Neutral, accessible `112 / 1177` banner driven by `redFlagCheck.ts`.
  * `src/components/LogView.tsx` — Primary mic button + equal-footing **Type instead** box, soft status chips (`Morning ✓`, `Evening ○`), one-tap **Low Energy** check-in, and quick-append chips for nonverbal days.
  * `src/components/SetupView.tsx` — Manage `med_schedule_history` (routine vs. PRN, aliases, `effective_from`), toggle `PII Scrubber` & report language, **Load Demo Data**, and 1-click UTF-8 JSON export/import.
  * `src/App.tsx` — Lightweight 3-tab shell (`Log` | `Setup` | `Report`) + optional `OveMascot` SVG state toggle (`sleepy` / `attentive`).
* **Exit Criteria (Milestone 3):** You can log a full day via voice or text on both Kubuntu (Chrome/Firefox) and iPhone (Safari), export the JSON, and import it on the other device without losing data.

---

### Phase 4: Report Engine, A4 Print & PWA Deployment (Week 4 | ~10 hrs)
**Goal:** Generate clinician-ready, grayscale-friendly A4 PDF reports and install StillaLog as an offline-capable PWA.

* **Key Files:**
  * `src/core/report/aggregator.ts` — Pure deterministic TypeScript math:
    * Filters `!== null` for averages and sample sizes (`6.8 h (18 of 30 logged days)`).
    * Audit rule validation: `Taken + Skipped + Unlogged = Window`.
    * Calculates **median** + min–max range for `meds_time`.
    * Aggregates `vitals` (mean, min–max, `n=X`) and `doctor_questions` with `data_ref` links.
  * `src/core/report/printTemplate.ts` — Renders EN/SV **Page 1** (*Besöksunderlag* with dual dates: `Period` vs. `Skapad`) and automatic **Page 2 overflow** (*Frågor till läkaren* when >3 questions, plus lined area for *Överenskommelse & planering*).
  * `src/styles/print.css` — `@media print` A4 layout rules using grayscale-safe patterns (45° hatch for `null`, open circle `○` for `0 h`, `×` for skipped).
  * `src/components/ReportView.tsx` — Window selector (`7d` / `30d` / `90d` / `180d` / `365d`), live preview, and **Print / Save PDF** trigger.
  * `public/manifest.json`, `public/sw.js`, `public/icons/` — Offline caching and Home Screen install assets (192×192 and 512×512 PNGs).
* **Exit Criteria (Milestone 4):** Report prints cleanly in black & white on A4 from Windows Edge/Chrome, Kubuntu, and iOS Safari. PWA installs to iPhone Home Screen and works offline.

---

## 3. Definition of Done (MVP vs. Backlog)

| Keep in MVP (Weeks 1–4) | Defer to Post-MVP Backlog |
| :--- | :--- |
| 3-tab UI (`Log`, `Setup`, `Report`) | Multi-user onboarding goal-picker & auto-offer prompts |
| Personal `med_schedule_history` with aliases & `effective_from` | Full automated FASS.se API integration |
| Strict `null` / `0` / `[]` parsing + `vitals` | Cloud sync / user accounts / backend DB |
| Deterministic `112 / 1177` check + local PII scrubber | Automated doctor portal sharing |
| 7d–365d report + Page 2 overflow + `@media print` | Advanced longitudinal SVG sparklines |

---

## 4. Senior Dev Recommendations & Guardrails

1. **Do not expose API keys in the static bundle:** For your public GitHub Pages / Vercel deploy, use a **mock parser mode** when no API key is configured, and let users paste a local key in `SetupView` (stored only in their browser) or route through a tiny serverless function.
2. **Test iOS Safari early:** iOS Safari handles microphone permissions and `localStorage` eviction differently than Kubuntu Chrome. Test Phase 3 on your iPhone immediately and pin StillaLog to your Home Screen.
3. **Keep `aggregator.ts` 100% LLM-free:** Never ask the LLM to calculate averages, medians, or percentages. Let TypeScript compute all math and pass the tiny summary JSON to the LLM strictly for narrative phrasing.