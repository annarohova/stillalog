import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createExportBundle,
  mergeBundles,
  mergeEntries,
  normalizeLogEntry,
  parseImportJson,
  serializeExportJson,
} from '../src/core/storage/jsonMerge';
import { DEFAULT_SETTINGS } from '../src/types/schema';
import { DEFAULT_MED_SCHEDULE } from '../src/data/fassReference';
import { clearAllLocalData, loadState, saveState } from '../src/core/storage/db';

test('conflict-free cross-device merge across iPhone, Kubuntu, and Windows preserves newer edits & UTF-8', () => {
  const iphoneEntries = [
    normalizeLogEntry({
      id: 'shared-1',
      timestamp: '2026-12-10T09:00:00.000Z',
      updated_at: '2026-12-10T09:05:00.000Z',
      event_date: '2026-12-10',
      sleep_hours: 7,
      raw_notes: 'iPhone morning note: Elvanse 50 mg',
      device_origin: 'iphone',
    }),
    normalizeLogEntry({
      id: 'iphone-only-1',
      timestamp: '2026-12-11T08:45:00.000Z',
      updated_at: '2026-12-11T08:45:00.000Z',
      event_date: '2026-12-11',
      sleep_hours: null,
      raw_notes: 'Випила ранкові ліки на iPhone (ÅÄÖ тест)',
      device_origin: 'iphone',
    }),
  ];

  const kubuntuEntries = [
    normalizeLogEntry({
      id: 'shared-1',
      timestamp: '2026-12-10T09:00:00.000Z',
      updated_at: '2026-12-10T21:30:00.000Z', // newer edit on Kubuntu!
      event_date: '2026-12-10',
      sleep_hours: 7,
      vitals: { bp_systolic: 124, bp_diastolic: 80, pulse_bpm: 74, vitals_time: '21:00', context: 'sitting down' },
      raw_notes: 'Updated on Kubuntu with evening BP 124/80 p74',
      device_origin: 'linux',
    }),
    normalizeLogEntry({
      id: 'kubuntu-only-1',
      timestamp: '2026-12-12T22:00:00.000Z',
      updated_at: '2026-12-12T22:00:00.000Z',
      event_date: '2026-12-12',
      sleep_hours: 0,
      meds_taken: [],
      raw_notes: 'No sleep all night, skipped meds',
      device_origin: 'linux',
    }),
  ];

  const result = mergeEntries(iphoneEntries, kubuntuEntries);
  assert.strictEqual(result.added, 1);
  assert.strictEqual(result.updated, 1);
  assert.strictEqual(result.merged.length, 3);

  const shared = result.merged.find((e) => e.id === 'shared-1');
  assert.ok(shared);
  assert.strictEqual(shared.vitals.bp_systolic, 124);
  assert.ok(shared.raw_notes.includes('Updated on Kubuntu'));

  // Strict null and explicit 0 preserved across merge
  const iphoneOnly = result.merged.find((e) => e.id === 'iphone-only-1');
  assert.strictEqual(iphoneOnly?.sleep_hours, null);
  assert.ok(iphoneOnly?.raw_notes.includes('Випила'));
  assert.ok(iphoneOnly?.raw_notes.includes('ÅÄÖ'));

  const kubuntuOnly = result.merged.find((e) => e.id === 'kubuntu-only-1');
  assert.strictEqual(kubuntuOnly?.sleep_hours, 0);
  assert.deepStrictEqual(kubuntuOnly?.meds_taken, []);
});

test('UTF-8 JSON export/import round-trip preserves bundle integrity', () => {
  const bundle = createExportBundle({
    settings: { ...DEFAULT_SETTINGS, patient_alias: 'Åsa / Анна' },
    medSchedule: DEFAULT_MED_SCHEDULE,
    entries: [
      normalizeLogEntry({
        id: 'utf8-1',
        event_date: '2026-12-14',
        sleep_hours: null,
        meds_taken: [],
        raw_notes: 'Sov dåligt — без сну, åäö & українська',
      }),
    ],
    standaloneQuestions: [],
  });

  const json = serializeExportJson(bundle);
  const parsed = parseImportJson(json);

  const merged = mergeBundles(
    {
      settings: DEFAULT_SETTINGS,
      medSchedule: DEFAULT_MED_SCHEDULE,
      entries: [],
      standaloneQuestions: [],
    },
    parsed,
  );

  assert.strictEqual(merged.summary.added, 1);
  assert.strictEqual(merged.settings.patient_alias, 'Åsa / Анна');
  assert.strictEqual(merged.entries[0].sleep_hours, null);
  assert.deepStrictEqual(merged.entries[0].meds_taken, []);
});

test('clearAllLocalData and deleting all routine meds keep medSchedule and custom PII lists empty across reloads', () => {
  saveState({
    settings: {
      ...DEFAULT_SETTINGS,
      custom_pii_names: ['Anna'],
      custom_pii_clinics: ['Nordhemskliniken', 'Sahlgrenska'],
    },
    medSchedule: DEFAULT_MED_SCHEDULE,
    entries: [],
    standaloneQuestions: [],
  });
  assert.ok(loadState().medSchedule.length > 0);
  assert.deepStrictEqual(loadState().settings.custom_pii_clinics, ['Nordhemskliniken', 'Sahlgrenska']);

  const cleared = clearAllLocalData();
  assert.deepStrictEqual(cleared.medSchedule, []);
  assert.deepStrictEqual(cleared.settings.custom_pii_clinics, []);
  assert.deepStrictEqual(cleared.settings.custom_pii_names, []);
  assert.deepStrictEqual(loadState().medSchedule, []);
  assert.deepStrictEqual(loadState().settings.custom_pii_clinics, []);
  assert.deepStrictEqual(loadState().settings.custom_pii_names, []);

  // Also verify saving an explicitly empty schedule after deleting last med stays empty
  saveState({
    settings: DEFAULT_SETTINGS,
    medSchedule: [],
    entries: [],
    standaloneQuestions: [],
  });
  assert.deepStrictEqual(loadState().medSchedule, []);
});
