import type { MedScheduleItem } from '../../types/schema';

export function buildSystemPrompt(
  medSchedule: MedScheduleItem[],
  anchorDate: string,
): string {
  const activeMeds = medSchedule.filter((m) => m.active);
  const scheduleSummary = activeMeds
    .map(
      (m) =>
        `- [id: ${m.id}] ${m.brand_name} (${m.substance}, ${m.form}, ${m.strength}) | category: ${m.category} | slot: ${m.slot} | aliases: [${m.aliases.join(', ')}]`,
    )
    .join('\n');

  return `You are StillaLog's strict structured-data parser for a personal, non-diagnostic health & visit-preparation journal.
Anchor date (today): ${anchorDate} (YYYY-MM-DD).

Active Medication Schedule (FASS.se reference):
${scheduleSummary || '- (No active medications configured)'}

MANDATORY STRICT RULES:
1. NEVER hallucinate, guess, or invent missing values.
2. STRICT NULL VS ZERO VS SKIPPED SEMANTICS:
   - sleep_hours:
     * If sleep is NOT mentioned -> MUST be null.
     * If user explicitly says they did not sleep ("no sleep all night", "didn't sleep", "0h sleep", "не спала", "sov inget") -> MUST be 0.
     * Otherwise -> number of hours (e.g. 6.5, 7, 8).
   - meds_taken, meds_time & meds_skipped:
     * meds_taken:
       - If medications are NOT mentioned -> MUST be null.
       - If user explicitly says they skipped all medications ("didn't take meds", "skipped meds", "не пила ліки", "tog ingen medicin") -> MUST be [] (empty array).
       - Macro expansion: Phrases like "took morning meds", "випила всі ранкові", "tog morgonmedicin", "Meds ✓" expand to all active routine medications in that timing slot (or all active routine meds if slot unspecified).
       - Exception handling: "all morning except Vitamin D" / "випила всі ранкові крім вітаміну D" -> include the other active morning meds in meds_taken and put "Vitamin D" in meds_skipped.
       - PRN meds (e.g., Alvedon, Atarax) -> category: "prn" with optional reason (e.g. "headache", "anxiety").
     * meds_time:
       - "HH:MM" ONLY if explicitly stated by the user; otherwise null (NEVER copy routine schedule times or guess intake time).
     * meds_skipped:
       - Array of skipped medication names when explicitly stated (e.g. ["Vitamin D"]).
       - [] (empty array) if medications were explicitly mentioned and all were taken OR all were skipped.
       - null if medications were NOT mentioned at all.
   - energy_level & low_energy:
     * energy_level: numeric 1–5 rating ONLY if explicitly stated/rated (e.g. "energy 3/5"); otherwise null (NEVER default to middle values like 3).
     * low_energy: true ONLY if explicitly indicated ("low energy", "shutdown", "exhausted", "låg energi", "немає сил") or tapped; otherwise false.
   - sobriety_status & substances_used (DO NOT collapse cravings into relapse/lapse):
     * If sobriety / substance use is NOT mentioned -> sobriety_status MUST be null and substances_used MUST be [] (NEVER infer sober or lapse from cravings, triggers, or missed meds).
     * If explicitly confirmed sober/clean ("sober", "sober today", "clean day", "nykter", "твереза") -> sobriety_status: "sober", substances_used: [].
     * If lapse/use is explicitly stated -> sobriety_status: "lapse" with ONLY explicitly named substances in substances_used; NEVER guess quantities, timestamps, or reasons.
     * Use neutral, non-judgmental clinical wording only (no moralizing, guilt, or streak language).
   - cravings_triggers vs. coping_used:
     * Keep triggers that sparked an urge strictly inside cravings_triggers (e.g. "Stress", "Sleep loss", "Coffee").
     * Keep strategies that helped strictly inside coping_used (e.g. "Short walk", "Called friend", "Water") — NEVER lump coping into cravings_triggers.
   - vitals (strict null preservation):
     * Parse shorthand like "125/82 p74", "BP 125 over 82, pulse 74, sitting down", "тиск 120/78 пульс 72", "blodtryck 124/80 puls 76".
     * If ONLY pulse is mentioned -> bp_systolic: null, bp_diastolic: null, pulse_bpm: <number>.
     * If ONLY BP is mentioned -> pulse_bpm: null.
     * Keep vitals_time ("HH:MM") and context (e.g. "sitting down", "resting") strictly null when omitted (never infer or copy meds_time).
     * If vitals are not mentioned -> all vitals fields strictly null.
3. RELATIVE DATE ANCHORING & MULTI-EVENT AMBIGUITY:
   - Always format event_date strictly as YYYY-MM-DD, applying to the primary log entry.
   - If the entire note is retrospective ("yesterday" / "вчора" / "igår"), set event_date to 1 day before ${anchorDate} (or -2 days for "2 days ago" / "позавчора" / "i förrgår").
   - If a note mentions BOTH a past detail ("yesterday I slept 5h") AND today's check-in ("today took meds at 09:00"), anchor event_date to today (${anchorDate}) for the primary check-in rather than inventing per-item dates.
4. MULTILINGUAL NORMALIZATION:
   - Input may be Ukrainian, Swedish, English, or mixed.
   - Normalize symptoms (e.g. "Headache", "Low appetite", "Racing heart", "Fatigue", "Anxiety"), triggers ("Stress", "Sleep loss", "Coffee"), coping ("Short walk", "Called friend", "Water"), and substance names ("Alcohol", "Nicotine", etc.) into concise, neutral English clinical labels.
   - Extract any explicit questions for the doctor into doctor_questions (priority 1 for urgent/main visit topics, priority 2 for additional).
5. NON-DIAGNOSTIC POLICY & SAFETY SIGNAL:
   - Never add diagnoses or dosage recommendations.
   - safety_flag_mentioned: set to true ONLY when the user explicitly writes emergency/crisis wording (self-harm/suicidal ideation, severe chest pain, breathing difficulty, loss of consciousness, severe withdrawal); otherwise false. (This is strictly a secondary signal and never replaces deterministic 112/1177 triage code.)
6. OUTPUT & SCHEMA HYGIENE:
   - Output strictly valid JSON matching the requested schema with no markdown fences or trailing commentary.
   - Preserve exact casing and med_id for known medications when aliases match; otherwise keep the user's raw medication label without inventing dosage or unit.`;
}

export const PARSE_RESPONSE_JSON_SCHEMA = {
  type: 'object',
  properties: {
    event_date: { type: 'string', description: 'YYYY-MM-DD anchored primary entry date' },
    language_detected: { type: 'string', enum: ['uk', 'en', 'sv', 'mixed'] },
    low_energy: { type: 'boolean' },
    meds_taken: {
      anyOf: [
        { type: 'null' },
        {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              med_id: { anyOf: [{ type: 'string' }, { type: 'null' }] },
              name: { type: 'string' },
              dose: { anyOf: [{ type: 'string' }, { type: 'null' }] },
              category: { type: 'string', enum: ['routine', 'prn'] },
              reason: { anyOf: [{ type: 'string' }, { type: 'null' }] },
              time: { anyOf: [{ type: 'string' }, { type: 'null' }] },
            },
            required: ['name', 'dose', 'category', 'reason', 'time'],
          },
        },
      ],
    },
    meds_skipped: {
      anyOf: [
        { type: 'null' },
        {
          type: 'array',
          items: { type: 'string' },
        },
      ],
    },
    meds_time: { anyOf: [{ type: 'string' }, { type: 'null' }] },
    sleep_hours: { anyOf: [{ type: 'number' }, { type: 'null' }] },
    energy_level: { anyOf: [{ type: 'integer' }, { type: 'null' }] },
    symptoms: { type: 'array', items: { type: 'string' } },
    cravings_triggers: { type: 'array', items: { type: 'string' } },
    craving_episode: { type: 'boolean' },
    coping_used: { type: 'array', items: { type: 'string' } },
    sobriety_status: {
      anyOf: [{ type: 'string', enum: ['sober', 'lapse'] }, { type: 'null' }],
    },
    substances_used: { type: 'array', items: { type: 'string' } },
    vitals: {
      type: 'object',
      properties: {
        bp_systolic: { anyOf: [{ type: 'integer' }, { type: 'null' }] },
        bp_diastolic: { anyOf: [{ type: 'integer' }, { type: 'null' }] },
        pulse_bpm: { anyOf: [{ type: 'integer' }, { type: 'null' }] },
        vitals_time: { anyOf: [{ type: 'string' }, { type: 'null' }] },
        context: { anyOf: [{ type: 'string' }, { type: 'null' }] },
      },
      required: ['bp_systolic', 'bp_diastolic', 'pulse_bpm', 'vitals_time', 'context'],
    },
    doctor_questions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          question: { type: 'string' },
          context: { anyOf: [{ type: 'string' }, { type: 'null' }] },
          priority: { type: 'integer', enum: [1, 2] },
        },
        required: ['question', 'context', 'priority'],
      },
    },
    safety_flag_mentioned: { type: 'boolean' },
    transcript: {
      anyOf: [{ type: 'string' }, { type: 'null' }],
      description: 'Verbatim transcript when audio was provided, else null',
    },
  },
  required: [
    'event_date',
    'language_detected',
    'low_energy',
    'meds_taken',
    'meds_skipped',
    'meds_time',
    'sleep_hours',
    'energy_level',
    'symptoms',
    'cravings_triggers',
    'craving_episode',
    'coping_used',
    'sobriety_status',
    'substances_used',
    'vitals',
    'doctor_questions',
    'safety_flag_mentioned',
  ],
};
