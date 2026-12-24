import test from 'node:test';
import assert from 'node:assert/strict';
import { parseEntryLocally } from '../src/core/parser/parseEntry';
import { checkRedFlags } from '../src/core/parser/redFlagCheck';
import { scrubPii } from '../src/core/parser/piiScrubber';
import { buildSystemPrompt } from '../src/core/parser/llmPrompt';
import { DEFAULT_MED_SCHEDULE } from '../src/data/fassReference';

const scheduleWithVitD = DEFAULT_MED_SCHEDULE.map((m) =>
  m.id === 'med-vitd' ? { ...m, active: true } : m,
);

test('explicit negation: "didn\'t sleep" produces 0 while omitted sleep produces null', () => {
  const zeroEntry = parseEntryLocally({
    rawInput: "Didn't sleep at all last night, headache today",
    scrubbedInput: "Didn't sleep at all last night, headache today",
    inputMode: 'text',
    medSchedule: DEFAULT_MED_SCHEDULE,
    anchorDate: '2026-12-15',
  });
  assert.strictEqual(zeroEntry.sleep_hours, 0);

  const omittedEntry = parseEntryLocally({
    rawInput: 'Mild headache this afternoon, drank water',
    scrubbedInput: 'Mild headache this afternoon, drank water',
    inputMode: 'text',
    medSchedule: DEFAULT_MED_SCHEDULE,
    anchorDate: '2026-12-15',
  });
  assert.strictEqual(omittedEntry.sleep_hours, null);
});

test('explicit medication skip ("didn\'t take meds") produces [] while omitted produces null for both meds_taken and meds_skipped', () => {
  const skipped = parseEntryLocally({
    rawInput: "Didn't take meds today, very tired",
    scrubbedInput: "Didn't take meds today, very tired",
    inputMode: 'text',
    medSchedule: DEFAULT_MED_SCHEDULE,
    anchorDate: '2026-12-15',
  });
  assert.deepStrictEqual(skipped.meds_taken, []);
  assert.deepStrictEqual(skipped.meds_skipped, []);
  assert.strictEqual(skipped.meds_time, null);

  const omitted = parseEntryLocally({
    rawInput: 'Slept 7.5 hours, calm morning',
    scrubbedInput: 'Slept 7.5 hours, calm morning',
    inputMode: 'text',
    medSchedule: DEFAULT_MED_SCHEDULE,
    anchorDate: '2026-12-15',
  });
  assert.strictEqual(omitted.meds_taken, null);
  assert.strictEqual(omitted.meds_skipped, null);
  assert.strictEqual(omitted.meds_time, null);
  assert.strictEqual(omitted.sleep_hours, 7.5);
});

test('Ukrainian macro expansion + exception handling: "випила всі ранкові крім вітаміну D"', () => {
  const entry = parseEntryLocally({
    rawInput: 'Вчора випила всі ранкові о 09:15 крім вітаміну D, спала 7 год',
    scrubbedInput: 'Вчора випила всі ранкові о 09:15 крім вітаміну D, спала 7 год',
    inputMode: 'voice',
    medSchedule: scheduleWithVitD,
    anchorDate: '2026-12-15',
  });

  assert.strictEqual(entry.event_date, '2026-12-14'); // "Вчора" relative date anchoring
  assert.strictEqual(entry.sleep_hours, 7);
  assert.strictEqual(entry.meds_time, '09:15');
  assert.ok(entry.meds_taken?.some((m) => m.name === 'Elvanse'));
  assert.ok(!entry.meds_taken?.some((m) => m.name === 'Vitamin D'));
  assert.ok(entry.meds_skipped?.includes('Vitamin D'));
});

test('sobriety vs cravings separation: cravings stay null, explicit sober/lapse parsed cleanly across EN/SV/UK', () => {
  const cravingOnly = parseEntryLocally({
    rawInput: 'Strong craving triggered by stress, went for a short walk and drank water',
    scrubbedInput: 'Strong craving triggered by stress, went for a short walk and drank water',
    inputMode: 'text',
    medSchedule: DEFAULT_MED_SCHEDULE,
    anchorDate: '2026-12-15',
  });
  assert.strictEqual(cravingOnly.craving_episode, true);
  assert.deepStrictEqual(cravingOnly.cravings_triggers, ['Stress']);
  assert.deepStrictEqual(cravingOnly.coping_used, ['Short walk', 'Water']);
  assert.strictEqual(cravingOnly.sobriety_status, null);
  assert.deepStrictEqual(cravingOnly.substances_used, []);

  const soberUk = parseEntryLocally({
    rawInput: 'Сьогодні твереза, випила ранкові ліки',
    scrubbedInput: 'Сьогодні твереза, випила ранкові ліки',
    inputMode: 'voice',
    medSchedule: DEFAULT_MED_SCHEDULE,
    anchorDate: '2026-12-15',
  });
  assert.strictEqual(soberUk.sobriety_status, 'sober');
  assert.deepStrictEqual(soberUk.substances_used, []);
  assert.strictEqual(soberUk.meds_time, null); // no time explicitly stated

  const soberSv = parseEntryLocally({
    rawInput: 'Nykter idag, sov 8 timmar',
    scrubbedInput: 'Nykter idag, sov 8 timmar',
    inputMode: 'text',
    medSchedule: DEFAULT_MED_SCHEDULE,
    anchorDate: '2026-12-15',
  });
  assert.strictEqual(soberSv.sobriety_status, 'sober');

  const lapseEntry = parseEntryLocally({
    rawInput: 'Had a lapse after stress, drank wine',
    scrubbedInput: 'Had a lapse after stress, drank wine',
    inputMode: 'text',
    medSchedule: DEFAULT_MED_SCHEDULE,
    anchorDate: '2026-12-15',
  });
  assert.strictEqual(lapseEntry.sobriety_status, 'lapse');
  assert.deepStrictEqual(lapseEntry.substances_used, ['Alcohol']);
});

test('multi-event date anchoring keeps primary entry on anchorDate when note mixes yesterday and today', () => {
  const mixed = parseEntryLocally({
    rawInput: 'Yesterday I slept 5h, today took morning meds at 09:05',
    scrubbedInput: 'Yesterday I slept 5h, today took morning meds at 09:05',
    inputMode: 'text',
    medSchedule: DEFAULT_MED_SCHEDULE,
    anchorDate: '2026-12-15',
  });
  assert.strictEqual(mixed.event_date, '2026-12-15');
  assert.strictEqual(mixed.meds_time, '09:05');
});

test('vitals shorthand parsing: "BP 125 over 82, pulse 74, sitting down" and "125/82 p74"', () => {
  const full = parseEntryLocally({
    rawInput: 'BP 125 over 82, pulse 74, sitting down',
    scrubbedInput: 'BP 125 over 82, pulse 74, sitting down',
    inputMode: 'voice',
    medSchedule: DEFAULT_MED_SCHEDULE,
    anchorDate: '2026-12-15',
  });
  assert.strictEqual(full.vitals.bp_systolic, 125);
  assert.strictEqual(full.vitals.bp_diastolic, 82);
  assert.strictEqual(full.vitals.pulse_bpm, 74);
  assert.strictEqual(full.vitals.context, 'sitting down');
  assert.strictEqual(full.vitals.vitals_time, null);

  const short = parseEntryLocally({
    rawInput: '125/82 p74',
    scrubbedInput: '125/82 p74',
    inputMode: 'text',
    medSchedule: DEFAULT_MED_SCHEDULE,
    anchorDate: '2026-12-15',
  });
  assert.strictEqual(short.vitals.bp_systolic, 125);
  assert.strictEqual(short.vitals.bp_diastolic, 82);
  assert.strictEqual(short.vitals.pulse_bpm, 74);
  assert.strictEqual(short.vitals.context, null);
  assert.strictEqual(short.vitals.vitals_time, null);
});

test('deterministic 112 / 1177 red-flag triggers across EN, SV, and UK', () => {
  assert.strictEqual(checkRedFlags('I have severe chest pain right now').level, '112');
  assert.strictEqual(checkRedFlags('Jag har bröstsmärta och kan inte andas').level, '112');
  assert.strictEqual(checkRedFlags('Сильний біль у грудях, втратила свідомість').level, '112');
  assert.strictEqual(checkRedFlags('Svår abstinens och kraftig yrsel').level, '1177');
  assert.strictEqual(checkRedFlags('Slept 7 hours, took Elvanse, calm day').level, 'none');
});

test('local PII scrubber replaces clinics, names, and Swedish personnummer before API call', () => {
  const { scrubbed, replacementsCount } = scrubPii(
    'Met Dr. Lindqvist at Nordhemskliniken, ID 19900512-1234, email test@example.se',
    {
      enabled: true,
      customNames: ['Anna'],
      customClinics: ['Nordhemskliniken'],
    },
  );
  assert.ok(replacementsCount >= 4);
  assert.ok(!scrubbed.includes('Lindqvist'));
  assert.ok(!scrubbed.includes('Nordhemskliniken'));
  assert.ok(!scrubbed.includes('19900512-1234'));
  assert.ok(!scrubbed.includes('test@example.se'));
  assert.ok(scrubbed.includes('[CLINIC]'));
  assert.ok(scrubbed.includes('[ID]'));
});

test('system prompt includes sobriety, meds_skipped, energy, vitals metadata, safety signal, and clean output hygiene without trailing backticks', () => {
  const prompt = buildSystemPrompt(DEFAULT_MED_SCHEDULE, '2026-12-15');
  assert.ok(!prompt.endsWith('`'));
  assert.ok(prompt.includes('sobriety_status'));
  assert.ok(prompt.includes('meds_skipped'));
  assert.ok(prompt.includes('energy_level'));
  assert.ok(prompt.includes('vitals_time'));
  assert.ok(prompt.includes('coping_used'));
  assert.ok(prompt.includes('safety_flag_mentioned'));
  assert.ok(prompt.includes('OUTPUT & SCHEMA HYGIENE'));
});
