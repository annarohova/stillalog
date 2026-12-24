import type {
  AppSettings,
  DoctorQuestion,
  LogEntry,
  MedScheduleItem,
  MergeSummary,
  StillaLogExportBundle,
} from '../../types/schema';
import { createEmptyVitals, DEFAULT_SETTINGS } from '../../types/schema';

/**
 * Ensures a LogEntry preserves strict null semantics on deserialization:
 * - sleep_hours: number | null (never coerce null -> 0!)
 * - meds_taken: MedTakenRecord[] | null (never coerce null -> []!)
 * - vitals fields: number | null
 */
export function normalizeLogEntry(raw: Partial<LogEntry>): LogEntry {
  const nowIso = new Date().toISOString();
  const timestamp = typeof raw.timestamp === 'string' && raw.timestamp ? raw.timestamp : nowIso;
  const event_date =
    typeof raw.event_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.event_date)
      ? raw.event_date
      : timestamp.slice(0, 10);

  const sleep_hours =
    typeof raw.sleep_hours === 'number' && Number.isFinite(raw.sleep_hours)
      ? Math.max(0, Math.min(24, raw.sleep_hours))
      : null;

  const energy_level =
    typeof raw.energy_level === 'number' && Number.isFinite(raw.energy_level)
      ? Math.max(1, Math.min(5, Math.round(raw.energy_level)))
      : null;

  const meds_taken =
    raw.meds_taken === null || raw.meds_taken === undefined
      ? null
      : Array.isArray(raw.meds_taken)
        ? raw.meds_taken.map((m) => ({
            med_id: typeof m.med_id === 'string' && m.med_id.trim() ? m.med_id.trim() : undefined,
            name: String(m.name ?? '').trim(),
            dose: typeof m.dose === 'string' && m.dose.trim() ? m.dose.trim() : null,
            category: m.category === 'prn' ? ('prn' as const) : ('routine' as const),
            reason: typeof m.reason === 'string' && m.reason.trim() ? m.reason.trim() : null,
            time: typeof m.time === 'string' && /^\d{1,2}:\d{2}$/.test(m.time) ? m.time.padStart(5, '0') : null,
          }))
        : null;

  // Strict null semantics for meds_skipped:
  // - null if medications were not mentioned at all (meds_taken === null and no explicit skips)
  // - [] if medications were mentioned and none specifically skipped (or all explicitly skipped)
  // - string[] when specific skipped medications were explicitly named
  const cleanedSkipped = Array.isArray(raw.meds_skipped)
    ? raw.meds_skipped.filter((s): s is string => typeof s === 'string' && s.trim().length > 0).map((s) => s.trim())
    : null;
  const meds_skipped: string[] | null =
    cleanedSkipped && cleanedSkipped.length > 0
      ? cleanedSkipped
      : meds_taken === null
        ? null
        : [];

  // Strict null semantics for sobriety_status & substances_used
  const rawCompat = raw as Partial<LogEntry> & {
    low_energy_flag?: boolean;
    substance_use?: { status?: string | null; substances?: string[] } | string | null;
  };
  const rawSobriety =
    raw.sobriety_status ??
    (typeof rawCompat.substance_use === 'string'
      ? rawCompat.substance_use
      : rawCompat.substance_use?.status ?? null);
  const sobriety_status: LogEntry['sobriety_status'] =
    rawSobriety === 'sober'
      ? 'sober'
      : rawSobriety === 'lapse' || rawSobriety === 'relapse'
        ? 'lapse'
        : null;

  const rawSubstances = Array.isArray(raw.substances_used)
    ? raw.substances_used
    : typeof rawCompat.substance_use === 'object' && Array.isArray(rawCompat.substance_use?.substances)
      ? rawCompat.substance_use.substances
      : [];
  const substances_used =
    sobriety_status === 'lapse'
      ? rawSubstances.filter((s): s is string => typeof s === 'string' && s.trim().length > 0).map((s) => s.trim())
      : [];

  const baseVitals = createEmptyVitals();
  const rawVitals = raw.vitals;
  const vitals = rawVitals
    ? {
        bp_systolic:
          typeof rawVitals.bp_systolic === 'number' && Number.isFinite(rawVitals.bp_systolic)
            ? Math.round(rawVitals.bp_systolic)
            : null,
        bp_diastolic:
          typeof rawVitals.bp_diastolic === 'number' && Number.isFinite(rawVitals.bp_diastolic)
            ? Math.round(rawVitals.bp_diastolic)
            : null,
        pulse_bpm:
          typeof rawVitals.pulse_bpm === 'number' && Number.isFinite(rawVitals.pulse_bpm)
            ? Math.round(rawVitals.pulse_bpm)
            : null,
        vitals_time:
          typeof rawVitals.vitals_time === 'string' && /^\d{1,2}:\d{2}$/.test(rawVitals.vitals_time.trim())
            ? rawVitals.vitals_time.trim().padStart(5, '0')
            : null,
        context:
          typeof rawVitals.context === 'string' && rawVitals.context.trim()
            ? rawVitals.context.trim()
            : null,
      }
    : baseVitals;

  const red_flag = raw.red_flag
    ? {
        level: raw.red_flag.level === '112' || raw.red_flag.level === '1177' ? raw.red_flag.level : ('none' as const),
        matchedTerms: Array.isArray(raw.red_flag.matchedTerms) ? raw.red_flag.matchedTerms : [],
        category: typeof raw.red_flag.category === 'string' ? raw.red_flag.category : null,
      }
    : { level: 'none' as const, matchedTerms: [], category: null };

  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : `log-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp,
    event_date,
    updated_at: typeof raw.updated_at === 'string' && raw.updated_at ? raw.updated_at : timestamp,
    input_mode:
      raw.input_mode === 'voice' ||
      raw.input_mode === 'text' ||
      raw.input_mode === 'low_energy_tap' ||
      raw.input_mode === 'demo'
        ? raw.input_mode
        : 'text',
    language_detected:
      raw.language_detected === 'uk' ||
      raw.language_detected === 'en' ||
      raw.language_detected === 'sv' ||
      raw.language_detected === 'mixed'
        ? raw.language_detected
        : 'en',
    low_energy: Boolean(raw.low_energy ?? rawCompat.low_energy_flag),
    meds_taken,
    meds_skipped,
    meds_time:
      typeof raw.meds_time === 'string' && /^\d{1,2}:\d{2}$/.test(raw.meds_time)
        ? raw.meds_time.padStart(5, '0')
        : null,
    sleep_hours,
    energy_level,
    symptoms: Array.isArray(raw.symptoms)
      ? raw.symptoms.filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
      : [],
    cravings_triggers: Array.isArray(raw.cravings_triggers)
      ? raw.cravings_triggers.filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
      : [],
    craving_episode: Boolean(raw.craving_episode),
    coping_used: Array.isArray(raw.coping_used)
      ? raw.coping_used.filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
      : [],
    sobriety_status,
    substances_used,
    vitals,
    doctor_questions: Array.isArray(raw.doctor_questions)
      ? raw.doctor_questions.map((q, i) => ({
          id: typeof q.id === 'string' && q.id ? q.id : `dq-${event_date}-${i}`,
          question: String(q.question ?? '').trim(),
          context: typeof q.context === 'string' && q.context.trim() ? q.context.trim() : null,
          priority: q.priority === 1 ? (1 as const) : (2 as const),
          data_ref: typeof q.data_ref === 'string' && q.data_ref.trim() ? q.data_ref.trim() : null,
          date_added:
            typeof q.date_added === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(q.date_added)
              ? q.date_added
              : event_date,
          resolved: Boolean(q.resolved),
        })).filter((q) => q.question.length > 0)
      : [],
    raw_notes: typeof raw.raw_notes === 'string' ? raw.raw_notes : '',
    scrubbed_notes: typeof raw.scrubbed_notes === 'string' ? raw.scrubbed_notes : (typeof raw.raw_notes === 'string' ? raw.raw_notes : ''),
    safety_flag_mentioned: Boolean(raw.safety_flag_mentioned || red_flag.level !== 'none'),
    red_flag,
    device_origin: typeof raw.device_origin === 'string' ? raw.device_origin : undefined,
  };
}

/**
 * Pure conflict-free merge of LogEntry arrays across iPhone, Kubuntu, and Windows.
 * Deduplicates by `id` (and exact `timestamp` + `raw_notes` signature).
 * When the same `id` exists in both sets, keeps the record with the newer `updated_at` timestamp.
 */
export function mergeEntries(
  localEntries: LogEntry[],
  incomingEntries: LogEntry[],
): { merged: LogEntry[]; added: number; updated: number; unchanged: number } {
  const byId = new Map<string, LogEntry>();
  const sigToId = new Map<string, string>();

  const signatureOf = (entry: LogEntry) => `${entry.timestamp}|${entry.event_date}|${entry.raw_notes.trim()}`;

  for (const item of localEntries) {
    const normalized = normalizeLogEntry(item);
    byId.set(normalized.id, normalized);
    sigToId.set(signatureOf(normalized), normalized.id);
  }

  let added = 0;
  let updated = 0;
  let unchanged = 0;

  for (const rawIncoming of incomingEntries) {
    const incoming = normalizeLogEntry(rawIncoming);
    const sig = signatureOf(incoming);
    const existingId = byId.has(incoming.id) ? incoming.id : sigToId.get(sig);

    if (!existingId) {
      byId.set(incoming.id, incoming);
      sigToId.set(sig, incoming.id);
      added++;
      continue;
    }

    const existing = byId.get(existingId)!;
    const existingTime = Date.parse(existing.updated_at || existing.timestamp) || 0;
    const incomingTime = Date.parse(incoming.updated_at || incoming.timestamp) || 0;

    if (incomingTime > existingTime) {
      byId.set(existingId, { ...incoming, id: existingId });
      sigToId.set(sig, existingId);
      updated++;
    } else {
      unchanged++;
    }
  }

  const merged = Array.from(byId.values()).sort((a, b) => {
    if (a.event_date !== b.event_date) {
      return b.event_date.localeCompare(a.event_date);
    }
    return b.timestamp.localeCompare(a.timestamp);
  });

  return { merged, added, updated, unchanged };
}

/**
 * Conflict-free merge for medication schedule items (merges aliases & dose_history cleanly).
 */
export function mergeMedSchedules(
  localMeds: MedScheduleItem[],
  incomingMeds: MedScheduleItem[],
): { merged: MedScheduleItem[]; count: number } {
  const map = new Map<string, MedScheduleItem>();
  for (const med of localMeds) {
    map.set(med.id, { ...med, aliases: [...med.aliases], dose_history: [...med.dose_history] });
  }

  let count = 0;
  for (const inc of incomingMeds) {
    const existing = map.get(inc.id);
    if (!existing) {
      map.set(inc.id, { ...inc, aliases: [...inc.aliases], dose_history: [...inc.dose_history] });
      count++;
      continue;
    }
    const mergedAliases = Array.from(
      new Set([...existing.aliases, ...inc.aliases].map((a) => a.trim()).filter(Boolean)),
    );
    const historyMap = new Map<string, { effective_from: string; dose: string; note?: string }>();
    for (const h of [...existing.dose_history, ...inc.dose_history]) {
      historyMap.set(`${h.effective_from}|${h.dose}`, h);
    }
    const mergedHistory = Array.from(historyMap.values()).sort((a, b) =>
      a.effective_from.localeCompare(b.effective_from),
    );
    const latestEffective =
      inc.effective_from > existing.effective_from ? inc.effective_from : existing.effective_from;
    const latestStrength =
      inc.effective_from > existing.effective_from ? inc.strength : existing.strength;

    map.set(inc.id, {
      ...existing,
      strength: latestStrength,
      effective_from: latestEffective,
      aliases: mergedAliases,
      dose_history: mergedHistory,
    });
    count++;
  }

  return { merged: Array.from(map.values()), count };
}

export function mergeQuestions(
  localQuestions: DoctorQuestion[],
  incomingQuestions: DoctorQuestion[],
): { merged: DoctorQuestion[]; count: number } {
  const map = new Map<string, DoctorQuestion>();
  for (const q of localQuestions) {
    map.set(q.id, q);
  }
  let count = 0;
  for (const q of incomingQuestions) {
    if (!map.has(q.id)) {
      map.set(q.id, q);
      count++;
    }
  }
  const merged = Array.from(map.values()).sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    return b.date_added.localeCompare(a.date_added);
  });
  return { merged, count };
}

export function detectDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'node';
  const ua = navigator.userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) return 'iphone';
  if (/linux/.test(ua)) return 'linux';
  if (/windows/.test(ua)) return 'windows';
  if (/macintosh|mac os/.test(ua)) return 'macos';
  return 'web';
}

export function createExportBundle(params: {
  settings: AppSettings;
  medSchedule: MedScheduleItem[];
  entries: LogEntry[];
  standaloneQuestions: DoctorQuestion[];
}): StillaLogExportBundle {
  return {
    schema_version: '1.0',
    exported_at: new Date().toISOString(),
    source_device: detectDeviceLabel(),
    settings: params.settings,
    med_schedule_history: params.medSchedule,
    entries: params.entries.map(normalizeLogEntry),
    standalone_questions: params.standaloneQuestions,
  };
}

export function serializeExportJson(bundle: StillaLogExportBundle): string {
  return JSON.stringify(bundle, null, 2);
}

export function parseImportJson(jsonText: string): StillaLogExportBundle {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('Invalid JSON file. Please select a valid UTF-8 StillaLog export.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('JSON file does not contain a StillaLog export object.');
  }

  const obj = parsed as Partial<StillaLogExportBundle>;

  // Support both full bundle and bare entries array
  if (Array.isArray(parsed)) {
    return {
      schema_version: '1.0',
      exported_at: new Date().toISOString(),
      source_device: 'import',
      settings: DEFAULT_SETTINGS,
      med_schedule_history: [],
      entries: (parsed as Partial<LogEntry>[]).map(normalizeLogEntry),
      standalone_questions: [],
    };
  }

  if (!Array.isArray(obj.entries)) {
    throw new Error('Missing "entries" array in StillaLog JSON file.');
  }

  return {
    schema_version: '1.0',
    exported_at: typeof obj.exported_at === 'string' ? obj.exported_at : new Date().toISOString(),
    source_device: typeof obj.source_device === 'string' ? obj.source_device : 'import',
    settings: { ...DEFAULT_SETTINGS, ...(obj.settings ?? {}) },
    med_schedule_history: Array.isArray(obj.med_schedule_history) ? obj.med_schedule_history : [],
    entries: obj.entries.map(normalizeLogEntry),
    standalone_questions: Array.isArray(obj.standalone_questions) ? obj.standalone_questions : [],
  };
}

export function mergeBundles(
  localState: {
    settings: AppSettings;
    medSchedule: MedScheduleItem[];
    entries: LogEntry[];
    standaloneQuestions: DoctorQuestion[];
  },
  incoming: StillaLogExportBundle,
): {
  settings: AppSettings;
  medSchedule: MedScheduleItem[];
  entries: LogEntry[];
  standaloneQuestions: DoctorQuestion[];
  summary: MergeSummary;
} {
  const entryMerge = mergeEntries(localState.entries, incoming.entries);
  const medMerge = mergeMedSchedules(localState.medSchedule, incoming.med_schedule_history);
  const qMerge = mergeQuestions(localState.standaloneQuestions, incoming.standalone_questions);

  return {
    settings: {
      ...localState.settings,
      patient_alias: localState.settings.patient_alias || incoming.settings.patient_alias,
    },
    medSchedule: medMerge.merged,
    entries: entryMerge.merged,
    standaloneQuestions: qMerge.merged,
    summary: {
      added: entryMerge.added,
      updated: entryMerge.updated,
      unchanged: entryMerge.unchanged,
      totalEntries: entryMerge.merged.length,
      medsMerged: medMerge.count,
      questionsMerged: qMerge.count,
    },
  };
}
