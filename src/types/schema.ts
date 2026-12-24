export type MedCategory = 'routine' | 'prn';
export type MedTimingSlot = 'morning' | 'midday' | 'evening' | 'night' | 'prn';
export type ReportWindow = 7 | 30 | 90 | 180 | 365;
export type ReportLanguage = 'sv' | 'en';
export type ParserMode = 'gemini' | 'local';
export type RedFlagLevel = 'none' | '1177' | '112';
export type InputMode = 'voice' | 'text' | 'low_energy_tap' | 'demo';
export type SobrietyStatus = 'sober' | 'lapse';

export interface Vitals {
  bp_systolic: number | null;
  bp_diastolic: number | null;
  pulse_bpm: number | null;
  vitals_time: string | null;
  context: string | null;
}

export interface DoseChangeRecord {
  effective_from: string; // YYYY-MM-DD
  dose: string;
  note?: string;
}

export interface MedScheduleItem {
  id: string;
  brand_name: string;
  substance: string;
  form: string;
  strength: string;
  category: MedCategory;
  slot: MedTimingSlot;
  aliases: string[];
  effective_from: string; // YYYY-MM-DD
  dose_history: DoseChangeRecord[];
  active: boolean;
}

export interface MedTakenRecord {
  med_id?: string;
  name: string;
  dose: string | null;
  category: MedCategory;
  reason: string | null;
  time: string | null; // HH:MM
}

export interface DoctorQuestion {
  id: string;
  question: string;
  context: string | null;
  priority: 1 | 2;
  data_ref: string | null;
  date_added: string; // YYYY-MM-DD
  resolved?: boolean;
}

export interface RedFlagMatch {
  level: RedFlagLevel;
  matchedTerms: string[];
  category: string | null;
}

export interface LogEntry {
  id: string;
  timestamp: string; // ISO timestamp
  event_date: string; // YYYY-MM-DD (primary entry date)
  updated_at: string; // ISO timestamp for conflict-free merge
  input_mode: InputMode;
  language_detected: 'uk' | 'en' | 'sv' | 'mixed';
  /** True only when explicitly stated or tapped (low_energy_flag) */
  low_energy: boolean;
  /**
   * Strict null semantics:
   * - null: medications not mentioned / unlogged
   * - []: explicitly confirmed skipped all medications ("didn't take meds")
   * - [...]: one or more medications taken
   */
  meds_taken: MedTakenRecord[] | null;
  /**
   * Strict null semantics:
   * - null: medications not mentioned at all
   * - []: medications mentioned and all taken or all explicitly skipped
   * - [...]: explicitly skipped medication names (e.g. "all morning except Vitamin D")
   */
  meds_skipped: string[] | null;
  /** Primary routine intake time HH:MM ONLY if explicitly stated; otherwise null */
  meds_time: string | null;
  /**
   * Strict null semantics:
   * - null: sleep not mentioned / unlogged
   * - 0: explicitly confirmed zero sleep ("no sleep all night")
   * - >0: hours of sleep
   */
  sleep_hours: number | null;
  /** 1..5 ONLY if explicitly stated/rated; otherwise null (never default to midpoint) */
  energy_level: number | null;
  symptoms: string[];
  /** Triggers for cravings — strictly separate from coping_used */
  cravings_triggers: string[];
  craving_episode: boolean;
  /** What helped ("coping_used") — strictly separate from cravings_triggers */
  coping_used: string[];
  /**
   * Strict null semantics (NEVER collapse cravings or missed meds into lapse):
   * - null: sobriety / substance use not mentioned
   * - 'sober': explicitly confirmed sober/clean ("sober", "nykter", "твереза", "clean day")
   * - 'lapse': explicitly reported use/lapse
   */
  sobriety_status: SobrietyStatus | null;
  /** Explicitly named substances only when sobriety_status === 'lapse'; [] otherwise */
  substances_used: string[];
  vitals: Vitals;
  doctor_questions: DoctorQuestion[];
  raw_notes: string;
  scrubbed_notes: string;
  /** Optional model-side signal for explicit emergency wording; NEVER replaces deterministic red_flag guard */
  safety_flag_mentioned: boolean;
  red_flag: RedFlagMatch;
  device_origin?: string;
}

export interface AppSettings {
  patient_alias: string;
  report_language: ReportLanguage;
  vitals_enabled: boolean;
  pii_scrubber_enabled: boolean;
  custom_pii_names: string[];
  custom_pii_clinics: string[];
  parser_mode: ParserMode;
  voice_lang: 'sv-SE' | 'en-US' | 'uk-UA';
  mascot_enabled: boolean;
}

export interface StillaLogExportBundle {
  schema_version: '1.0';
  exported_at: string;
  source_device: string;
  settings: AppSettings;
  med_schedule_history: MedScheduleItem[];
  entries: LogEntry[];
  standalone_questions: DoctorQuestion[];
}

export interface MergeSummary {
  added: number;
  updated: number;
  unchanged: number;
  totalEntries: number;
  medsMerged: number;
  questionsMerged: number;
}

export type DayAdherenceState = 'taken' | 'skipped' | 'unlogged';

export interface MedAdherenceRow {
  med: MedScheduleItem;
  takenDays: number;
  skippedDays: number;
  unloggedDays: number;
  windowDays: number;
  auditValid: boolean; // takenDays + skippedDays + unloggedDays === windowDays
  medianTime: string | null;
  minTime: string | null;
  maxTime: string | null;
  doseChangeLabel: string | null;
  doseChangeDate: string | null;
  dailyStates: Array<{
    date: string;
    state: DayAdherenceState;
    isDoseChange?: boolean;
  }>;
  weeklyPctBuckets?: Array<{
    label: string;
    taken: number;
    logged: number;
    pct: number | null;
    hasDoseChange: boolean;
  }>;
}

export interface PrnSummaryItem {
  name: string;
  dose: string | null;
  count: number;
  reasons: string[];
}

export interface SleepDailyPoint {
  date: string;
  label: string;
  sleepHours: number | null; // strictly preserves null vs 0
  movingAvg7d: number | null;
  energyLevel: number | null;
  isDoseChange: boolean;
  doseChangeLabel: string | null;
}

export interface SleepBucketPoint {
  label: string;
  startDate: string;
  endDate: string;
  loggedCount: number;
  mean: number | null;
  min: number | null;
  max: number | null;
  median: number | null;
  energyMean: number | null;
  hasConfirmedZero: boolean;
  lowCoverage: boolean; // hatch if < 2 logged days in bucket
  hasDoseChange: boolean;
  doseChangeLabel: string | null;
}

export interface VitalsMonthlyBucket {
  label: string;
  sampleCount: number;
  bpSystolicMean: number | null;
  bpSystolicMin: number | null;
  bpSystolicMax: number | null;
  bpDiastolicMean: number | null;
  bpDiastolicMin: number | null;
  bpDiastolicMax: number | null;
  pulseMean: number | null;
  pulseMin: number | null;
  pulseMax: number | null;
  hasDoseChange: boolean;
}

export interface VitalsSummary {
  bpCount: number;
  bpSystolicMean: number | null;
  bpSystolicMin: number | null;
  bpSystolicMax: number | null;
  bpDiastolicMean: number | null;
  bpDiastolicMin: number | null;
  bpDiastolicMax: number | null;
  pulseCount: number;
  pulseMean: number | null;
  pulseMin: number | null;
  pulseMax: number | null;
  monthlyBuckets: VitalsMonthlyBucket[];
}

export interface TriggerTally {
  label: string;
  count: number;
}

export interface SymptomTally {
  symptom: string;
  days: number;
  trend: 'better' | 'stable' | 'worsening' | 'check';
}

export interface AggregatedReport {
  windowDays: ReportWindow;
  periodStart: string; // YYYY-MM-DD
  periodEnd: string;   // YYYY-MM-DD
  generatedDate: string; // YYYY-MM-DD
  granularity: 'daily' | 'weekly' | 'monthly';
  loggedDaysCount: number;
  sleepLoggedDaysCount: number;
  medsLoggedDaysCount: number;
  lowEnergyCount: number;
  redFlagCount: number;
  highestRedFlag: RedFlagLevel;
  routineMeds: MedAdherenceRow[];
  prnMeds: PrnSummaryItem[];
  sleepAvg: number | null;
  sleepMin: number | null;
  sleepMax: number | null;
  sleepHasConfirmedZero: boolean;
  sleepDeltaVsPrior: number | null;
  energyAvg: number | null;
  energyLoggedDaysCount: number;
  sleepDailyPoints: SleepDailyPoint[];
  sleepBuckets: SleepBucketPoint[];
  cravingEpisodesCount: number;
  triggers: TriggerTally[];
  copingStrategies: string[];
  soberConfirmedDaysCount: number;
  lapseDaysCount: number;
  substancesReported: TriggerTally[];
  symptoms: SymptomTally[];
  reflectionNote: string | null;
  vitals: VitalsSummary;
  questions: DoctorQuestion[];
  needsPageTwo: boolean;
  totalPages: 1 | 2;
}

export function createEmptyVitals(): Vitals {
  return {
    bp_systolic: null,
    bp_diastolic: null,
    pulse_bpm: null,
    vitals_time: null,
    context: null,
  };
}

export const DEFAULT_SETTINGS: AppSettings = {
  patient_alias: '',
  report_language: 'sv',
  vitals_enabled: true,
  pii_scrubber_enabled: true,
  custom_pii_names: [],
  custom_pii_clinics: [],
  parser_mode: 'gemini',
  voice_lang: 'sv-SE',
  mascot_enabled: true,
};
