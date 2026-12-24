import test from 'node:test';
import assert from 'node:assert/strict';
import { aggregateReport } from '../src/core/report/aggregator';
import { normalizeLogEntry } from '../src/core/storage/jsonMerge';
import { createLowEnergyEntry, parseEntryLocally } from '../src/core/parser/parseEntry';
import { DEFAULT_MED_SCHEDULE } from '../src/data/fassReference';
import type { LogEntry } from '../src/types/schema';

test('null sleep_hours never becomes 0 in normalization or storage round-trip', () => {
  const entry = normalizeLogEntry({
    event_date: '2026-12-10',
    sleep_hours: null,
    meds_taken: null,
    raw_notes: 'Just checking in',
  });

  const roundTripped = normalizeLogEntry(JSON.parse(JSON.stringify(entry)));
  assert.strictEqual(roundTripped.sleep_hours, null);
  assert.strictEqual(roundTripped.meds_taken, null);
  assert.strictEqual(roundTripped.vitals.bp_systolic, null);
  assert.strictEqual(roundTripped.vitals.bp_diastolic, null);
  assert.strictEqual(roundTripped.vitals.pulse_bpm, null);
});

test('low-energy one-tap entry strictly keeps sleep_hours, meds_taken, meds_skipped, energy_level, and sobriety_status as null', () => {
  const entry = createLowEnergyEntry('2026-12-10');
  assert.strictEqual(entry.low_energy, true);
  assert.strictEqual(entry.sleep_hours, null);
  assert.strictEqual(entry.meds_taken, null);
  assert.strictEqual(entry.meds_skipped, null);
  assert.strictEqual(entry.energy_level, null);
  assert.strictEqual(entry.sobriety_status, null);
  assert.deepStrictEqual(entry.substances_used, []);
});

test('aggregator excludes null sleep days from average (Infographic 2 worked example)', () => {
  // Days = [null, 6, null, 7, null, 8, null] => avgSleep = (6 + 7 + 8) / 3 = 7.0h (NOT 21/7 = 3.0h)
  const entries: LogEntry[] = [
    normalizeLogEntry({ id: 'd1', event_date: '2026-12-01', sleep_hours: null, meds_taken: null }),
    normalizeLogEntry({ id: 'd2', event_date: '2026-12-02', sleep_hours: 6, meds_taken: null }),
    normalizeLogEntry({ id: 'd3', event_date: '2026-12-03', sleep_hours: null, meds_taken: null }),
    normalizeLogEntry({ id: 'd4', event_date: '2026-12-04', sleep_hours: 7, meds_taken: null }),
    normalizeLogEntry({ id: 'd5', event_date: '2026-12-05', sleep_hours: null, meds_taken: null }),
    normalizeLogEntry({ id: 'd6', event_date: '2026-12-06', sleep_hours: 8, meds_taken: null }),
    normalizeLogEntry({ id: 'd7', event_date: '2026-12-07', sleep_hours: null, meds_taken: null }),
  ];

  const report = aggregateReport({
    entries,
    medSchedule: DEFAULT_MED_SCHEDULE,
    standaloneQuestions: [],
    windowDays: 7,
    anchorEndDate: '2026-12-07',
  });

  assert.strictEqual(report.sleepAvg, 7.0);
  assert.strictEqual(report.sleepLoggedDaysCount, 3);
  assert.strictEqual(report.sleepHasConfirmedZero, false);
});

test('aggregator includes explicit 0h confirmed sleep in numerator and denominator', () => {
  const entries: LogEntry[] = [
    normalizeLogEntry({ id: 'z1', event_date: '2026-12-05', sleep_hours: 0, meds_taken: null }),
    normalizeLogEntry({ id: 'z2', event_date: '2026-12-06', sleep_hours: 6, meds_taken: null }),
    normalizeLogEntry({ id: 'z3', event_date: '2026-12-07', sleep_hours: null, meds_taken: null }),
  ];

  const report = aggregateReport({
    entries,
    medSchedule: DEFAULT_MED_SCHEDULE,
    standaloneQuestions: [],
    windowDays: 7,
    anchorEndDate: '2026-12-07',
  });

  // (0 + 6) / 2 = 3.0h (z3 null is excluded, z1 0h is included)
  assert.strictEqual(report.sleepAvg, 3.0);
  assert.strictEqual(report.sleepMin, 0);
  assert.strictEqual(report.sleepHasConfirmedZero, true);
  assert.strictEqual(report.sleepLoggedDaysCount, 2);
});

test('adherence audit closure strictly satisfies Taken + Skipped + Unlogged === Window', () => {
  const entries: LogEntry[] = [
    normalizeLogEntry({
      id: 'm1',
      event_date: '2026-12-05',
      meds_taken: [{ name: 'Elvanse', dose: '50 mg', category: 'routine', reason: null, time: '09:00' }],
    }),
    normalizeLogEntry({
      id: 'm2',
      event_date: '2026-12-06',
      meds_taken: [],
    }),
    normalizeLogEntry({
      id: 'm3',
      event_date: '2026-12-07',
      meds_taken: null,
    }),
  ];

  const report = aggregateReport({
    entries,
    medSchedule: DEFAULT_MED_SCHEDULE,
    standaloneQuestions: [],
    windowDays: 7,
    anchorEndDate: '2026-12-07',
  });

  const elvanseRow = report.routineMeds.find((r) => r.med.brand_name === 'Elvanse');
  assert.ok(elvanseRow);
  assert.strictEqual(elvanseRow.takenDays, 1);
  assert.strictEqual(elvanseRow.skippedDays, 1);
  assert.strictEqual(elvanseRow.unloggedDays, 5);
  assert.strictEqual(elvanseRow.takenDays + elvanseRow.skippedDays + elvanseRow.unloggedDays, 7);
  assert.strictEqual(elvanseRow.auditValid, true);
});

test('vitals strict null preservation: pulse-only leaves BP, vitals_time strictly null', () => {
  const entry = parseEntryLocally({
    rawInput: 'Pulse 76 bpm resting, feeling okay',
    scrubbedInput: 'Pulse 76 bpm resting, feeling okay',
    inputMode: 'text',
    medSchedule: DEFAULT_MED_SCHEDULE,
    anchorDate: '2026-12-10',
  });

  assert.strictEqual(entry.vitals.bp_systolic, null);
  assert.strictEqual(entry.vitals.bp_diastolic, null);
  assert.strictEqual(entry.vitals.pulse_bpm, 76);
  assert.strictEqual(entry.vitals.vitals_time, null);
  assert.strictEqual(entry.vitals.context, 'resting');
  assert.strictEqual(entry.energy_level, null);
  assert.strictEqual(entry.low_energy, false);
  assert.strictEqual(entry.meds_skipped, null);
  assert.strictEqual(entry.sobriety_status, null);
});

test('aggregator strictly separates cravings from sobriety_status and excludes null sobriety days', () => {
  const entries: LogEntry[] = [
    normalizeLogEntry({
      id: 's1',
      event_date: '2026-12-05',
      craving_episode: true,
      cravings_triggers: ['Stress'],
      coping_used: ['Short walk'],
      sobriety_status: null, // craving only, NOT a lapse!
    }),
    normalizeLogEntry({
      id: 's2',
      event_date: '2026-12-06',
      sobriety_status: 'sober',
    }),
    normalizeLogEntry({
      id: 's3',
      event_date: '2026-12-07',
      sobriety_status: 'lapse',
      substances_used: ['Alcohol'],
    }),
  ];

  const report = aggregateReport({
    entries,
    medSchedule: DEFAULT_MED_SCHEDULE,
    standaloneQuestions: [],
    windowDays: 7,
    anchorEndDate: '2026-12-07',
  });

  assert.strictEqual(report.cravingEpisodesCount, 1);
  assert.strictEqual(report.soberConfirmedDaysCount, 1);
  assert.strictEqual(report.lapseDaysCount, 1);
  assert.deepStrictEqual(report.substancesReported, [{ label: 'Alcohol', count: 1 }]);
});

test('Page 2 overflow activates automatically when >3 doctor questions exist', () => {
  const makeQ = (i: number) => ({
    id: `q-${i}`,
    question: `Question number ${i} about timing`,
    context: null,
    priority: 1 as const,
    data_ref: null,
    date_added: '2026-12-10',
  });

  const reportShort = aggregateReport({
    entries: [],
    medSchedule: DEFAULT_MED_SCHEDULE,
    standaloneQuestions: [makeQ(1), makeQ(2)],
    windowDays: 30,
    anchorEndDate: '2026-12-10',
  });
  assert.strictEqual(reportShort.needsPageTwo, false);
  assert.strictEqual(reportShort.totalPages, 1);

  const reportLong = aggregateReport({
    entries: [],
    medSchedule: DEFAULT_MED_SCHEDULE,
    standaloneQuestions: [makeQ(1), makeQ(2), makeQ(3), makeQ(4)],
    windowDays: 30,
    anchorEndDate: '2026-12-10',
  });
  assert.strictEqual(reportLong.needsPageTwo, true);
  assert.strictEqual(reportLong.totalPages, 2);
});
