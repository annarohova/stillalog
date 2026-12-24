import type {
  AppSettings,
  DoctorQuestion,
  LogEntry,
  MedScheduleItem,
  MergeSummary,
} from '../../types/schema';
import { DEFAULT_SETTINGS } from '../../types/schema';
import {
  createExportBundle,
  mergeBundles,
  normalizeLogEntry,
  parseImportJson,
  serializeExportJson,
} from './jsonMerge';

export interface StillaLogState {
  settings: AppSettings;
  medSchedule: MedScheduleItem[];
  entries: LogEntry[];
  standaloneQuestions: DoctorQuestion[];
}

const STORAGE_KEYS = {
  entries: 'stillalog:v1:entries',
  medSchedule: 'stillalog:v1:med_schedule',
  settings: 'stillalog:v1:settings',
  questions: 'stillalog:v1:questions',
} as const;

const IDB_NAME = 'stillalog_local_db';
const IDB_STORE = 'snapshots';

const memoryFallback = new Map<string, string>();

function readRaw(key: string): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(key);
    }
  } catch {
    // Fallback for restricted storage contexts
  }
  return memoryFallback.get(key) ?? null;
}

function writeRaw(key: string, value: string): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Fallback for restricted storage contexts
  }
  memoryFallback.set(key, value);
}

function removeRaw(key: string): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // ignore
  }
  memoryFallback.delete(key);
}

/**
 * Mirrors state snapshot into IndexedDB as an extra local-only backup
 * (helps resilience on iOS Safari alongside explicit JSON export).
 */
function mirrorToIndexedDb(state: StillaLogState): void {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return;
  try {
    const req = window.indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => {
      try {
        const db = req.result;
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(state, 'latest');
        tx.oncomplete = () => db.close();
      } catch {
        // non-fatal mirror error
      }
    };
  } catch {
    // non-fatal
  }
}

export function loadState(): StillaLogState {
  let entries: LogEntry[] = [];
  let medSchedule: MedScheduleItem[] = [];
  let settings: AppSettings = { ...DEFAULT_SETTINGS };
  let standaloneQuestions: DoctorQuestion[] = [];

  try {
    const rawEntries = readRaw(STORAGE_KEYS.entries);
    if (rawEntries) {
      const parsed = JSON.parse(rawEntries);
      if (Array.isArray(parsed)) {
        entries = parsed.map(normalizeLogEntry);
      }
    }
  } catch {
    entries = [];
  }

  try {
    const rawMeds = readRaw(STORAGE_KEYS.medSchedule);
    if (rawMeds !== null) {
      const parsed = JSON.parse(rawMeds);
      if (Array.isArray(parsed)) {
        medSchedule = parsed;
      }
    }
  } catch {
    medSchedule = [];
  }

  try {
    const rawSettings = readRaw(STORAGE_KEYS.settings);
    if (rawSettings) {
      const parsed = JSON.parse(rawSettings);
      if (parsed && typeof parsed === 'object') {
        settings = { ...DEFAULT_SETTINGS, ...parsed };
      }
    }
  } catch {
    settings = { ...DEFAULT_SETTINGS };
  }

  try {
    const rawQuestions = readRaw(STORAGE_KEYS.questions);
    if (rawQuestions) {
      const parsed = JSON.parse(rawQuestions);
      if (Array.isArray(parsed)) {
        standaloneQuestions = parsed;
      }
    }
  } catch {
    standaloneQuestions = [];
  }

  return { settings, medSchedule, entries, standaloneQuestions };
}

export function saveState(state: StillaLogState): void {
  const normalizedEntries = state.entries.map(normalizeLogEntry);
  writeRaw(STORAGE_KEYS.entries, JSON.stringify(normalizedEntries));
  writeRaw(STORAGE_KEYS.medSchedule, JSON.stringify(state.medSchedule));
  writeRaw(STORAGE_KEYS.settings, JSON.stringify(state.settings));
  writeRaw(STORAGE_KEYS.questions, JSON.stringify(state.standaloneQuestions));
  mirrorToIndexedDb({ ...state, entries: normalizedEntries });
}

export function clearAllLocalData(): StillaLogState {
  removeRaw(STORAGE_KEYS.entries);
  removeRaw(STORAGE_KEYS.medSchedule);
  removeRaw(STORAGE_KEYS.settings);
  removeRaw(STORAGE_KEYS.questions);
  const fresh: StillaLogState = {
    settings: {
      ...DEFAULT_SETTINGS,
      custom_pii_names: [],
      custom_pii_clinics: [],
    },
    medSchedule: [],
    entries: [],
    standaloneQuestions: [],
  };
  saveState(fresh);
  return fresh;
}

export function exportStateAsJson(state: StillaLogState): { filename: string; content: string } {
  const bundle = createExportBundle(state);
  const dateStamp = new Date().toISOString().slice(0, 10);
  return {
    filename: `stillalog-backup-${dateStamp}.json`,
    content: serializeExportJson(bundle),
  };
}

export function importJsonIntoState(
  currentState: StillaLogState,
  jsonText: string,
): { nextState: StillaLogState; summary: MergeSummary } {
  const incomingBundle = parseImportJson(jsonText);
  const merged = mergeBundles(currentState, incomingBundle);
  const nextState: StillaLogState = {
    settings: merged.settings,
    medSchedule: merged.medSchedule,
    entries: merged.entries,
    standaloneQuestions: merged.standaloneQuestions,
  };
  saveState(nextState);
  return { nextState, summary: merged.summary };
}

export function triggerJsonDownload(state: StillaLogState): string {
  const { filename, content } = exportStateAsJson(state);
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return filename;
  }
  const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return filename;
}
