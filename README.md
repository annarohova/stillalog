# StillaLog

**Zero-friction, local-first voice and text daily log to clinician-ready EN/SV A4 visit summary PWA.**

Designed for AuDHD zero-guilt tracking, post-discharge recovery, addiction/craving reflection, and stimulant titration vitals (blood pressure & pulse) across **iPhone (Safari PWA)** and **Linux / Kubuntu / Windows**.

## Core Architecture

1. **Audio / Text Parser (`src/core/parser/`)**: Multilingual input (Ukrainian / English / Swedish) via voice dictation, recorded audio, or text-first quick chips → local PII scrubber → deterministic `112 / 1177` red-flag check → strict null-safe JSON parsing (`null` vs `0` vs `[]`).
2. **Local-First Storage (`src/core/storage/`)**: Browser-only `localStorage` + IndexedDB mirror with zero cloud lock-in and conflict-free UTF-8 JSON export/import merge across iPhone and Linux.
3. **Deterministic Report Engine (`src/core/report/`)**: 100% deterministic TypeScript aggregation (no LLM math) enforcing `Taken + Skipped + Unlogged = Window`, scaling cleanly from `7d` to `365d`, with grayscale-safe A4 `@media print` output and automatic **Page 2 overflow** (*Frågor till läkaren* / *Questions for Doctor*).

## Non-Diagnostic Framing (EU MDR / GDPR)

> **Personligt besöksunderlag — inte en medicinteknisk produkt (ej diagnos, ej dosrekommendation).**
>
> StillaLog is a personal journaling and visit-preparation aid—not a medical device under EU MDR 2017/745. It does not diagnose conditions, calculate or recommend medication dosages, or replace clinical evaluation. Any `112` / `1177` notice is strictly a neutral reminder to contact standard Swedish healthcare services.

## Scripts

- `npm run dev` — Run full-stack Express + Vite dev server on port 3000
- `npm run build` — Build production client bundle
- `npm run test` — Run deterministic unit tests (`nullEvals`, `negation`, `jsonMerge`)
- `npm run lint` — TypeScript strict type-check (`tsc --noEmit`)
