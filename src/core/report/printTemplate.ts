import type { AggregatedReport, ReportLanguage, SymptomTally } from '../../types/schema';

export interface ClinicalLabels {
  visitSummaryTitle: string;
  patientAliasLabel: string;
  noAliasPlaceholder: string;
  periodLabel: string;
  generatedLabel: string;
  dataCoverageTitle: string;
  loggedLabel: string;
  sleepLabel: string;
  medsLabel: string;
  lowEnergyLabel: string;
  triageNotice112: string;
  triageNotice1177: string;
  block1Title: string;
  routineCol: string;
  takenCol: string;
  skippedCol: string;
  unloggedCol: string;
  intakeTimeCol: string;
  prnLabel: string;
  prnNone: string;
  adherenceStripLabel: string;
  legendTaken: string;
  legendSkipped: string;
  legendUnlogged: string;
  doseChangeLabel: string;
  block2Title: string;
  avgSleepLabel: string;
  ofLoggedDays: string;
  minMaxLabel: string;
  energyLabel: string;
  deltaPriorLabel: string;
  gapNullLabel: string;
  confirmedZeroLabel: string;
  confirmedZeroNote: string;
  notLoggedShort: string;
  notLoggedRule: string;
  block3Title: string;
  loggedEpisodesLabel: string;
  ofLoggedDaysShort: string;
  whatHelpedLabel: string;
  noCravingsLabel: string;
  substanceUseLabel: string;
  block4Title: string;
  symptomCol: string;
  daysCol: string;
  trendCol: string;
  reflectionLabel: string;
  noSymptomsLabel: string;
  vitalsTitle: string;
  vitalsAvgLabel: string;
  vitalsPulseLabel: string;
  vitalsNone: string;
  vitalsMonthlyTitle: string;
  block5Title: string;
  overflowNotice: (count: number) => string;
  noQuestionsLabel: string;
  pageCounter: (page: number, total: number) => string;
  mandatoryFooter: string;
  // Page 2 labels
  page2Title: string;
  page2Annex: string;
  page2QuestionCount: (count: number) => string;
  priority1Title: string;
  priority2Title: string;
  planSectionTitle: string;
  planSectionSub: string;
  medAdjustmentLine: string;
  followUpLine: string;
  otherNotesLine: string;
  trendLabels: Record<SymptomTally['trend'], string>;
}

export const CLINICAL_LABELS: Record<ReportLanguage, ClinicalLabels> = {
  sv: {
    visitSummaryTitle: 'StillaLog — Besöksunderlag',
    patientAliasLabel: 'Patientalias',
    noAliasPlaceholder: 'Ej angivet (valfritt)',
    periodLabel: 'Period (Händelsedatum)',
    generatedLabel: 'Skapad (Dokumentationsdatum)',
    dataCoverageTitle: 'Datatäckning & Säkerhet',
    loggedLabel: 'Loggade',
    sleepLabel: 'Sömn',
    medsLabel: 'Läkemedel',
    lowEnergyLabel: 'Låg energi',
    triageNotice112: 'Varningssymtom noterat — bedöm 112 / 1177',
    triageNotice1177: 'Varningssymtom noterat — bedöm 1177',
    block1Title: '1. Läkemedel & Följsamhet',
    routineCol: 'Fasta (FASS: namn, substans, form, styrka)',
    takenCol: 'Taget',
    skippedCol: 'Ej taget',
    unloggedCol: 'Ej loggat',
    intakeTimeCol: 'Tidpunkt (median / spann)',
    prnLabel: 'Vid behov / PRN',
    prnNone: 'Inga vid behovs-läkemedel loggade i perioden.',
    adherenceStripLabel: 'Följsamhetsremsa (Revision: Taget + Ej taget + Ej loggat = Period)',
    legendTaken: 'Taget',
    legendSkipped: 'Medvetet ej taget',
    legendUnlogged: 'Ej loggat (null)',
    doseChangeLabel: 'Dosändring',
    block2Title: '2. Sömn & Energi',
    avgSleepLabel: 'Snittsömn',
    ofLoggedDays: 'av',
    minMaxLabel: 'Min–Max',
    energyLabel: 'Energi',
    deltaPriorLabel: 'Δ mot föreg.',
    gapNullLabel: 'Ej loggat (null)',
    confirmedZeroLabel: 'Bekräftat 0 h!',
    confirmedZeroNote: 'Bekräftat 0 h inkluderat i medelvärde & nämnare',
    notLoggedShort: 'Ej loggat (NR)',
    notLoggedRule: 'Ej loggat (null) — exkluderat ur medelvärde & nämnare',
    block3Title: '3. Sug, Triggers & Coping',
    loggedEpisodesLabel: 'Loggade episoder',
    ofLoggedDaysShort: 'loggade dagar',
    whatHelpedLabel: 'Vad som hjälpte',
    noCravingsLabel: 'Inga episoder av sug loggade under perioden.',
    substanceUseLabel: 'Substansbruk',
    block4Title: '4. Symtom & Biverkningar',
    symptomCol: 'Symtom',
    daysCol: 'Dagar',
    trendCol: 'Trend',
    reflectionLabel: 'Reflektion',
    noSymptomsLabel: 'Inga symtom loggade under perioden.',
    vitalsTitle: 'Blodtryck & puls',
    vitalsAvgLabel: 'snitt',
    vitalsPulseLabel: 'Puls',
    vitalsNone: 'Inga blodtrycks- eller pulsvärden loggade i perioden.',
    vitalsMonthlyTitle: 'Blodtryck & puls — månatligt spann (min–snitt–max)',
    block5Title: 'Frågor till läkaren',
    overflowNotice: (n) => `Se sida 2: ${n} prioriterade frågor till läkaren + plats för överenskommelse.`,
    noQuestionsLabel: 'Inga öppna frågor till läkaren tillagda än.',
    pageCounter: (p, t) => `Sida ${p} av ${t}`,
    mandatoryFooter:
      'Personligt besöksunderlag — inte en medicinteknisk produkt (ej diagnos, ej dosrekommendation).',
    page2Title: 'Frågor till läkaren',
    page2Annex: 'Bilaga till Sida 1',
    page2QuestionCount: (n) => `${n} frågor`,
    priority1Title: 'Prioritet 1 — Viktigast idag',
    priority2Title: 'Prioritet 2 — Övriga frågor',
    planSectionTitle: 'Överenskommelse & Nästa steg',
    planSectionSub: 'Spegel för journalens sökord (Planering)',
    medAdjustmentLine: 'Läkemedelsförändring:',
    followUpLine: 'Uppföljning / Återbesök:',
    otherNotesLine: 'Övrigt / Egenvård:',
    trendLabels: {
      better: '↓ Bättre',
      stable: '→ Stabil',
      worsening: '↑ Ökat',
      check: 'Kontrollera',
    },
  },
  en: {
    visitSummaryTitle: 'StillaLog — Visit Summary',
    patientAliasLabel: 'Patient alias',
    noAliasPlaceholder: 'Not specified (optional)',
    periodLabel: 'Reporting Period (Event Dates)',
    generatedLabel: 'Generated on (Export Date)',
    dataCoverageTitle: 'Data Coverage & Safety',
    loggedLabel: 'Logged',
    sleepLabel: 'Sleep',
    medsLabel: 'Meds',
    lowEnergyLabel: 'Low-energy',
    triageNotice112: 'Urgent-symptom notice — assess 112 / 1177',
    triageNotice1177: 'Urgent-symptom notice — assess 1177',
    block1Title: '1. Medications & Adherence',
    routineCol: 'Routine (FASS name, substance, form, strength)',
    takenCol: 'Taken',
    skippedCol: 'Skipped',
    unloggedCol: 'Unlogged',
    intakeTimeCol: 'Intake Time (median / range)',
    prnLabel: 'As-Needed / PRN',
    prnNone: 'No PRN medications logged during this period.',
    adherenceStripLabel: 'Adherence Strip (Audit: Taken + Skipped + Unlogged = Window)',
    legendTaken: 'Taken',
    legendSkipped: 'Explicitly skipped',
    legendUnlogged: 'Unlogged (null)',
    doseChangeLabel: 'Dose change',
    block2Title: '2. Sleep & Energy',
    avgSleepLabel: 'Avg sleep',
    ofLoggedDays: 'of',
    minMaxLabel: 'Min–Max',
    energyLabel: 'Energy',
    deltaPriorLabel: 'Δ vs prior',
    gapNullLabel: 'Gap (null)',
    confirmedZeroLabel: '0 h confirmed!',
    confirmedZeroNote: 'Confirmed 0 h included in mean & denominator',
    notLoggedShort: 'Not logged (NR)',
    notLoggedRule: 'Not logged (null) — excluded from mean & denominator',
    block3Title: '3. Cravings, Triggers & Coping',
    loggedEpisodesLabel: 'Logged episodes',
    ofLoggedDaysShort: 'logged days',
    whatHelpedLabel: 'What helped',
    noCravingsLabel: 'No craving episodes logged during this period.',
    substanceUseLabel: 'Substance use',
    block4Title: '4. Symptoms & Side Effects',
    symptomCol: 'Symptom',
    daysCol: 'Days',
    trendCol: 'Trend',
    reflectionLabel: 'Reflection',
    noSymptomsLabel: 'No symptoms logged during this period.',
    vitalsTitle: 'Blood Pressure & Pulse',
    vitalsAvgLabel: 'avg',
    vitalsPulseLabel: 'Pulse',
    vitalsNone: 'No blood pressure or pulse readings logged in this period.',
    vitalsMonthlyTitle: 'Blood Pressure & Pulse — monthly min–mean–max ranges',
    block5Title: 'Questions for Doctor',
    overflowNotice: (n) => `See Page 2: ${n} prioritized questions for doctor + agreed plan notes.`,
    noQuestionsLabel: 'No open questions for doctor added yet.',
    pageCounter: (p, t) => `Page ${p} of ${t}`,
    mandatoryFooter:
      'Personal visit summary — not a medical device (no diagnosis, no dosage recommendation).',
    page2Title: 'Questions for Doctor',
    page2Annex: 'Annex to Page 1',
    page2QuestionCount: (n) => `${n} questions`,
    priority1Title: 'Priority 1 — Top Priority Today',
    priority2Title: 'Priority 2 — Additional Questions',
    planSectionTitle: 'Agreed Plan & Next Steps',
    planSectionSub: 'Mirrors Swedish EHR follow-up sökord (Planering)',
    medAdjustmentLine: 'Medication change:',
    followUpLine: 'Follow-up / Next visit:',
    otherNotesLine: 'Notes / Self-care:',
    trendLabels: {
      better: '↓ Better',
      stable: '→ Stable',
      worsening: '↑ Increasing',
      check: 'Check',
    },
  },
};

export function formatVitalsInlineStrip(report: AggregatedReport, lang: ReportLanguage): string | null {
  const v = report.vitals;
  const labels = CLINICAL_LABELS[lang];
  const parts: string[] = [];

  if (v.bpCount > 0 && v.bpSystolicMean !== null && v.bpDiastolicMean !== null) {
    const bpPrefix = lang === 'sv' ? 'BT' : 'BP';
    const rangeStr =
      v.bpCount > 1
        ? ` (${v.bpSystolicMin}–${v.bpSystolicMax} / ${v.bpDiastolicMin}–${v.bpDiastolicMax}, n=${v.bpCount})`
        : ` (n=1)`;
    parts.push(`${bpPrefix}: ${v.bpSystolicMean}/${v.bpDiastolicMean} ${labels.vitalsAvgLabel}${rangeStr}`);
  }

  if (v.pulseCount > 0 && v.pulseMean !== null) {
    const pulseRange =
      v.pulseCount > 1 && v.pulseMin !== v.pulseMax
        ? ` (${v.pulseMin}–${v.pulseMax}, n=${v.pulseCount})`
        : v.bpCount === 0
          ? ` (n=${v.pulseCount})`
          : '';
    parts.push(`${labels.vitalsPulseLabel}: ${v.pulseMean} bpm${pulseRange}`);
  }

  return parts.length > 0 ? parts.join(' · ') : null;
}

export function formatDeltaHours(delta: number | null): string {
  if (delta === null) return '—';
  const sign = delta > 0 ? '+' : '';
  return `${sign}${delta.toFixed(1)} h`;
}

/**
 * Neutral, non-judgmental clinical summary of explicitly logged sobriety / lapse days.
 * Returns null if no sobriety entries were logged in the period (unlogged days are never assumed).
 */
export function formatSobrietySummary(
  report: AggregatedReport,
  lang: ReportLanguage,
): string | null {
  if (report.soberConfirmedDaysCount === 0 && report.lapseDaysCount === 0) {
    return null;
  }

  const parts: string[] = [];
  if (report.soberConfirmedDaysCount > 0) {
    parts.push(
      lang === 'sv'
        ? `${report.soberConfirmedDaysCount} bekräftat nyktra d`
        : `${report.soberConfirmedDaysCount} confirmed sober d`,
    );
  }
  if (report.lapseDaysCount > 0) {
    const subs =
      report.substancesReported.length > 0
        ? ` (${report.substancesReported.map((s) => s.label).join(', ')})`
        : '';
    parts.push(
      lang === 'sv'
        ? `${report.lapseDaysCount} bruk/återfall d${subs}`
        : `${report.lapseDaysCount} lapse d${subs}`,
    );
  }

  const excludedNote = lang === 'sv' ? 'ej loggade exkl.' : 'unlogged excl.';
  return `${parts.join(' · ')} (${excludedNote})`;
}
