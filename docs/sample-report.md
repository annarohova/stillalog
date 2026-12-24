# StillaLog — Reference A4 Clinical Report Wireframe (EN / SV)

## Page 1 — Besöksunderlag / Visit Summary (A4 Portrait, 15 mm margins)

- **Zone 0A (Header)**: Patient alias (optional) | Period (*Händelsedatum*) | Generated (*Dokumentationsdatum*) | SV / EN
- **Zone 0B (Data Coverage & Safety)**: `Logged: 21 / 30 d · Sleep: 18 / 30 d · Meds: 24 / 30 d · Low-energy: 3` + Conditional neutral `112 / 1177` notice.
- **Zone 1 (1. Medications & Adherence)**:
  - FASS.se table (`Verksam substans · Beredningsform · Styrka`, Taken, Skipped, Unlogged, median Intake Time + min–max range)
  - PRN / *Vid behov* inline counts with reasons
  - Grayscale SVG Adherence Strip (`Taken` solid dark, `Skipped` crisp `×`, `Unlogged (null)` 45° diagonal hatch, dashed dose-change marker) + Audit Closure verification (`Taken + Skipped + Unlogged = Window`)
- **Zone 2 (2. Sleep & Energy)**:
  - `Avg sleep (N of Window d) | Min–Max | Energy | Δ vs prior`
  - Grayscale SVG chart: broken line (never drops to 0 across `null`), 45° hatched `Gap (null)`, hollow ring `○ 0 h!` for confirmed 0h sleep, aligned Energy 1–5 dot track, vertical dashed dose-change line.
- **Zone 3 (3. Cravings, Triggers & Coping) & Zone 4 (4. Symptoms, Side Effects & Vitals)**:
  - Left: Logged episodes, horizontal grayscale trigger bars, *What helped* coping summary.
  - Right: Symptoms table (`Days | Trend`), reflection line, and **Blood Pressure & Pulse (`vitals`)** inline strip (`BP: 124/80 avg (118–132 / 76–86, n=7) · Pulse: 76 bpm`; monthly min–mean–max ranges on 90–365d reports).
- **Zone 5 (Questions Slot & EU MDR Footer)**:
  - Inline checkboxes if ≤3 brief questions; otherwise pointer `→ Se sida 2: N frågor`.
  - Mandatory footer: *Personligt besöksunderlag — inte en medicinteknisk produkt (ej diagnos, ej dosrekommendation).*

## Page 2 — Frågor till läkaren / Questions for Doctor (Automatic Overflow)

- **Zone P2-A**: Linked Header (*Bilaga till Sida 1*, matching Period & Generated Date).
- **Zone P2-B**: Priority 1 — Top Priority Today (`□` checkboxes + context + data refs).
- **Zone P2-C**: Priority 2 — Additional Questions (`□` checkboxes).
- **Zone P2-D**: *Överenskommelse & Nästa steg* (handwriting lines for *Läkemedelsförändring* and *Uppföljning / Återbesök*).
