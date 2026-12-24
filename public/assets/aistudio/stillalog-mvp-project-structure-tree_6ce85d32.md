# StillaLog MVP: Project Structure Tree

A clean, lightweight, local-first PWA structure built with **Vite + React + TypeScript**. Designed for single-user personal MVP use across **iPhone, Kubuntu, and Windows**, with strict `null` semantics and zero cloud lock-in.

---

## Directory & File Tree

```text
stillalog/
├── .github/
│   └── workflows/               # (optional later for auto-deploying the PWA)
├── docs/
│   ├── architecture.md          # Short overview of the 3-layer architecture
│   └── sample-report.md         # Text wireframe of the 1-page EN/SV report + Page 2
├── public/
│   ├── icons/                   # PWA icons (192x192, 512x512 — e.g., Ove skarven)
│   ├── manifest.json            # Installable PWA manifest (iPhone / Kubuntu / Windows)
│   └── sw.js                    # Service Worker for offline caching
├── src/
│   ├── components/
│   │   ├── LogView.tsx          # Home: mic + equal-footing text input + soft chips + Low Energy
│   │   ├── SetupView.tsx        # Meds (routine / PRN), aliases, vitals, JSON export/import
│   │   ├── ReportView.tsx       # Window selector (7d–365d), EN/SV preview, Print/PDF
│   │   └── RedFlagBanner.tsx    # Neutral 112 / 1177 banner for deterministic red-flag keywords
│   ├── core/
│   │   ├── parser/
│   │   │   ├── piiScrubber.ts   # Local replacement of names/clinics with [NAME]/[CLINIC]
│   │   │   ├── redFlagCheck.ts  # Deterministic keyword check (SV/EN/UK) for 112 / 1177
│   │   │   ├── llmPrompt.ts     # System prompt (macros, null / [] / 0, relative dates)
│   │   │   └── parseEntry.ts    # Unified parsing pipeline (voice or text → strict JSON)
│   │   ├── storage/
│   │   │   ├── db.ts            # localStorage / IndexedDB read/write wrapper
│   │   │   └── jsonMerge.ts     # UTF-8 export/import with conflict-free timestamp merge
│   │   └── report/
│   │       ├── aggregator.ts    # Deterministic math: excludes null, median meds_time, BP/pulse
│   │       └── printTemplate.ts # Generates Page 1 (Brief) & Page 2 (Questions for Doctor)
│   ├── data/
│   │   ├── demoData.ts          # Synthetic 7d/30d dataset ("Load Demo Data")
│   │   └── fassReference.ts     # Personal medication & alias dictionary (Elvanse, Alvedon, etc.)
│   ├── types/
│   │   └── schema.ts            # Strict TypeScript interfaces: LogEntry, MedSchedule, Vitals
│   ├── styles/
│   │   ├── global.css           # Minimalist AuDHD zero-guilt UI styles
│   │   └── print.css            # @media print rules for grayscale A4 printing
│   ├── App.tsx                  # 3-tab shell: Log | Setup | Report
│   └── main.tsx                 # App entry point
├── tests/
│   ├── nullEvals.test.ts        # Verifies sleep_hours: null never becomes 0
│   ├── negation.test.ts         # "didn't sleep" (0) vs omitted (null) vs "didn't take meds" ([])
│   └── jsonMerge.test.ts        # Conflict-free merge across iPhone, Kubuntu, and Windows
├── .env.example                 # Template for optional API key (no live keys!)
├── .gitignore                   # Ignores .env, node_modules/, dist/, *.local, *.json.bak
├── index.html                   # Root HTML document
├── package.json                 # Dependencies & scripts
├── tsconfig.json                # Strict TypeScript configuration
└── README.md                    # Overview + EU MDR / non-diagnostic disclaimer
```

---

## Quick Scaffold Command (Linux / Kubuntu / VS Code Terminal)

Run this single command to generate every folder and empty file in one second:

```bash
mkdir -p stillalog/{.github/workflows,docs,public/icons,src/{components,core/{parser,storage,report},data,types,styles},tests} && \
touch stillalog/docs/{architecture.md,sample-report.md} \
stillalog/public/{manifest.json,sw.js} \
stillalog/src/components/{LogView.tsx,SetupView.tsx,ReportView.tsx,RedFlagBanner.tsx} \
stillalog/src/core/parser/{piiScrubber.ts,redFlagCheck.ts,llmPrompt.ts,parseEntry.ts} \
stillalog/src/core/storage/{db.ts,jsonMerge.ts} \
stillalog/src/core/report/{aggregator.ts,printTemplate.ts} \
stillalog/src/data/{demoData.ts,fassReference.ts} \
stillalog/src/types/schema.ts \
stillalog/src/styles/{global.css,print.css} \
stillalog/src/{App.tsx,main.tsx} \
stillalog/tests/{nullEvals.test.ts,negation.test.ts,jsonMerge.test.ts} \
stillalog/{.env.example,.gitignore,index.html,package.json,tsconfig.json,README.md}
```