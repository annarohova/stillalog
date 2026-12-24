import type {
  AppSettings,
  DoctorQuestion,
  InputMode,
  LogEntry,
  MedScheduleItem,
  MedTakenRecord,
  SobrietyStatus,
  Vitals,
} from '../../types/schema';
import { createEmptyVitals } from '../../types/schema';
import { detectDeviceLabel, normalizeLogEntry } from '../storage/jsonMerge';
import { scrubPii } from './piiScrubber';
import { checkRedFlags } from './redFlagCheck';

export interface ParseEntryOptions {
  rawInput: string;
  inputMode: InputMode;
  medSchedule: MedScheduleItem[];
  settings: AppSettings;
  anchorDate?: string; // YYYY-MM-DD
  audioBase64?: string;
  audioMimeType?: string;
}

export interface ParseEntryResult {
  entry: LogEntry;
  piiReplacements: number;
  usedEngine: 'gemini' | 'local';
}

function shiftDate(anchorDate: string, deltaDays: number): string {
  const d = new Date(`${anchorDate}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

function detectLanguage(text: string): 'uk' | 'en' | 'sv' | 'mixed' {
  const hasCyrillic = /[а-яіїєґ]/i.test(text);
  const hasSwedishChars = /[åäö]/i.test(text) || /\b(?:sov|tog|blodtryck|puls|huvudvärk|sug|läkare|igår|nykter|återfall)\b/i.test(text);
  const hasEnglish = /\b(?:slept|sleep|meds|took|skipped|pulse|headache|craving|yesterday|sitting|didn't|sober|lapse)\b/i.test(text);

  const count = [hasCyrillic, hasSwedishChars, hasEnglish].filter(Boolean).length;
  if (count > 1) return 'mixed';
  if (hasCyrillic) return 'uk';
  if (hasSwedishChars) return 'sv';
  return 'en';
}

/**
 * Primary event_date anchoring (strict YYYY-MM-DD):
 * - If a note mixes a past reference ("yesterday I slept 5h") with today's check-in ("today took meds"),
 *   anchor to today (anchorDate) for the primary entry.
 * - If purely retrospective ("yesterday..." / "вчора..." / "igår..."), shift accordingly.
 */
function extractEventDate(text: string, anchorDate: string): string {
  const explicitIso = text.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (explicitIso) {
    return explicitIso[1];
  }

  const mentionsToday =
    /\b(?:today|this\s+morning|right\s+now|idag|i\s+dag)\b/i.test(text) || /сьогодні/i.test(text);

  if (mentionsToday) {
    return anchorDate;
  }

  if (/\b(?:2\s+days\s+ago|two\s+days\s+ago|i\s+förrgår)\b/i.test(text) || /позавчора/i.test(text)) {
    return shiftDate(anchorDate, -2);
  }
  if (/\b(?:yesterday|igår|i\s+går)\b/i.test(text) || /вчора/i.test(text)) {
    return shiftDate(anchorDate, -1);
  }
  return anchorDate;
}

function extractSleepHours(text: string): number | null {
  // Explicit confirmed zero sleep (NEVER confuse with unmentioned -> null)
  const zeroPatterns = [
    /\b0\s*(?:h|hr|hrs|hours?|tim|timmar)\b/i,
    /0\s*(?:год|годин)/i,
    /\bno\s+sleep(?:\s+all\s+night)?\b/i,
    /\bdid(?:n't|\s+not)\s+sleep\b/i,
    /\bsleepless\s+night\b/i,
    /\bsov\s+(?:inget|inte|0)\b/i,
    /\bingen\s+sömn\b/i,
    /не\s+спал[аи]?(?:\s+всю\s+ніч)?/i,
    /взагалі\s+не\s+спал[аи]?/i,
    /без\s+сну/i,
  ];
  if (zeroPatterns.some((re) => re.test(text))) {
    return 0;
  }

  // Positive sleep hours
  const sleepPatterns = [
    /(?:slept|sleep|sov)\s*(?:about|around|ca|~)?\s*(\d{1,2}(?:[.,]\d)?)\s*(?:h|hr|hrs|hours?|tim|timmar)?\b/i,
    /(\d{1,2}(?:[.,]\d)?)\s*(?:h|hr|hrs|hours?|tim|timmar)\s*(?:of\s+)?(?:sleep|sömn)\b/i,
    /спал[аи]?\s*(?:приблизно|десь)?\s*(\d{1,2}(?:[.,]\d)?)\s*(?:год|годин|г)?/i,
    /(\d{1,2}(?:[.,]\d)?)\s*(?:год|годин)\s*сну/i,
  ];

  for (const re of sleepPatterns) {
    const match = text.match(re);
    if (match?.[1]) {
      const val = parseFloat(match[1].replace(',', '.'));
      if (Number.isFinite(val) && val >= 0 && val <= 24) {
        return val;
      }
    }
  }

  return null;
}

function extractVitals(text: string): Vitals {
  const vitals = createEmptyVitals();

  // Blood pressure: "BP 125 over 82", "125/82", "тиск 125/82", "blodtryck 125/82"
  const bpSlash = text.match(
    /(?:bp|blood\s+pressure|blodtryck|тиск)?\s*\b([89]\d|1\d{2}|2[0-4]\d)\s*(?:\/|over|över|на)\s*([4-9]\d|1[0-4]\d)\b/i,
  );
  if (bpSlash) {
    const sys = parseInt(bpSlash[1], 10);
    const dia = parseInt(bpSlash[2], 10);
    // Guard against matching dates like 12/20 by ensuring systolic >= 80 and systolic > diastolic
    if (sys >= 80 && dia >= 40 && sys > dia) {
      vitals.bp_systolic = sys;
      vitals.bp_diastolic = dia;
    }
  }

  // Pulse: "pulse 74", "p74", "p 74", "puls 74", "пульс 74", "hr 74", "74 bpm"
  const pulseMatch =
    text.match(/(?:pulse|puls|hr|heart\s*rate|пульс|\bp)\s*[:=]?\s*(\d{2,3})\b/i) ??
    text.match(/\b(\d{2,3})\s*bpm\b/i);
  if (pulseMatch?.[1]) {
    const bpm = parseInt(pulseMatch[1], 10);
    if (bpm >= 35 && bpm <= 220) {
      vitals.pulse_bpm = bpm;
    }
  }

  const hasVitals = vitals.bp_systolic !== null || vitals.pulse_bpm !== null;
  if (!hasVitals) {
    return vitals;
  }

  // Explicit vitals_time only when explicitly attached to the vitals clause (never copied from meds_time)
  const vitalsTimeMatch = text.match(
    /(?:bp|blood\s+pressure|blodtryck|тиск|pulse|puls|пульс|p\d{2,3})[^.,;\n]{0,30}?(?:at|kl\.?|о|в)\s*([01]?\d|2[0-3]):([0-5]\d)\b/i,
  );
  if (vitalsTimeMatch) {
    vitals.vitals_time = `${vitalsTimeMatch[1].padStart(2, '0')}:${vitalsTimeMatch[2]}`;
  }

  // Context phrases (strictly null when omitted)
  const contexts: string[] = [];
  if (/\b(?:sitting\s+down|seated|sitting|sittande)\b/i.test(text) || /сидячи/i.test(text)) {
    contexts.push('sitting down');
  }
  if (/\b(?:resting|at\s+rest|vila|i\s+vila)\b/i.test(text) || /у\s+спокої/i.test(text)) {
    contexts.push('resting');
  }
  if (/\b(?:standing|stående)\b/i.test(text) || /стоячи/i.test(text)) {
    contexts.push('standing');
  }
  if (/\b(?:after\s+coffee|efter\s+kaffe)\b/i.test(text) || /після\s+кави/i.test(text)) {
    contexts.push('after coffee');
  }
  if (/\b(?:after\s+(?:morning\s+)?meds|efter\s+medicin)\b/i.test(text) || /після\s+ліків/i.test(text)) {
    contexts.push('after meds');
  }
  if (contexts.length > 0) {
    vitals.context = contexts.join(', ');
  }

  return vitals;
}

function extractTime(text: string): string | null {
  const m = text.match(/(?:at|kl\.?|о|в)?\s*\b([01]?\d|2[0-3]):([0-5]\d)\b/i);
  if (!m) return null;
  return `${m[1].padStart(2, '0')}:${m[2]}`;
}

function extractMedications(
  text: string,
  medSchedule: MedScheduleItem[],
): { meds_taken: MedTakenRecord[] | null; meds_skipped: string[] | null; meds_time: string | null } {
  const lower = text.toLowerCase();
  const activeMeds = medSchedule.filter((m) => m.active);
  const allMeds = medSchedule;
  // Exclude times explicitly belonging to vitals clause when extracting meds_time
  const textWithoutVitalsClause = text.replace(
    /(?:bp|blood\s+pressure|blodtryck|тиск|pulse|puls|пульс)[^.,;\n]*/gi,
    '',
  );
  const timeFound = extractTime(textWithoutVitalsClause);

  // 1. Explicit full skip ("didn't take meds", "skipped meds", "не пила ліки", "tog ingen medicin")
  const explicitFullSkip = [
    /\bdid(?:n't|\s+not)\s+take\s+(?:my\s+|any\s+)?(?:meds|medication|medications|pills)\b/i,
    /\bskipped\s+(?:all\s+|my\s+)?(?:meds|medication|medications)\b/i,
    /\bno\s+meds\s+today\b/i,
    /\btog\s+(?:ingen|inte)\s+medicin\b/i,
    /\bhoppade\s+över\s+medicin/i,
    /не\s+пил[аи]?\s+(?:ліки|таблетки|медикаменти)/i,
    /пропустил[аи]?\s+(?:всі\s+)?ліки/i,
  ].some((re) => re.test(text));

  if (explicitFullSkip) {
    return { meds_taken: [], meds_skipped: [], meds_time: null };
  }

  const takenMap = new Map<string, MedTakenRecord>();
  const skippedSet = new Set<string>();

  // 2. Check exception clause: "except X", "крім X", "förutom X", "skipped X", "didn't take X"
  const exceptionMatch = text.match(/(?:except|without|förutom|utan|крім|окрім|без)\s+([^.,;\n]+)/i);
  const exceptionClause = exceptionMatch ? exceptionMatch[1].toLowerCase() : '';

  const findMentionedMeds = (segment: string): MedScheduleItem[] => {
    const segLower = segment.toLowerCase();
    return allMeds.filter(
      (m) =>
        segLower.includes(m.brand_name.toLowerCase()) ||
        segLower.includes(m.substance.toLowerCase()) ||
        m.aliases.some((a) => a.length >= 3 && segLower.includes(a.toLowerCase())),
    );
  };

  if (exceptionClause) {
    for (const m of findMentionedMeds(exceptionClause)) {
      skippedSet.add(m.brand_name);
    }
  }

  // Specific medication skip: "skipped Elvanse", "didn't take Quetiapine", "не пила кветіапін"
  const specificSkipRegex =
    /(?:did(?:n't|\s+not)\s+take|skipped|forgot|hoppade\s+över|tog\s+inte|не\s+пил[аи]?|пропустил[аи]?)\s+([^.,;\n]+)/gi;
  let skipMatch: RegExpExecArray | null;
  while ((skipMatch = specificSkipRegex.exec(text)) !== null) {
    for (const m of findMentionedMeds(skipMatch[1])) {
      skippedSet.add(m.brand_name);
    }
  }

  // 3. Macro expansion: morning / evening / general "Meds ✓"
  const tookMorningMacro =
    /\b(?:morning\s+meds|took\s+(?:all\s+)?morning|tog\s+morgonmedicin|morgon\s*✓)\b/i.test(text) ||
    /випил[аи]?\s+(?:всі\s+)?ранкові/i.test(text) ||
    /ранкові\s+ліки/i.test(text);

  const tookEveningMacro =
    /\b(?:evening\s+meds|took\s+(?:all\s+)?evening|tog\s+kvällsmedicin|kväll\s*✓)\b/i.test(text) ||
    /випил[аи]?\s+(?:всі\s+)?вечірні/i.test(text) ||
    /вечірні\s+ліки/i.test(text);

  const tookAllMedsMacro =
    /\bmeds\s*✓/i.test(text) ||
    /\btook\s+(?:all\s+)?(?:my\s+)?(?:routine\s+)?meds\b/i.test(text) ||
    /\btog\s+(?:min\s+|all\s+)?medicin\b/i.test(text) ||
    /випил[аи]?\s+(?:всі\s+)?ліки/i.test(text);

  if (tookMorningMacro) {
    const morningMeds = medSchedule.filter((m) => m.category === 'routine' && m.slot === 'morning' && (m.active || exceptionClause.length > 0));
    const pool = activeMeds.filter((m) => m.category === 'routine' && m.slot === 'morning');
    const chosen = pool.length > 0 ? pool : morningMeds;
    for (const m of chosen) {
      if (!skippedSet.has(m.brand_name)) {
        takenMap.set(m.brand_name, {
          med_id: m.id,
          name: m.brand_name,
          dose: m.strength,
          category: 'routine',
          reason: null,
          time: timeFound,
        });
      }
    }
  }

  if (tookEveningMacro) {
    for (const m of activeMeds.filter((item) => item.category === 'routine' && (item.slot === 'evening' || item.slot === 'night'))) {
      if (!skippedSet.has(m.brand_name)) {
        takenMap.set(m.brand_name, {
          med_id: m.id,
          name: m.brand_name,
          dose: m.strength,
          category: 'routine',
          reason: null,
          time: timeFound,
        });
      }
    }
  }

  if (tookAllMedsMacro && !tookMorningMacro && !tookEveningMacro) {
    for (const m of activeMeds.filter((item) => item.category === 'routine')) {
      if (!skippedSet.has(m.brand_name)) {
        takenMap.set(m.brand_name, {
          med_id: m.id,
          name: m.brand_name,
          dose: m.strength,
          category: 'routine',
          reason: null,
          time: timeFound,
        });
      }
    }
  }

  // 4. Individual medication mentions (excluding those in skippedSet)
  // Avoid matching meds that only appear inside a doctor question ("ask about Elvanse timing")
  const textWithoutQuestions = text.replace(/(?:question|ask\s+(?:doctor|about)|питання|fråga)\s*[:\-].*$/gim, '');
  for (const m of allMeds) {
    if (skippedSet.has(m.brand_name) || takenMap.has(m.brand_name)) continue;
    const isMentioned =
      textWithoutQuestions.toLowerCase().includes(m.brand_name.toLowerCase()) ||
      textWithoutQuestions.toLowerCase().includes(m.substance.toLowerCase()) ||
      m.aliases.some((a) => a.length >= 3 && textWithoutQuestions.toLowerCase().includes(a.toLowerCase()));

    if (isMentioned) {
      const doseMatch = textWithoutQuestions.match(
        new RegExp(`${m.brand_name}[^\\d]{0,12}(\\d+\\s*(?:mg|IE|mcg))`, 'i'),
      );
      let reason: string | null = null;
      if (m.category === 'prn') {
        if (/\b(?:headache|huvudvärk)\b/i.test(lower) || /голов/i.test(lower)) reason = 'headache';
        else if (/\b(?:anxiety|ångest|oro)\b/i.test(lower) || /тривог/i.test(lower)) reason = 'anxiety';
        else if (/\b(?:pain|värk)\b/i.test(lower) || /біль/i.test(lower)) reason = 'pain';
      }
      takenMap.set(m.brand_name, {
        med_id: m.id,
        name: m.brand_name,
        dose: doseMatch ? doseMatch[1] : m.strength,
        category: m.category,
        reason,
        time: m.category === 'routine' ? timeFound : null,
      });
    }
  }

  const takenList = Array.from(takenMap.values());
  const skippedList = Array.from(skippedSet);

  if (takenList.length === 0 && skippedList.length === 0) {
    // Strictly null for BOTH meds_taken and meds_skipped when medications were NOT mentioned at all
    return { meds_taken: null, meds_skipped: null, meds_time: null };
  }

  return {
    meds_taken: takenList,
    meds_skipped: skippedList,
    meds_time: takenList.some((m) => m.category === 'routine') ? timeFound : null,
  };
}

/**
 * Strict null rules for energy:
 * - energy_level: numeric 1..5 ONLY when explicitly stated/rated; otherwise null (never default to midpoint).
 * - low_energy: true ONLY when explicitly stated or tapped; otherwise false.
 */
function extractEnergy(text: string): { energy_level: number | null; low_energy: boolean } {
  const lowEnergy =
    /\b(?:low\s+energy|shutdown|nonverbal|exhausted|låg\s+energi|slutkörd)\b/i.test(text) ||
    /немає\s+сил|низька\s+енергія/i.test(text);

  const explicit = text.match(/(?:energy|energi|енергія)\s*[:=]?\s*([1-5])(?:\s*\/\s*5)?\b/i);
  if (explicit?.[1]) {
    const level = parseInt(explicit[1], 10);
    return { energy_level: level, low_energy: lowEnergy };
  }

  return { energy_level: null, low_energy: lowEnergy };
}

/**
 * Strict null-safe sobriety extraction (NEVER collapse cravings or missed meds into lapse):
 * - Not mentioned -> { sobriety_status: null, substances_used: [] }
 * - Explicitly confirmed sober/clean -> { sobriety_status: 'sober', substances_used: [] }
 * - Explicitly reported lapse/use -> { sobriety_status: 'lapse', substances_used: [...] }
 */
function extractSobriety(text: string): {
  sobriety_status: SobrietyStatus | null;
  substances_used: string[];
} {
  // Check explicit lapse/use first (distinct from craving wording like "wanted to drink" / "craving")
  const explicitLapsePatterns = [
    /\b(?:lapsed|lapse|relapsed|relapse|slipped\s+up)\b/i,
    /\b(?:had\s+(?:a\s+)?(?:drink|drinks|beer|wine|vodka|alcohol)|drank\s+(?:alcohol|wine|beer|vodka|whiskey|gin|rum|liquor|spirits))\b/i,
    /\b(?:used|smoked)\s+(?:cannabis|weed|marijuana|cocaine|amphetamine|nicotine|snus|opioids?|benzos?)\b/i,
    /\b(?:återfall|drack\s+(?:alkohol|vin|öl|sprit)|tog\s+(?:droger|cannabis|amfetamin|kokain))\b/i,
    /зірвал[аи]ся|зрив|випил[аи]\s+(?:алкоголь|вино|пиво|горілк|віскі)|вживал[аи]\s+(?:алкоголь|канабіс|нікотин|наркотик)/i,
  ];

  // Guard against negation right before drinking ("didn't drink", "did not drink", "drack inte", "не пила алкоголь")
  const negatedDrinking =
    /\b(?:did(?:n't|\s+not)\s+drink|no\s+alcohol|drack\s+inte|inte\s+druckit)\b/i.test(text) ||
    /не\s+пил[аи]?\s+(?:алкоголь|вино|пиво)/i.test(text);

  if (!negatedDrinking && explicitLapsePatterns.some((re) => re.test(text))) {
    const substances: string[] = [];
    const substanceChecks: Array<[string, RegExp]> = [
      ['Alcohol', /\b(?:alcohol|wine|beer|vodka|whiskey|gin|rum|liquor|spirits|drink|drinks|alkohol|vin|öl|sprit)\b|алкогол|вино|пиво|горілк|віскі/i],
      ['Cannabis', /\b(?:cannabis|weed|marijuana|hasch)\b|канабіс|марихуан/i],
      ['Nicotine', /\b(?:nicotine|snus|cigarettes?|vape|nikotin)\b|нікотин|сигарет/i],
      ['Stimulants (non-prescribed)', /\b(?:cocaine|kokain|street\s+amphetamine)\b|кокаїн/i],
    ];
    for (const [label, re] of substanceChecks) {
      if (re.test(text)) substances.push(label);
    }
    return { sobriety_status: 'lapse', substances_used: substances };
  }

  // Explicit sober / clean confirmation
  const explicitSoberPatterns = [
    /\b(?:sober(?:\s+today)?|stayed\s+sober|clean\s+day|alcohol[- ]?free|nykter(?:\s+idag)?|alkoholfri|höll\s+mig\s+nykter)\b/i,
    /тверез[аий]|без\s+алкогол/i,
  ];
  if (explicitSoberPatterns.some((re) => re.test(text)) || negatedDrinking) {
    return { sobriety_status: 'sober', substances_used: [] };
  }

  return { sobriety_status: null, substances_used: [] };
}

function extractSymptoms(text: string): string[] {
  const symptoms: string[] = [];
  const checks: Array<[string, RegExp]> = [
    ['Headache', /\b(?:headache|migraine|huvudvärk)\b|голов[аи]\s+болить|болить\s+голова|мігрень/i],
    ['Low appetite', /\b(?:low\s+appetite|no\s+appetite|aptitlös|minskad\s+aptit)\b|немає\s+апетиту|поганий\s+апетит/i],
    ['Racing heart', /\b(?:racing\s+heart|palpitations|hjärtklappning|hög\s+puls)\b|серцебиття|сильне\s+серцебиття/i],
    ['Anxiety', /\b(?:anxiety|anxious|ångest|orolig)\b|тривог[аи]|тривожн/i],
    ['Fatigue', /\b(?:fatigue|tired|trötthet)\b|сильна\s+втома/i],
    ['Dry mouth', /\b(?:dry\s+mouth|muntorrhet)\b|сухість\s+у\s+роті/i],
    ['Nausea', /\b(?:nausea|illamående)\b|нудот[аи]/i],
  ];
  for (const [label, re] of checks) {
    if (re.test(text)) symptoms.push(label);
  }
  return symptoms;
}

function extractCravingsAndCoping(text: string): {
  craving_episode: boolean;
  triggers: string[];
  coping: string[];
} {
  const craving_episode =
    /\b(?:craving|cravings|urge|sug|suget)\b/i.test(text) || /тяга|хотілося\s+випити|сильне\s+бажання/i.test(text);

  const triggers: string[] = [];
  const triggerChecks: Array<[string, RegExp]> = [
    ['Stress', /\b(?:stress|stressed|stressad)\b|стрес/i],
    ['Sleep loss', /\b(?:sleep\s+loss|no\s+sleep|poor\s+sleep|sömnbrist|sov\s+dåligt)\b|недосип|не\s+спал/i],
    ['Coffee', /\b(?:coffee|caffeine|kaffe|koffein)\b|кав[аиу]|кофеїн/i],
    ['Social', /\b(?:party|bar|pub|social|fest)\b|вечірк/i],
    ['Loneliness', /\b(?:lonely|loneliness|ensam)\b|самотн/i],
  ];
  if (craving_episode) {
    for (const [label, re] of triggerChecks) {
      if (re.test(text)) triggers.push(label);
    }
  }

  const coping: string[] = [];
  const copingChecks: Array<[string, RegExp]> = [
    ['Short walk', /\b(?:walk|walked|promenad)\b|прогулянк|пройшлася/i],
    ['Called friend', /\b(?:called\s+(?:a\s+)?friend|ringde\s+(?:en\s+)?vän)\b|подзвонил[аи]\s+другу|подрузі/i],
    ['Water', /\b(?:water|drank\s+water|vatten)\b|вод[аиу]/i],
    ['Breathing', /\b(?:breath|breathing|andningsövning)\b|диханн/i],
  ];
  for (const [label, re] of copingChecks) {
    if (re.test(text)) coping.push(label);
  }

  return { craving_episode, triggers, coping };
}

function extractDoctorQuestions(text: string, eventDate: string): DoctorQuestion[] {
  const questions: DoctorQuestion[] = [];
  const explicitRegex = /(?:question|doctor\s*q|ask\s+doctor|питання(?:\s+до\s+лікаря)?|fråga(?:\s+till\s+läkaren)?)\s*[:\-]\s*([^\n]+)/gi;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = explicitRegex.exec(text)) !== null) {
    const q = match[1].trim();
    if (q.length >= 4) {
      questions.push({
        id: `dq-${eventDate}-${Date.now()}-${idx++}`,
        question: q,
        context: null,
        priority: 1,
        data_ref: `Logged ${eventDate}`,
        date_added: eventDate,
      });
    }
  }

  return questions;
}

/**
 * Deterministic local parser for offline PWA usage and fast unit-test verification.
 * Strictly enforces null vs 0 vs [] semantics across sleep, meds, vitals, energy, and sobriety.
 */
export function parseEntryLocally(params: {
  rawInput: string;
  scrubbedInput: string;
  inputMode: InputMode;
  medSchedule: MedScheduleItem[];
  anchorDate?: string;
}): LogEntry {
  const nowIso = new Date().toISOString();
  const anchorDate = params.anchorDate ?? nowIso.slice(0, 10);
  const text = params.rawInput.trim();
  const event_date = extractEventDate(text, anchorDate);
  const sleep_hours = extractSleepHours(text);
  const vitals = extractVitals(text);
  const { meds_taken, meds_skipped, meds_time } = extractMedications(text, params.medSchedule);
  const { energy_level, low_energy } = extractEnergy(text);
  const { sobriety_status, substances_used } = extractSobriety(text);
  const symptoms = extractSymptoms(text);
  const { craving_episode, triggers, coping } = extractCravingsAndCoping(text);
  const doctor_questions = extractDoctorQuestions(text, event_date);
  const red_flag = checkRedFlags(text, vitals);

  return normalizeLogEntry({
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: nowIso,
    event_date,
    updated_at: nowIso,
    input_mode: params.inputMode,
    language_detected: detectLanguage(text),
    low_energy: params.inputMode === 'low_energy_tap' ? true : low_energy,
    meds_taken,
    meds_skipped,
    meds_time,
    sleep_hours,
    energy_level,
    symptoms,
    cravings_triggers: triggers,
    craving_episode,
    coping_used: coping,
    sobriety_status,
    substances_used,
    vitals,
    doctor_questions,
    raw_notes: text,
    scrubbed_notes: params.scrubbedInput.trim(),
    safety_flag_mentioned: red_flag.level !== 'none',
    red_flag,
    device_origin: detectDeviceLabel(),
  });
}

/**
 * Creates an instant zero-friction Low Energy tap entry.
 * Preserves strict null semantics: sleep_hours=null, meds_taken=null, meds_skipped=null,
 * energy_level=null, sobriety_status=null (never guesses numeric ratings or 0/[]).
 */
export function createLowEnergyEntry(anchorDate?: string): LogEntry {
  const nowIso = new Date().toISOString();
  const event_date = anchorDate ?? nowIso.slice(0, 10);
  return normalizeLogEntry({
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: nowIso,
    event_date,
    updated_at: nowIso,
    input_mode: 'low_energy_tap',
    language_detected: 'en',
    low_energy: true,
    meds_taken: null,
    meds_skipped: null,
    meds_time: null,
    sleep_hours: null,
    energy_level: null,
    symptoms: [],
    cravings_triggers: [],
    craving_episode: false,
    coping_used: [],
    sobriety_status: null,
    substances_used: [],
    vitals: createEmptyVitals(),
    doctor_questions: [],
    raw_notes: 'Low-energy check-in (one-tap)',
    scrubbed_notes: 'Low-energy check-in (one-tap)',
    safety_flag_mentioned: false,
    red_flag: { level: 'none', matchedTerms: [], category: null },
    device_origin: detectDeviceLabel(),
  });
}

/**
 * Unified entry parsing pipeline:
 * rawInput -> local PII scrubber -> deterministic 112/1177 red-flag check ->
 * Gemini server proxy (/api/parse) OR explicit offline local parser -> strict null normalization.
 */
export async function parseEntryPipeline(options: ParseEntryOptions): Promise<ParseEntryResult> {
  const anchorDate = options.anchorDate ?? new Date().toISOString().slice(0, 10);
  const { scrubbed, replacementsCount } = scrubPii(options.rawInput, {
    enabled: options.settings.pii_scrubber_enabled,
    customNames: options.settings.custom_pii_names,
    customClinics: options.settings.custom_pii_clinics,
  });

  // Deterministic safety check always runs locally first (NEVER replaced by LLM)
  const localRedFlag = checkRedFlags(options.rawInput);

  const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
  if (options.settings.parser_mode === 'local' || isOffline) {
    const entry = parseEntryLocally({
      rawInput: options.rawInput,
      scrubbedInput: scrubbed,
      inputMode: options.inputMode,
      medSchedule: options.medSchedule,
      anchorDate,
    });
    return { entry, piiReplacements: replacementsCount, usedEngine: 'local' };
  }

  // Online server-side Gemini Interactions API via /api/parse
  const response = await fetch('/api/parse', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: scrubbed,
      audioBase64: options.audioBase64 ?? null,
      audioMimeType: options.audioMimeType ?? null,
      medSchedule: options.medSchedule,
      anchorDate,
    }),
  });

  if (!response.ok) {
    let errorMessage = `Parser service error (${response.status})`;
    try {
      const errBody = (await response.json()) as { error?: string };
      if (errBody?.error) errorMessage = errBody.error;
    } catch {
      // keep default status error
    }
    throw new Error(errorMessage);
  }

  const data = (await response.json()) as {
    parsed: Partial<LogEntry> & { transcript?: string | null };
  };

  const parsed = data.parsed ?? {};
  const finalRawNotes = options.rawInput.trim() || (parsed.transcript ? parsed.transcript.trim() : '');
  const finalScrubbed = scrubbed.trim() || (parsed.transcript ? scrubPii(parsed.transcript, {
    enabled: options.settings.pii_scrubber_enabled,
    customNames: options.settings.custom_pii_names,
    customClinics: options.settings.custom_pii_clinics,
  }).scrubbed : '');

  const normalized = normalizeLogEntry({
    ...parsed,
    input_mode: options.inputMode,
    raw_notes: finalRawNotes,
    scrubbed_notes: finalScrubbed,
    device_origin: detectDeviceLabel(),
  });

  // Merge deterministic red-flag check (covering both raw notes & parsed vitals)
  // Optional model safety_flag_mentioned acts only as an additive secondary signal (never replaces code guard)
  const combinedRedFlag = checkRedFlags(finalRawNotes, normalized.vitals);
  normalized.red_flag =
    combinedRedFlag.level === '112' || localRedFlag.level === '112'
      ? {
          level: '112',
          matchedTerms: Array.from(new Set([...localRedFlag.matchedTerms, ...combinedRedFlag.matchedTerms])),
          category: combinedRedFlag.category ?? localRedFlag.category,
        }
      : combinedRedFlag.level === '1177' || localRedFlag.level === '1177'
        ? {
            level: '1177',
            matchedTerms: Array.from(new Set([...localRedFlag.matchedTerms, ...combinedRedFlag.matchedTerms])),
            category: combinedRedFlag.category ?? localRedFlag.category,
          }
        : normalized.safety_flag_mentioned
          ? {
              level: '1177',
              matchedTerms: ['urgent wording flagged'],
              category: 'Urgent symptom mentioned',
            }
          : { level: 'none', matchedTerms: [], category: null };

  normalized.safety_flag_mentioned =
    normalized.safety_flag_mentioned || normalized.red_flag.level !== 'none';

  return {
    entry: normalized,
    piiReplacements: replacementsCount,
    usedEngine: 'gemini',
  };
}
