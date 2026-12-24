import React, { useMemo, useState } from 'react';
import { Plus, Printer, Trash2 } from 'lucide-react';
import type {
  AggregatedReport,
  AppSettings,
  DoctorQuestion,
  LogEntry,
  MedScheduleItem,
  ReportLanguage,
  ReportWindow,
} from '../types/schema';
import { aggregateReport } from '../core/report/aggregator';
import {
  CLINICAL_LABELS,
  formatDeltaHours,
  formatSobrietySummary,
  formatVitalsInlineStrip,
} from '../core/report/printTemplate';

interface ReportViewProps {
  entries: LogEntry[];
  medSchedule: MedScheduleItem[];
  standaloneQuestions: DoctorQuestion[];
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
  onUpdateStandaloneQuestions: (next: DoctorQuestion[]) => void;
  onLoadDemoData: () => void;
}

const WINDOW_OPTIONS: Array<{ value: ReportWindow; label: string }> = [
  { value: 7, label: '7d' },
  { value: 30, label: '30d' },
  { value: 90, label: '90d' },
  { value: 180, label: '180d' },
  { value: 365, label: '365d' },
];

/**
 * Grayscale-Safe Inline SVG Adherence Strip (WCAG 2.1 print compliant):
 * - Solid dark fill = Taken
 * - Crisp X in white cell = Explicitly Skipped
 * - 45° diagonal hatch = Unlogged (null)
 * - Dashed vertical marker = Dose change
 */
const AdherenceStripSvg: React.FC<{
  report: AggregatedReport;
  lang: ReportLanguage;
}> = ({ report, lang }) => {
  const primaryRow = report.routineMeds[0];
  if (!primaryRow) return null;

  const labels = CLINICAL_LABELS[lang];
  const isLongitudinal = report.windowDays >= 90 && primaryRow.weeklyPctBuckets;

  if (isLongitudinal && primaryRow.weeklyPctBuckets) {
    const buckets = primaryRow.weeklyPctBuckets;
    const width = 720;
    const height = 46;
    const padX = 4;
    const gap = 4;
    const cellW = Math.max(12, (width - padX * 2 - gap * (buckets.length - 1)) / buckets.length);

    return (
      <div className="mt-2">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-11" role="img" aria-label={labels.adherenceStripLabel}>
          <defs>
            <pattern id="hatch-adh-long" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="5" stroke="#555555" strokeWidth="1.2" />
            </pattern>
          </defs>
          {buckets.map((b, idx) => {
            const x = padX + idx * (cellW + gap);
            const barH = 22;
            const fillH = b.pct !== null ? Math.max(2, Math.round((b.pct / 100) * barH)) : 0;
            return (
              <g key={`${b.label}-${idx}`}>
                <rect
                  x={x}
                  y={6}
                  width={cellW}
                  height={barH}
                  fill={b.pct === null ? 'url(#hatch-adh-long)' : '#FFFFFF'}
                  stroke="#333333"
                  strokeWidth="0.9"
                />
                {b.pct !== null && (
                  <rect
                    x={x}
                    y={6 + (barH - fillH)}
                    width={cellW}
                    height={fillH}
                    fill="#1F2422"
                  />
                )}
                {b.hasDoseChange && (
                  <line
                    x1={x + cellW / 2}
                    y1={1}
                    x2={x + cellW / 2}
                    y2={30}
                    stroke="#000000"
                    strokeWidth="1.2"
                    strokeDasharray="2 2"
                  />
                )}
                <text x={x + cellW / 2} y={40} textAnchor="middle" fontSize="8" fill="#333333">
                  {b.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    );
  }

  const cells = primaryRow.dailyStates;
  const width = 720;
  const height = 40;
  const gap = 3;
  const cellW = Math.min(24, (width - gap * (cells.length - 1)) / cells.length);
  const totalW = cells.length * cellW + (cells.length - 1) * gap;

  return (
    <div className="mt-2">
      <svg viewBox={`0 0 ${Math.max(width, totalW + 8)} ${height}`} className="w-full h-10" role="img" aria-label={labels.adherenceStripLabel}>
        <defs>
          <pattern id="hatch-adh-daily" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="5" stroke="#555555" strokeWidth="1.2" />
          </pattern>
        </defs>
        {cells.map((c, idx) => {
          const x = 2 + idx * (cellW + gap);
          const y = 14;
          const h = 18;
          return (
            <g key={c.date}>
              {c.isDoseChange && (
                <>
                  <line
                    x1={x - 1.5}
                    y1={2}
                    x2={x - 1.5}
                    y2={36}
                    stroke="#000000"
                    strokeWidth="1.2"
                    strokeDasharray="2.5 2"
                  />
                  <text x={x + 2} y={9} fontSize="7.5" fontWeight="600" fill="#111111">
                    {labels.doseChangeLabel}
                  </text>
                </>
              )}
              {c.state === 'taken' && (
                <rect x={x} y={y} width={cellW} height={h} fill="#1E2321" stroke="#1E2321" strokeWidth="0.9" />
              )}
              {c.state === 'skipped' && (
                <g>
                  <rect x={x} y={y} width={cellW} height={h} fill="#FFFFFF" stroke="#1E2321" strokeWidth="1" />
                  <line x1={x + 3} y1={y + 3} x2={x + cellW - 3} y2={y + h - 3} stroke="#111111" strokeWidth="1.4" />
                  <line x1={x + cellW - 3} y1={y + 3} x2={x + 3} y2={y + h - 3} stroke="#111111" strokeWidth="1.4" />
                </g>
              )}
              {c.state === 'unlogged' && (
                <rect
                  x={x}
                  y={y}
                  width={cellW}
                  height={h}
                  fill="url(#hatch-adh-daily)"
                  stroke="#777777"
                  strokeWidth="0.8"
                />
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
};

/**
 * Grayscale-Safe Inline SVG Sleep & Energy Chart:
 * - Daily (7d/30d): broken solid line + filled dots, 45° hatched Gap (null) bands,
 *   hollow ring (○) 0 h! confirmed zero markers, 7-9h reference band, 7d moving avg (30d),
 *   vertical dashed dose-change line, and aligned Energy 1–5 dot track below.
 * - Weekly/Monthly (90d/180d/365d): min–max range stems + bold mean dot + hatched low-coverage (<2d) + n= labels.
 */
const SleepEnergyChartSvg: React.FC<{
  report: AggregatedReport;
  lang: ReportLanguage;
}> = ({ report, lang }) => {
  const labels = CLINICAL_LABELS[lang];
  const width = 720;
  const height = 148;
  const padL = 34;
  const padR = 14;
  const padT = 14;
  const sleepPlotH = 82; // y from 14..96 (10h -> 0h)
  const energyTrackY = 122; // aligned bottom track for energy 1..5
  const plotW = width - padL - padR;

  const yForHours = (h: number) => padT + sleepPlotH - (Math.min(10.5, Math.max(0, h)) / 10.5) * sleepPlotH;

  if (report.granularity !== 'daily' && report.sleepBuckets.length > 0) {
    const buckets = report.sleepBuckets;
    const stepX = plotW / Math.max(1, buckets.length);

    return (
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-36" role="img" aria-label={labels.block2Title}>
        <defs>
          <pattern id="hatch-sleep-bucket" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="6" stroke="#7A7A7A" strokeWidth="1" />
          </pattern>
        </defs>
        {/* 7–9h healthy reference band */}
        <rect
          x={padL}
          y={yForHours(9)}
          width={plotW}
          height={yForHours(7) - yForHours(9)}
          fill="#EFEFEF"
        />
        {[10, 7, 0].map((hr) => (
          <g key={hr}>
            <line x1={padL} y1={yForHours(hr)} x2={width - padR} y2={yForHours(hr)} stroke="#D5D5D5" strokeWidth="0.7" />
            <text x={padL - 5} y={yForHours(hr) + 3} textAnchor="end" fontSize="8" fill="#444444">
              {hr}h
            </text>
          </g>
        ))}

        {buckets.map((b, idx) => {
          const cx = padL + idx * stepX + stepX / 2;
          const colW = Math.min(26, stepX * 0.6);
          return (
            <g key={`${b.label}-${idx}`}>
              {b.lowCoverage && (
                <rect
                  x={cx - colW / 2}
                  y={padT}
                  width={colW}
                  height={sleepPlotH}
                  fill="url(#hatch-sleep-bucket)"
                  opacity="0.55"
                />
              )}
              {b.hasDoseChange && (
                <line
                  x1={cx}
                  y1={padT - 4}
                  x2={cx}
                  y2={padT + sleepPlotH + 4}
                  stroke="#111111"
                  strokeWidth="1.1"
                  strokeDasharray="3 2"
                />
              )}
              {b.min !== null && b.max !== null && b.mean !== null && (
                <>
                  <line
                    x1={cx}
                    y1={yForHours(b.max)}
                    x2={cx}
                    y2={yForHours(b.min)}
                    stroke="#222222"
                    strokeWidth="2"
                  />
                  <line x1={cx - 4} y1={yForHours(b.max)} x2={cx + 4} y2={yForHours(b.max)} stroke="#222222" strokeWidth="1.2" />
                  <line x1={cx - 4} y1={yForHours(b.min)} x2={cx + 4} y2={yForHours(b.min)} stroke="#222222" strokeWidth="1.2" />
                  <circle cx={cx} cy={yForHours(b.mean)} r="3.6" fill="#111111" />
                </>
              )}
              <text x={cx} y={padT + sleepPlotH + 14} textAnchor="middle" fontSize="8" fill="#222222">
                {b.label}
              </text>
              <text x={cx} y={padT + sleepPlotH + 25} textAnchor="middle" fontSize="7.2" fill="#555555">
                n={b.loggedCount}
              </text>
            </g>
          );
        })}
      </svg>
    );
  }

  // Daily chart (7d or 30d)
  const pts = report.sleepDailyPoints;
  const n = pts.length;
  const xForIdx = (i: number) => (n <= 1 ? padL + plotW / 2 : padL + (i / (n - 1)) * plotW);

  // Build broken line segments (NEVER connect across null gaps!)
  const segments: Array<Array<{ x: number; y: number }>> = [];
  let currentSeg: Array<{ x: number; y: number }> = [];

  pts.forEach((p, idx) => {
    if (p.sleepHours !== null) {
      currentSeg.push({ x: xForIdx(idx), y: yForHours(p.sleepHours) });
    } else if (currentSeg.length > 0) {
      segments.push(currentSeg);
      currentSeg = [];
    }
  });
  if (currentSeg.length > 0) segments.push(currentSeg);

  // Find contiguous null gap spans for 45° diagonal hatch bands
  const gapSpans: Array<{ startIdx: number; endIdx: number }> = [];
  let gapStart: number | null = null;
  pts.forEach((p, idx) => {
    if (p.sleepHours === null) {
      if (gapStart === null) gapStart = idx;
    } else if (gapStart !== null) {
      gapSpans.push({ startIdx: gapStart, endIdx: idx - 1 });
      gapStart = null;
    }
  });
  if (gapStart !== null) gapSpans.push({ startIdx: gapStart, endIdx: n - 1 });

  // 7-day moving avg path for 30d window
  const maPath =
    report.windowDays === 30
      ? pts
          .map((p, idx) => (p.movingAvg7d !== null ? `${xForIdx(idx)},${yForHours(p.movingAvg7d)}` : null))
          .filter(Boolean)
          .join(' ')
      : '';

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-36" role="img" aria-label={labels.block2Title}>
      <defs>
        <pattern id="hatch-sleep-null" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="6" stroke="#888888" strokeWidth="1" />
        </pattern>
      </defs>

      {/* 7–9h reference band */}
      <rect
        x={padL}
        y={yForHours(9)}
        width={plotW}
        height={yForHours(7) - yForHours(9)}
        fill="#F0F2F0"
      />
      <text x={padL - 5} y={yForHours(8) + 3} textAnchor="end" fontSize="7.5" fill="#555555">
        7–9h
      </text>

      {/* Horizontal reference gridlines */}
      {[10, 0].map((hr) => (
        <g key={hr}>
          <line x1={padL} y1={yForHours(hr)} x2={width - padR} y2={yForHours(hr)} stroke="#CCCCCC" strokeWidth="0.8" />
          <text x={padL - 5} y={yForHours(hr) + 3} textAnchor="end" fontSize="8" fill="#333333">
            {hr}h
          </text>
        </g>
      ))}

      {/* 45° hatched Gap (null) bands */}
      {gapSpans.map((g, i) => {
        const halfStep = n > 1 ? plotW / (2 * (n - 1)) : 12;
        const x1 = Math.max(padL, xForIdx(g.startIdx) - halfStep * 0.65);
        const x2 = Math.min(width - padR, xForIdx(g.endIdx) + halfStep * 0.65);
        const spanW = Math.max(6, x2 - x1);
        const showLabel = spanW >= 54;
        return (
          <g key={`gap-${i}`}>
            <rect
              x={x1}
              y={padT}
              width={spanW}
              height={sleepPlotH}
              fill="url(#hatch-sleep-null)"
              opacity="0.55"
            />
            {showLabel && (
              <>
                <rect
                  x={x1 + spanW / 2 - 28}
                  y={padT + sleepPlotH / 2 - 7}
                  width={56}
                  height={13}
                  fill="#FFFFFF"
                  fillOpacity="0.88"
                />
                <text
                  x={x1 + spanW / 2}
                  y={padT + sleepPlotH / 2 + 2.5}
                  textAnchor="middle"
                  fontSize="7.2"
                  fill="#222222"
                >
                  {labels.gapNullLabel}
                </text>
              </>
            )}
          </g>
        );
      })}

      {/* Dose-change vertical dashed marker */}
      {pts.map((p, idx) =>
        p.isDoseChange ? (
          <g key={`dc-${p.date}`}>
            <line
              x1={xForIdx(idx)}
              y1={padT - 6}
              x2={xForIdx(idx)}
              y2={energyTrackY + 8}
              stroke="#111111"
              strokeWidth="1.2"
              strokeDasharray="3 2.5"
            />
          </g>
        ) : null,
      )}

      {/* Subtle 7-day moving average line on 30d */}
      {maPath && (
        <polyline
          points={maPath}
          fill="none"
          stroke="#777777"
          strokeWidth="1.1"
          strokeDasharray="3 2"
        />
      )}

      {/* Broken solid sleep segments */}
      {segments.map((seg, idx) =>
        seg.length >= 2 ? (
          <polyline
            key={`seg-${idx}`}
            points={seg.map((pt) => `${pt.x},${pt.y}`).join(' ')}
            fill="none"
            stroke="#111111"
            strokeWidth="1.75"
          />
        ) : null,
      )}

      {/* Data points: filled dot for >0, hollow ring ○ + 0 h! for explicit confirmed 0 */}
      {pts.map((p, idx) => {
        if (p.sleepHours === null) return null;
        const cx = xForIdx(idx);
        const cy = yForHours(p.sleepHours);
        if (p.sleepHours === 0) {
          return (
            <g key={`pt-${p.date}`}>
              <circle cx={cx} cy={cy} r="4" fill="#FFFFFF" stroke="#000000" strokeWidth="1.8" />
              <text x={cx + 7} y={cy - 3} fontSize="8" fontWeight="700" fill="#000000">
                {labels.confirmedZeroLabel}
              </text>
            </g>
          );
        }
        return <circle key={`pt-${p.date}`} cx={cx} cy={cy} r="2.8" fill="#111111" />;
      })}

      {/* Bottom aligned Energy 1–5 dot track */}
      <line x1={padL} y1={energyTrackY - 8} x2={width - padR} y2={energyTrackY - 8} stroke="#E2E2E2" strokeWidth="0.8" />
      <text x={padL - 5} y={energyTrackY + 3} textAnchor="end" fontSize="7.5" fill="#444444">
        E1–5
      </text>
      {pts.map((p, idx) => {
        if (p.energyLevel === null) return null;
        const cx = xForIdx(idx);
        const r = 1.6 + p.energyLevel * 0.65;
        return (
          <circle
            key={`en-${p.date}`}
            cx={cx}
            cy={energyTrackY}
            r={r}
            fill={p.energyLevel <= 2 ? '#FFFFFF' : '#222222'}
            stroke="#222222"
            strokeWidth="1.1"
          />
        );
      })}

      {/* X-axis start / mid / end dates */}
      {pts.length > 0 && (
        <>
          <text x={padL} y={height - 4} textAnchor="start" fontSize="7.5" fill="#555555">
            {pts[0].date}
          </text>
          <text x={padL + plotW / 2} y={height - 4} textAnchor="middle" fontSize="7.5" fill="#555555">
            {pts[Math.floor(pts.length / 2)].date}
          </text>
          <text x={width - padR} y={height - 4} textAnchor="end" fontSize="7.5" fill="#555555">
            {pts[pts.length - 1].date}
          </text>
        </>
      )}
    </svg>
  );
};

export const ReportView: React.FC<ReportViewProps> = ({
  entries,
  medSchedule,
  standaloneQuestions,
  settings,
  onUpdateSettings,
  onUpdateStandaloneQuestions,
  onLoadDemoData,
}) => {
  const [windowDays, setWindowDays] = useState<ReportWindow>(30);
  const [showVitalsOverride, setShowVitalsOverride] = useState<boolean>(settings.vitals_enabled);
  const [showQuestionEditor, setShowQuestionEditor] = useState(false);
  const [newQText, setNewQText] = useState('');
  const [newQContext, setNewQContext] = useState('');
  const [newQPriority, setNewQPriority] = useState<1 | 2>(1);

  const lang = settings.report_language;
  const labels = CLINICAL_LABELS[lang];

  const report = useMemo(
    () =>
      aggregateReport({
        entries,
        medSchedule,
        standaloneQuestions,
        windowDays,
      }),
    [entries, medSchedule, standaloneQuestions, windowDays],
  );

  const vitalsInlineStr = useMemo(
    () => formatVitalsInlineStrip(report, lang),
    [report, lang],
  );
  const sobrietyInlineStr = useMemo(
    () => formatSobrietySummary(report, lang),
    [report, lang],
  );

  const priority1Questions = report.questions.filter((q) => q.priority === 1);
  const priority2Questions = report.questions.filter((q) => q.priority === 2);
  const maxTriggerCount = Math.max(1, ...report.triggers.map((t) => t.count));

  const handleAddQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newQText.trim()) return;
    const item: DoctorQuestion = {
      id: `dq-${Date.now()}`,
      question: newQText.trim(),
      context: newQContext.trim() || null,
      priority: newQPriority,
      data_ref: `${report.periodStart} – ${report.periodEnd}`,
      date_added: new Date().toISOString().slice(0, 10),
    };
    onUpdateStandaloneQuestions([item, ...standaloneQuestions]);
    setNewQText('');
    setNewQContext('');
  };

  const handleRemoveQuestion = (id: string) => {
    onUpdateStandaloneQuestions(standaloneQuestions.filter((q) => q.id !== id));
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-24 md:pb-12">
      {/* Screen-only Report Controls Toolbar */}
      <div className="no-print rounded-2xl border border-[#2E435A] bg-[#1C2A3B] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            {/* Period Window Segmented Control */}
            <div
              role="group"
              aria-label="Report time window"
              className="inline-flex items-center rounded-xl border border-[#2A3D52] bg-[#141F2D] p-1"
            >
              {WINDOW_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setWindowDays(opt.value)}
                  className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
                    windowDays === opt.value
                      ? 'bg-[#24364A] text-[#F5C954] shadow-xs'
                      : 'text-[#A8BCC9] hover:text-[#EBF1F5]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Bilingual SV / EN Toggle */}
            <div
              role="group"
              aria-label="Report language"
              className="inline-flex items-center rounded-xl border border-[#2A3D52] bg-[#141F2D] p-1"
            >
              <button
                type="button"
                onClick={() => onUpdateSettings({ ...settings, report_language: 'sv' })}
                className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
                  lang === 'sv'
                    ? 'bg-[#24364A] text-[#F5C954] shadow-xs'
                    : 'text-[#A8BCC9] hover:text-[#EBF1F5]'
                }`}
              >
                SV
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ ...settings, report_language: 'en' })}
                className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
                  lang === 'en'
                    ? 'bg-[#24364A] text-[#F5C954] shadow-xs'
                    : 'text-[#A8BCC9] hover:text-[#EBF1F5]'
                }`}
              >
                EN
              </button>
            </div>

            {/* Vitals Strip Toggle */}
            <button
              type="button"
              onClick={() => setShowVitalsOverride((v) => !v)}
              className={`min-h-[40px] rounded-xl border px-3.5 py-2 text-xs font-medium whitespace-nowrap ${
                showVitalsOverride
                  ? 'border-[#C99B3E]/80 bg-[#F5C954]/14 text-[#F8DF8E]'
                  : 'border-[#354C64] bg-[#24364A] text-[#A8BCC9] hover:text-[#EBF1F5]'
              }`}
            >
              Vitals {showVitalsOverride ? '✓' : 'off'}
            </button>

            <button
              type="button"
              onClick={() => setShowQuestionEditor((v) => !v)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#354C64] bg-[#24364A] px-3.5 py-2 text-xs font-medium text-[#EBF1F5] hover:bg-[#2C4159] whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5 text-[#F5C954]" aria-hidden="true" />
              Doctor Qs ({report.questions.length})
            </button>
          </div>

          <div className="flex items-center gap-2">
            {entries.length === 0 && (
              <button
                type="button"
                onClick={onLoadDemoData}
                className="min-h-[44px] rounded-xl border border-[#354C64] bg-[#24364A] px-4 py-2 text-xs font-semibold text-[#F8DF8E] hover:bg-[#2C4159] whitespace-nowrap"
              >
                Load Demo Data
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#F5C954] px-5 py-2.5 text-sm font-semibold text-[#141F2D] hover:bg-[#E5B33C] whitespace-nowrap"
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              Print / Save A4 PDF
            </button>
          </div>
        </div>

        {/* Report Page Layout Status Indicator */}
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[#2A3D52] pt-3 text-xs text-[#879EAE]">
          <span>
            Layout: <strong className="font-medium text-[#EBF1F5]">{report.totalPages} A4 {report.totalPages === 1 ? 'page' : 'pages'}</strong>
            {report.needsPageTwo
              ? ' (Page 2 auto-enabled because >3 doctor questions or extended context)'
              : ' (All blocks + inline questions fit on 1 page)'}
          </span>
          <span aria-hidden="true">·</span>
          <span>Granularity: {report.granularity}</span>
          <span aria-hidden="true">·</span>
          <span>WCAG Grayscale Print Ready</span>
        </div>

        {/* Inline Doctor Question Manager */}
        {showQuestionEditor && (
          <div className="mt-4 space-y-4 border-t border-[#2A3D52] pt-4">
            <form onSubmit={handleAddQuestion} className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
              <input
                type="text"
                required
                value={newQText}
                onChange={(e) => setNewQText(e.target.value)}
                placeholder="Add a question for your doctor..."
                className="min-h-[42px] rounded-xl border border-[#354C64] bg-[#141F2D] px-3.5 text-xs text-[#EBF1F5] placeholder:text-[#7E95A6] sm:col-span-5"
              />
              <input
                type="text"
                value={newQContext}
                onChange={(e) => setNewQContext(e.target.value)}
                placeholder="Short context (optional)"
                className="min-h-[42px] rounded-xl border border-[#354C64] bg-[#141F2D] px-3.5 text-xs text-[#EBF1F5] placeholder:text-[#7E95A6] sm:col-span-4"
              />
              <select
                value={newQPriority}
                onChange={(e) => setNewQPriority(Number(e.target.value) as 1 | 2)}
                aria-label="Question priority"
                className="min-h-[42px] rounded-xl border border-[#354C64] bg-[#141F2D] px-2.5 text-xs text-[#EBF1F5] sm:col-span-1"
              >
                <option value={1}>P1</option>
                <option value={2}>P2</option>
              </select>
              <button
                type="submit"
                className="min-h-[42px] rounded-xl bg-[#F5C954] px-4 text-xs font-semibold text-[#141F2D] hover:bg-[#E5B33C] sm:col-span-2"
              >
                Add
              </button>
            </form>

            {standaloneQuestions.length > 0 && (
              <div className="divide-y divide-[#2A3D52] text-xs">
                {standaloneQuestions.map((q) => (
                  <div key={q.id} className="flex items-center justify-between gap-3 py-2">
                    <div className="min-w-0">
                      <span className="font-mono-num font-semibold text-[#F5C954]">P{q.priority}</span>
                      <span className="mx-1.5 text-[#566F85]">·</span>
                      <span className="text-[#EBF1F5]">{q.question}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveQuestion(q.id)}
                      aria-label={`Remove question: ${q.question}`}
                      className="flex min-h-[32px] min-w-[32px] items-center justify-center rounded-lg text-[#879EAE] hover:bg-[#24364A] hover:text-[#EBF1F5]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ====================================================================
          A4 PAGE 1 — CLINICAL VISIT SUMMARY (Besöksunderlag / Visit Summary)
          ==================================================================== */}
      <article
        aria-label="A4 Clinical Visit Summary Page 1"
        className="a4-sheet rounded-xl p-6 sm:p-8 print:rounded-none"
      >
        {/* ZONE 0A: Header */}
        <header className="border-b-2 border-[#111614] pb-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-bold tracking-tight text-[#0E1311]">
              {labels.visitSummaryTitle}
            </h2>
            <span className="font-mono-num text-xs font-semibold text-[#2B3330]">
              {lang.toUpperCase()} · {windowDays}d
            </span>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#2F3734] font-mono-num">
            <span>
              <strong className="font-sans font-semibold">{labels.patientAliasLabel}:</strong>{' '}
              {settings.patient_alias || labels.noAliasPlaceholder}
            </span>
            <span aria-hidden="true">|</span>
            <span>
              <strong className="font-sans font-semibold">{labels.periodLabel}:</strong>{' '}
              {report.periodStart} – {report.periodEnd}
            </span>
            <span aria-hidden="true">|</span>
            <span>
              <strong className="font-sans font-semibold">{labels.generatedLabel}:</strong>{' '}
              {report.generatedDate}
            </span>
          </div>
        </header>

        {/* ZONE 0B: Data Coverage & Safety (0–10 s scan) */}
        <section className="a4-avoid-break mt-3 rounded border border-[#2A302D] bg-[#F7F8F7] px-3.5 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono-num text-[#111614]">
              <span className="font-sans font-semibold text-[#111614]">{labels.dataCoverageTitle}:</span>
              <span>
                {labels.loggedLabel}: <strong>{report.loggedDaysCount} / {report.windowDays} d</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {labels.sleepLabel}: <strong>{report.sleepLoggedDaysCount} / {report.windowDays} d</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {labels.medsLabel}: <strong>{report.medsLoggedDaysCount} / {report.windowDays} d</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {labels.lowEnergyLabel}: <strong>{report.lowEnergyCount}</strong>
              </span>
            </div>

            {report.highestRedFlag !== 'none' && (
              <span className="border border-[#111614] bg-white px-2 py-0.5 text-[10.5px] font-semibold text-[#111614]">
                ! {report.highestRedFlag === '112' ? labels.triageNotice112 : labels.triageNotice1177} ({report.redFlagCount}x)
              </span>
            )}
          </div>
        </section>

        {/* ZONE 1: 1. Medications & Adherence (10–30 s scan) */}
        <section className="a4-avoid-break mt-4 border-t border-[#1D2421] pt-2.5">
          <h3 className="text-xs font-bold text-[#0E1311]">{labels.block1Title}</h3>

          <div className="mt-2 overflow-x-auto">
            <table className="w-full border-collapse text-left text-[11px]">
              <thead>
                <tr className="border-b border-[#222222] text-[10px] font-semibold text-[#222222]">
                  <th className="py-1.5 pr-3">{labels.routineCol}</th>
                  <th className="py-1.5 px-2 text-right">{labels.takenCol}</th>
                  <th className="py-1.5 px-2 text-right">{labels.skippedCol}</th>
                  <th className="py-1.5 px-2 text-right">{labels.unloggedCol}</th>
                  <th className="py-1.5 pl-3 text-right">{labels.intakeTimeCol}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D8DDD9] font-mono-num">
                {report.routineMeds.map((row) => (
                  <tr key={row.med.id}>
                    <td className="py-1.5 pr-3 font-sans text-[#111614]">
                      <span className="font-semibold">{row.med.brand_name}</span>{' '}
                      <span className="text-[#3C4440]">
                        ({row.med.substance}) {row.med.form}{' '}
                      </span>
                      <span className="font-mono-num font-semibold">
                        {row.doseChangeLabel ?? row.med.strength}
                      </span>
                    </td>
                    <td className="py-1.5 px-2 text-right font-semibold">{row.takenDays} d</td>
                    <td className="py-1.5 px-2 text-right">{row.skippedDays} d</td>
                    <td className="py-1.5 px-2 text-right text-[#555555]">{row.unloggedDays} d</td>
                    <td className="py-1.5 pl-3 text-right">
                      {row.medianTime
                        ? row.minTime && row.maxTime && row.minTime !== row.maxTime
                          ? `${row.medianTime} (${row.minTime}–${row.maxTime})`
                          : row.medianTime
                        : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="mt-2 text-[11px] text-[#222222]">
            <strong className="font-semibold">{labels.prnLabel}:</strong>{' '}
            {report.prnMeds.length > 0
              ? report.prnMeds
                  .map(
                    (p) =>
                      `${p.name}${p.dose ? ` ${p.dose}` : ''} (${p.count}x${
                        p.reasons.length ? `, ${p.reasons.join('/')}` : ''
                      })`,
                  )
                  .join('  |  ')
              : labels.prnNone}
          </p>

          {/* Grayscale Adherence Strip + Audit Closure */}
          {report.routineMeds.length > 0 && (
            <div className="mt-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#333333]">
                <span className="font-semibold">
                  {labels.adherenceStripLabel} — {report.routineMeds[0].med.brand_name}
                </span>
                <span className="font-mono-num">
                  {report.routineMeds[0].takenDays} + {report.routineMeds[0].skippedDays} + {report.routineMeds[0].unloggedDays} = {report.routineMeds[0].windowDays} d{' '}
                  {report.routineMeds[0].auditValid ? '✓' : '!'}
                </span>
              </div>
              <AdherenceStripSvg report={report} lang={lang} />
              <div className="mt-1 flex flex-wrap items-center justify-end gap-4 text-[9.5px] text-[#444444]">
                <span className="inline-flex items-center gap-1">
                  <span className="inline-block h-2.5 w-2.5 bg-[#1E2321]" aria-hidden="true" />
                  {labels.legendTaken}
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="inline-flex h-2.5 w-2.5 items-center justify-center border border-[#1E2321] text-[8px] leading-none font-bold" aria-hidden="true">×</span>
                  {labels.legendSkipped}
                </span>
                <span className="inline-flex items-center gap-1">
                  <span
                    className="inline-block h-2.5 w-2.5 border border-[#666666]"
                    style={{
                      backgroundImage:
                        'repeating-linear-gradient(45deg, #666666 0, #666666 1px, #ffffff 1px, #ffffff 3px)',
                    }}
                    aria-hidden="true"
                  />
                  {labels.legendUnlogged}
                </span>
              </div>
            </div>
          )}
        </section>

        {/* ZONE 2: 2. Sleep & Energy (30–60 s scan) */}
        <section className="a4-avoid-break mt-4 border-t border-[#1D2421] pt-2.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-xs font-bold text-[#0E1311]">{labels.block2Title}</h3>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono-num text-[11px] text-[#111614]">
              <span>
                <strong className="font-sans">{labels.avgSleepLabel}:</strong>{' '}
                {report.sleepAvg !== null
                  ? `${report.sleepAvg.toFixed(1)} h (${report.sleepLoggedDaysCount} ${labels.ofLoggedDays} ${report.windowDays} d)`
                  : labels.notLoggedShort}
              </span>
              <span aria-hidden="true">|</span>
              <span>
                <strong className="font-sans">{labels.minMaxLabel}:</strong>{' '}
                {report.sleepMin !== null && report.sleepMax !== null
                  ? `${report.sleepMin === 0 ? '0 h*' : `${report.sleepMin} h`} – ${report.sleepMax} h`
                  : '—'}
              </span>
              <span aria-hidden="true">|</span>
              <span>
                <strong className="font-sans">{labels.energyLabel}:</strong>{' '}
                {report.energyAvg !== null ? `${report.energyAvg.toFixed(1)} / 5` : '—'}
              </span>
              <span aria-hidden="true">|</span>
              <span>
                <strong className="font-sans">{labels.deltaPriorLabel}:</strong>{' '}
                {formatDeltaHours(report.sleepDeltaVsPrior)}
              </span>
            </div>
          </div>

          <div className="mt-2">
            <SleepEnergyChartSvg report={report} lang={lang} />
          </div>
          <p className="text-[9.5px] text-[#555555]">
            {labels.notLoggedRule}
            {report.sleepHasConfirmedZero ? ` · * ${labels.confirmedZeroNote}` : ''}
          </p>
        </section>

        {/* ZONE 3 (52%) & ZONE 4 (48%) Side-by-Side Split */}
        <div className="a4-avoid-break mt-4 grid grid-cols-1 gap-6 border-t border-[#1D2421] pt-2.5 md:grid-cols-12">
          {/* ZONE 3: Cravings, Triggers & Coping */}
          <section className="md:col-span-6 space-y-2">
            <h3 className="text-xs font-bold text-[#0E1311]">{labels.block3Title}</h3>
            <p className="text-[11px] text-[#222222] font-mono-num">
              <strong className="font-sans">{labels.loggedEpisodesLabel}:</strong>{' '}
              <strong>{report.cravingEpisodesCount}</strong> ({labels.ofLoggedDays} {report.loggedDaysCount} {labels.ofLoggedDaysShort})
            </p>

            {report.triggers.length > 0 ? (
              <div className="space-y-1.5 pt-1">
                {report.triggers.map((t) => {
                  const pct = Math.max(12, Math.round((t.count / maxTriggerCount) * 100));
                  return (
                    <div key={t.label} className="grid grid-cols-12 items-center gap-2 text-[11px]">
                      <span className="col-span-4 truncate text-[#1D2421]">{t.label}</span>
                      <div className="col-span-6 h-3 bg-[#EFEFEF]">
                        <div className="h-full bg-[#333A37]" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="col-span-2 text-right font-mono-num text-[#1D2421]">{t.count}x</span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-[11px] text-[#555555]">{labels.noCravingsLabel}</p>
            )}

            {report.copingStrategies.length > 0 && (
              <p className="pt-1 text-[11px] text-[#222222]">
                <strong className="font-semibold">{labels.whatHelpedLabel}:</strong>{' '}
                {report.copingStrategies.join(', ')}
              </p>
            )}

            {sobrietyInlineStr && (
              <p className="pt-1 text-[10.5px] text-[#222222] font-mono-num">
                <strong className="font-sans font-semibold">{labels.substanceUseLabel}:</strong>{' '}
                {sobrietyInlineStr}
              </p>
            )}
          </section>

          {/* ZONE 4: Symptoms, Side Effects & Blood Pressure / Pulse (vitals) */}
          <section className="md:col-span-6 space-y-2">
            <h3 className="text-xs font-bold text-[#0E1311]">{labels.block4Title}</h3>

            {report.symptoms.length > 0 ? (
              <table className="w-full border-collapse text-left text-[11px]">
                <thead>
                  <tr className="border-b border-[#333333] text-[10px] font-semibold text-[#222222]">
                    <th className="py-1 pr-2">{labels.symptomCol}</th>
                    <th className="py-1 px-2 text-right">{labels.daysCol}</th>
                    <th className="py-1 pl-2 text-right">{labels.trendCol}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DDE2DF]">
                  {report.symptoms.map((sym) => (
                    <tr key={sym.symptom}>
                      <td className="py-1 pr-2 text-[#111614]">{sym.symptom}</td>
                      <td className="py-1 px-2 text-right font-mono-num">
                        {sym.days} / {Math.max(1, report.loggedDaysCount)}
                      </td>
                      <td className="py-1 pl-2 text-right font-medium text-[#1D2421]">
                        {labels.trendLabels[sym.trend]}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="text-[11px] text-[#555555]">{labels.noSymptomsLabel}</p>
            )}

            {/* Blood Pressure & Pulse (vitals) Report Integration */}
            {showVitalsOverride && (
              <div className="mt-2 border-t border-[#CFD5D1] pt-2">
                <p className="text-[10.5px] font-semibold text-[#111614]">{labels.vitalsTitle}</p>
                {vitalsInlineStr ? (
                  <p className="mt-0.5 font-mono-num text-[11px] text-[#111614]">
                    {vitalsInlineStr}
                  </p>
                ) : (
                  <p className="mt-0.5 text-[10.5px] text-[#555555]">{labels.vitalsNone}</p>
                )}

                {/* 90–365 day longitudinal scaling: monthly min–mean–max ranges alongside dose changes */}
                {report.windowDays >= 90 &&
                  report.vitals.monthlyBuckets.some((m) => m.sampleCount > 0) && (
                    <div className="mt-2">
                      <p className="text-[9.5px] font-medium text-[#444444]">
                        {labels.vitalsMonthlyTitle}
                      </p>
                      <table className="mt-1 w-full border-collapse text-left font-mono-num text-[9.5px]">
                        <thead>
                          <tr className="border-b border-[#555555] text-[#222222]">
                            <th className="py-0.5 pr-1 font-sans">Mo</th>
                            <th className="py-0.5 px-1">BP (min–avg–max)</th>
                            <th className="py-0.5 px-1 text-right">Pulse</th>
                            <th className="py-0.5 pl-1 text-right">n</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E4E7E5]">
                          {report.vitals.monthlyBuckets
                            .filter((m) => m.sampleCount > 0)
                            .map((m) => (
                              <tr key={m.label}>
                                <td className="py-0.5 pr-1 font-sans">
                                  {m.label}
                                  {m.hasDoseChange ? ' *' : ''}
                                </td>
                                <td className="py-0.5 px-1">
                                  {m.bpSystolicMean !== null
                                    ? `${m.bpSystolicMin}–${m.bpSystolicMean}–${m.bpSystolicMax} / ${m.bpDiastolicMin}–${m.bpDiastolicMean}–${m.bpDiastolicMax}`
                                    : '—'}
                                </td>
                                <td className="py-0.5 px-1 text-right">
                                  {m.pulseMean !== null ? `${m.pulseMean} bpm` : '—'}
                                </td>
                                <td className="py-0.5 pl-1 text-right">{m.sampleCount}</td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  )}
              </div>
            )}

            {report.reflectionNote && (
              <p className="pt-1 text-[10.5px] text-[#333333]">
                <strong className="font-semibold text-[#111614]">{labels.reflectionLabel}:</strong>{' '}
                {report.reflectionNote}
              </p>
            )}
          </section>
        </div>

        {/* ZONE 5: Questions Slot & Mandatory EU MDR Footer */}
        <section className="a4-avoid-break mt-4 border-t border-[#1D2421] pt-2.5">
          <h3 className="text-xs font-bold text-[#0E1311]">{labels.block5Title}</h3>

          {report.questions.length === 0 ? (
            <p className="mt-1 text-[11px] text-[#555555]">{labels.noQuestionsLabel}</p>
          ) : report.needsPageTwo ? (
            <p className="mt-1 text-[11px] font-medium text-[#111614]">
              → {labels.overflowNotice(report.questions.length)}
            </p>
          ) : (
            <ul className="mt-1.5 space-y-1 text-[11px] text-[#111614]">
              {report.questions.map((q) => (
                <li key={q.id} className="flex items-start gap-2">
                  <span
                    className="mt-0.5 inline-block h-3 w-3 shrink-0 border border-[#111614]"
                    aria-hidden="true"
                  />
                  <span>
                    <strong className="font-semibold">{q.question}</strong>
                    {q.data_ref && <span className="ml-1.5 font-mono-num text-[10px] text-[#444444]">({q.data_ref})</span>}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <footer className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#CCCCCC] pt-2 text-[9.5px] text-[#444444]">
            <span>{labels.mandatoryFooter}</span>
            <span className="font-mono-num font-semibold text-[#111614]">
              {labels.pageCounter(1, report.totalPages)}
            </span>
          </footer>
        </section>
      </article>

      {/* ====================================================================
          CONDITIONAL A4 PAGE 2 — QUESTIONS FOR DOCTOR (Frågor till läkaren)
          Triggered automatically when >3 questions or >6 lines (~21 mm)
          ==================================================================== */}
      {report.needsPageTwo && (
        <article
          aria-label="A4 Questions for Doctor Page 2"
          className="a4-sheet a4-page-break rounded-xl p-6 sm:p-8 print:rounded-none"
        >
          {/* Zone P2-A: Linked Header */}
          <header className="border-b-2 border-[#111614] pb-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-bold tracking-tight text-[#0E1311]">
                {labels.page2Title}
              </h2>
              <span className="font-mono-num text-xs font-semibold text-[#2B3330]">
                {labels.page2Annex} · {labels.page2QuestionCount(report.questions.length)}
              </span>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#2F3734] font-mono-num">
              <span>
                <strong className="font-sans font-semibold">{labels.periodLabel}:</strong>{' '}
                {report.periodStart} – {report.periodEnd}
              </span>
              <span aria-hidden="true">|</span>
              <span>
                <strong className="font-sans font-semibold">{labels.generatedLabel}:</strong>{' '}
                {report.generatedDate}
              </span>
            </div>
          </header>

          {/* Zone P2-B: Priority 1 — Top Priority */}
          <section className="mt-5 space-y-3">
            <h3 className="border-b border-[#222222] pb-1 text-xs font-bold text-[#0E1311]">
              {labels.priority1Title}
            </h3>
            {priority1Questions.length > 0 ? (
              <ol className="space-y-3 text-xs text-[#111614]">
                {priority1Questions.map((q, idx) => (
                  <li key={q.id} className="flex items-start gap-2.5">
                    <span
                      className="mt-0.5 inline-block h-3.5 w-3.5 shrink-0 border border-[#111614]"
                      aria-hidden="true"
                    />
                    <div className="space-y-0.5">
                      <p className="font-semibold leading-snug">
                        {idx + 1}. {q.question}
                      </p>
                      {q.context && <p className="text-[11px] text-[#333333]">{q.context}</p>}
                      {q.data_ref && (
                        <p className="font-mono-num text-[10px] text-[#555555]">
                          Ref: {q.data_ref}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-xs text-[#555555]">—</p>
            )}
          </section>

          {/* Zone P2-C: Priority 2 — Additional Questions */}
          {priority2Questions.length > 0 && (
            <section className="mt-6 space-y-3">
              <h3 className="border-b border-[#222222] pb-1 text-xs font-bold text-[#0E1311]">
                {labels.priority2Title}
              </h3>
              <ol start={priority1Questions.length + 1} className="space-y-3 text-xs text-[#111614]">
                {priority2Questions.map((q, idx) => (
                  <li key={q.id} className="flex items-start gap-2.5">
                    <span
                      className="mt-0.5 inline-block h-3.5 w-3.5 shrink-0 border border-[#111614]"
                      aria-hidden="true"
                    />
                    <div className="space-y-0.5">
                      <p className="font-semibold leading-snug">
                        {priority1Questions.length + idx + 1}. {q.question}
                      </p>
                      {q.context && <p className="text-[11px] text-[#333333]">{q.context}</p>}
                      {q.data_ref && (
                        <p className="font-mono-num text-[10px] text-[#555555]">
                          Ref: {q.data_ref}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {/* Zone P2-D: Agreed Plan & Next Steps (Handwriting lines mirroring Swedish EHR Planering) */}
          <section className="a4-avoid-break mt-8 rounded border border-[#222222] p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-xs font-bold text-[#0E1311]">{labels.planSectionTitle}</h3>
              <span className="text-[10px] italic text-[#555555]">{labels.planSectionSub}</span>
            </div>

            <div className="mt-4 space-y-5 text-[11px] text-[#111614]">
              <div>
                <p className="font-semibold">{labels.medAdjustmentLine}</p>
                <div className="mt-5 border-b border-dashed border-[#888888]" />
                <div className="mt-6 border-b border-dashed border-[#888888]" />
              </div>
              <div>
                <p className="font-semibold">{labels.followUpLine}</p>
                <div className="mt-5 border-b border-dashed border-[#888888]" />
              </div>
              <div>
                <p className="font-semibold">{labels.otherNotesLine}</p>
                <div className="mt-5 border-b border-dashed border-[#888888]" />
              </div>
            </div>
          </section>

          <footer className="mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-[#CCCCCC] pt-2 text-[9.5px] text-[#444444]">
            <span>{labels.mandatoryFooter}</span>
            <span className="font-mono-num font-semibold text-[#111614]">
              {labels.pageCounter(2, 2)}
            </span>
          </footer>
        </article>
      )}
    </div>
  );
};
