# StillaLog Three-Layer Architecture

StillaLog avoids the shallow single-prompt wrapper pattern by isolating ingestion, local-first storage, and deterministic clinical aggregation into three independent layers protected by cross-cutting safety guardrails.

## Layer 1 — Audio & Text Parser (`src/core/parser/`)
- **Equal-footing voice & text input**: 15-second voice dictation (Web Speech API + MediaRecorder audio fallback) sits alongside a lightweight multiline text box and one-tap nonverbal quick chips.
- **Local PII Scrubber (`piiScrubber.ts`)**: Runs locally before any optional API call to strip Swedish personnummer, emails, phone numbers, clinician names, and configured clinics (`[NAME]`, `[CLINIC]`).
- **Deterministic Red-Flag Check (`redFlagCheck.ts`)**: Synchronous SV/EN/UK keyword and extreme vitals check immediately surfacing neutral `112` / `1177` reminders without waiting for the LLM.
- **Strict Null Semantics (`llmPrompt.ts`, `parseEntry.ts`)**:
  - Omitted sleep → `null`; confirmed sleepless night → `0`.
  - Omitted medications → `null`; explicitly skipped all meds → `[]`.
  - Pulse-only vitals → `bp_systolic: null`, `bp_diastolic: null`.

## Layer 2 — Local-First Storage (`src/core/storage/`)
- **Browser-only persistence (`db.ts`)**: `localStorage` primary store with asynchronous IndexedDB mirror—zero cloud accounts, zero vendor lock-in.
- **Conflict-Free Cross-Device Sync (`jsonMerge.ts`)**: UTF-8 JSON export/import preserves Swedish (`å, ä, ö`) and Ukrainian Cyrillic characters and merges cleanly across iPhone Safari, Linux/Kubuntu, and Windows by `id` and latest `updated_at`.

## Layer 3 — Deterministic Report Engine (`src/core/report/`)
- **Zero LLM Math (`aggregator.ts`)**: All means, medians, sample sizes (`n=X`), prior-period deltas, and adherence audit checks (`Taken + Skipped + Unlogged = Window`) are computed deterministically in TypeScript.
- **Adaptive Multi-Period Scaling**: Scales cleanly across `7d`, `30d`, `90d` (13 weekly buckets), `180d` (6 monthly buckets), and `365d` (12 monthly buckets) with monthly BP/pulse ranges alongside dose-change markers.
- **A4 Grayscale Print & Page 2 Overflow (`printTemplate.ts`, `print.css`)**: Automatically splits onto Page 2 (*Frågor till läkaren* / *Questions for Doctor*) when more than 3 questions or >6 lines accumulate, keeping Page 1 crisp for a 2–5 minute consultation.
