import type { DoctorQuestion, LogEntry, MedScheduleItem } from '../types/schema';
import { createEmptyVitals } from '../types/schema';
import { DEFAULT_MED_SCHEDULE } from './fassReference';

function isoDateDaysAgo(daysAgo: number, anchorDateStr?: string): string {
  const base = anchorDateStr ? new Date(`${anchorDateStr}T12:00:00Z`) : new Date();
  const d = new Date(base.getTime() - daysAgo * 86_400_000);
  return d.toISOString().slice(0, 10);
}

/**
 * Generates a realistic 30-day synthetic dataset anchored to today (or a fixed date for tests),
 * demonstrating every StillaLog contract:
 * - Strict null vs explicit 0h sleep ("no sleep all night")
 * - Taken vs explicitly skipped ([]) vs unlogged (null) medication days
 * - Dose titration step (Elvanse 30 mg -> 50 mg)
 * - PRN medications (Alvedon, Atarax)
 * - Vitals (blood pressure & pulse with sitting-down context)
 * - Cravings, triggers, coping strategies, and Low Energy check-ins
 * - 5 prioritized Doctor Questions to demonstrate Page 2 overflow automatically
 */
export function buildDemoDataset(anchorDateStr?: string): {
  medSchedule: MedScheduleItem[];
  entries: LogEntry[];
  standaloneQuestions: DoctorQuestion[];
} {
  const endDate = anchorDateStr ?? new Date().toISOString().slice(0, 10);
  const doseChangeDate = isoDateDaysAgo(14, endDate);
  const startDate = isoDateDaysAgo(45, endDate);

  const medSchedule: MedScheduleItem[] = DEFAULT_MED_SCHEDULE.map((m) => {
    if (m.id === 'med-elvanse') {
      return {
        ...m,
        effective_from: doseChangeDate,
        dose_history: [
          { effective_from: startDate, dose: '30 mg', note: 'Starting dose' },
          { effective_from: doseChangeDate, dose: '50 mg', note: 'Titration increase' },
        ],
      };
    }
    return { ...m, effective_from: startDate };
  });

  // 21 logged days out of 30 (9 unlogged gaps -> null!)
  // Includes 1 confirmed 0h night, several sleep-null days, 2 explicitly skipped Elvanse days,
  // 1 skipped Quetiapine day, 3 low-energy taps, 6 craving episodes, and 7 vitals readings.
  interface DaySpec {
    daysAgo: number;
    sleep: number | null;
    energy: number | null;
    elvanse: 'taken' | 'skipped' | 'unlogged';
    quetiapine: 'taken' | 'skipped' | 'unlogged';
    medsTime: string | null;
    eveningTime: string | null;
    prn?: Array<{ name: string; dose: string; reason: string }>;
    symptoms?: string[];
    craving?: boolean;
    triggers?: string[];
    coping?: string[];
    lowEnergy?: boolean;
    bpSys?: number | null;
    bpDia?: number | null;
    pulse?: number | null;
    vitalsCtx?: string | null;
    sobriety?: 'sober' | 'lapse' | null;
    substances?: string[];
    lang?: 'uk' | 'en' | 'sv' | 'mixed';
    note: string;
  }

  const specs: DaySpec[] = [
    // Prior window reference days (35..31 days ago) so Δ vs prior sleep is deterministically computed
    {
      daysAgo: 35,
      sleep: 6.0,
      energy: 3,
      elvanse: 'taken',
      quetiapine: 'taken',
      medsTime: '09:15',
      eveningTime: '22:10',
      symptoms: ['Headache'],
      bpSys: 118,
      bpDia: 76,
      pulse: 72,
      vitalsCtx: 'sitting down',
      note: 'Prior period baseline: Elvanse 30 mg at 09:15, slept 6h.',
    },
    {
      daysAgo: 33,
      sleep: 6.5,
      energy: 3,
      elvanse: 'taken',
      quetiapine: 'taken',
      medsTime: '09:00',
      eveningTime: '22:00',
      note: 'Baseline steady day, 6.5h sleep.',
    },
    {
      daysAgo: 31,
      sleep: 6.0,
      energy: 2,
      elvanse: 'taken',
      quetiapine: 'taken',
      medsTime: '09:30',
      eveningTime: '22:30',
      symptoms: ['Low appetite'],
      note: 'Tired evening, 6h sleep.',
    },
    // Current 30-day window (29..0 days ago)
    {
      daysAgo: 28,
      sleep: 6.5,
      energy: 3,
      elvanse: 'taken',
      quetiapine: 'taken',
      medsTime: '08:45',
      eveningTime: '22:00',
      symptoms: ['Headache'],
      prn: [{ name: 'Alvedon', dose: '500 mg', reason: 'headache' }],
      bpSys: 120,
      bpDia: 78,
      pulse: 74,
      vitalsCtx: 'sitting down, morning',
      lang: 'uk',
      note: 'Випила ранкові о 08:45, кветіапін ввечері. Голова боліла, взяла Alvedon 500 mg. Тиск 120/78, пульс 74.',
    },
    {
      daysAgo: 27,
      sleep: 7.5,
      energy: 4,
      elvanse: 'taken',
      quetiapine: 'taken',
      medsTime: '09:05',
      eveningTime: '22:10',
      note: 'Good focus morning, 7.5h sleep, took routine meds.',
    },
    {
      daysAgo: 26,
      sleep: 7.0,
      energy: 3,
      elvanse: 'taken',
      quetiapine: 'taken',
      medsTime: '09:20',
      eveningTime: '22:05',
      symptoms: ['Low appetite'],
      craving: true,
      triggers: ['Stress'],
      coping: ['Short walk', 'Water'],
      note: 'Afternoon stress triggered craving. Took a short walk and drank water.',
    },
    {
      daysAgo: 24,
      sleep: 6.5,
      energy: 3,
      elvanse: 'skipped',
      quetiapine: 'taken',
      medsTime: null,
      eveningTime: '22:20',
      lang: 'en',
      note: 'Did not take Elvanse today because I woke up too late. Took Quetiapine at 22:20.',
    },
    {
      daysAgo: 23,
      sleep: 8.0,
      energy: 4,
      elvanse: 'taken',
      quetiapine: 'taken',
      medsTime: '08:35',
      eveningTime: '21:55',
      bpSys: 118,
      bpDia: 76,
      pulse: 71,
      vitalsCtx: 'resting',
      sobriety: 'sober',
      note: 'Slept 8h, BP 118/76 pulse 71. Calm sober day.',
    },
    {
      daysAgo: 21,
      sleep: null,
      energy: 2,
      elvanse: 'taken',
      quetiapine: 'taken',
      medsTime: '09:40',
      eveningTime: '22:15',
      lowEnergy: true,
      note: 'Low-energy check-in. Routine meds taken.',
    },
    {
      daysAgo: 19,
      sleep: 7.5,
      energy: 3,
      elvanse: 'taken',
      quetiapine: 'taken',
      medsTime: '09:10',
      eveningTime: '22:00',
      symptoms: ['Headache'],
      prn: [{ name: 'Alvedon', dose: '500 mg', reason: 'headache' }],
      craving: true,
      triggers: ['Stress', 'Coffee'],
      coping: ['Called friend'],
      lang: 'sv',
      note: 'Tog morgonmedicin 09:10. Lite huvudvärk och sug efter för mycket kaffe. Ringde en vän.',
    },
    {
      daysAgo: 17,
      sleep: 7.0,
      energy: 3,
      elvanse: 'taken',
      quetiapine: 'taken',
      medsTime: '08:50',
      eveningTime: '22:10',
      symptoms: ['Low appetite'],
      note: 'Routine meds on time. Low appetite at lunch.',
    },
    // Days 16-15 intentionally unlogged (Gap null in chart!)
    {
      daysAgo: 14, // Dose change day: Elvanse 30 -> 50 mg
      sleep: 7.0,
      energy: 4,
      elvanse: 'taken',
      quetiapine: 'taken',
      medsTime: '09:00',
      eveningTime: '22:00',
      symptoms: ['Headache', 'Low appetite'],
      bpSys: 126,
      bpDia: 82,
      pulse: 78,
      vitalsCtx: '2h after 50 mg Elvanse',
      note: 'First day on Elvanse 50 mg. Mild headache, BP 126/82 p78.',
    },
    {
      daysAgo: 13,
      sleep: 4.5,
      energy: 2,
      elvanse: 'taken',
      quetiapine: 'taken',
      medsTime: '09:30',
      eveningTime: '22:45',
      symptoms: ['Racing heart', 'Low appetite'],
      craving: true,
      triggers: ['Sleep loss', 'Coffee'],
      coping: ['Water'],
      bpSys: 132,
      bpDia: 86,
      pulse: 84,
      vitalsCtx: 'after coffee, sitting down',
      note: 'Slept poorly (4.5h), noticed brief racing heart after coffee. BP 132/86 pulse 84.',
    },
    {
      daysAgo: 12,
      sleep: 0, // EXPLICIT CONFIRMED ZERO HOURS!
      energy: 1,
      elvanse: 'skipped',
      quetiapine: 'skipped',
      medsTime: null,
      eveningTime: null,
      lowEnergy: true,
      prn: [{ name: 'Atarax', dose: '10 mg', reason: 'anxiety' }],
      craving: true,
      triggers: ['Sleep loss', 'Stress'],
      coping: ['Called friend', 'Water'],
      lang: 'mixed',
      note: 'No sleep all night (0h confirmed). Skipped routine meds today, took Atarax 10 mg for anxiety.',
    },
    {
      daysAgo: 10,
      sleep: 6.5,
      energy: 3,
      elvanse: 'taken',
      quetiapine: 'taken',
      medsTime: '09:15',
      eveningTime: '21:45',
      symptoms: ['Headache'],
      prn: [{ name: 'Alvedon', dose: '500 mg', reason: 'headache' }],
      note: 'Recovery sleep 6.5h. Back on routine meds.',
    },
    {
      daysAgo: 9,
      sleep: 8.5,
      energy: 4,
      elvanse: 'taken',
      quetiapine: 'taken',
      medsTime: '08:40',
      eveningTime: '22:00',
      bpSys: 124,
      bpDia: 80,
      pulse: 75,
      vitalsCtx: 'sitting down',
      note: 'Good 8.5h sleep. BP 124/80 p75. Steadier mornings.',
    },
    {
      daysAgo: 7,
      sleep: null,
      energy: 3,
      elvanse: 'taken',
      quetiapine: 'taken',
      medsTime: '09:10',
      eveningTime: '22:05',
      symptoms: ['Low appetite'],
      note: 'Meds taken on schedule, forgot to note sleep hours.',
    },
    {
      daysAgo: 6,
      sleep: 7.5,
      energy: 4,
      elvanse: 'taken',
      quetiapine: 'taken',
      medsTime: '08:55',
      eveningTime: '22:00',
      note: '7.5h sleep, calm focus at desk.',
    },
    {
      daysAgo: 5,
      sleep: 8.0,
      energy: 4,
      elvanse: 'taken',
      quetiapine: 'taken',
      medsTime: '09:05',
      eveningTime: '22:15',
      craving: true,
      triggers: ['Stress'],
      coping: ['Short walk'],
      note: 'Work stress in afternoon, walked 20 min and craving passed.',
    },
    {
      daysAgo: 4,
      sleep: 9.5,
      energy: 4,
      elvanse: 'taken',
      quetiapine: 'taken',
      medsTime: '11:15',
      eveningTime: '22:30',
      bpSys: 122,
      bpDia: 79,
      pulse: 73,
      vitalsCtx: 'sitting down, weekend',
      note: 'Weekend lie-in 9.5h sleep. Took Elvanse late at 11:15. BP 122/79 p73.',
    },
    {
      daysAgo: 3,
      sleep: 6.5,
      energy: 3,
      elvanse: 'taken',
      quetiapine: 'taken',
      medsTime: '09:20',
      eveningTime: '23:10',
      prn: [
        { name: 'Alvedon', dose: '500 mg', reason: 'headache' },
        { name: 'Atarax', dose: '10 mg', reason: 'anxiety' },
      ],
      craving: true,
      triggers: ['Sleep loss'],
      coping: ['Short walk', 'Water'],
      note: 'Late evening after weekend sleep shift. Mild craving handled with walk.',
    },
    {
      daysAgo: 2,
      sleep: null,
      energy: 2,
      elvanse: 'taken',
      quetiapine: 'taken',
      medsTime: '09:00',
      eveningTime: '22:05',
      lowEnergy: true,
      symptoms: ['Low appetite'],
      note: 'Low-energy nonverbal day. Quick tap: meds taken.',
    },
    {
      daysAgo: 1,
      sleep: 7.5,
      energy: 4,
      elvanse: 'taken',
      quetiapine: 'taken',
      medsTime: '08:50',
      eveningTime: '22:00',
      bpSys: 125,
      bpDia: 81,
      pulse: 74,
      vitalsCtx: 'sitting down',
      lang: 'sv',
      note: 'Bra morgon, sov 7.5 timmar. Blodtryck 125/81, puls 74. Stadigare morgnar efter vecka 2.',
    },
    {
      daysAgo: 0,
      sleep: 8.0,
      energy: 4,
      elvanse: 'taken',
      quetiapine: 'taken',
      medsTime: '09:00',
      eveningTime: '22:00',
      sobriety: 'sober',
      note: 'Steadier mornings after week 2 on 50 mg. 8h sleep, sober today.',
    },
  ];

  const entries: LogEntry[] = specs.map((spec, idx) => {
    const eventDate = isoDateDaysAgo(spec.daysAgo, endDate);
    const ts = `${eventDate}T${spec.medsTime ?? '20:00'}:00.000Z`;
    const isAfterDoseChange = eventDate >= doseChangeDate;
    const elvanseDose = isAfterDoseChange ? '50 mg' : '30 mg';

    const medsTaken = [] as NonNullable<LogEntry['meds_taken']>;
    const medsSkipped: string[] = [];

    if (spec.elvanse === 'taken') {
      medsTaken.push({
        med_id: 'med-elvanse',
        name: 'Elvanse',
        dose: elvanseDose,
        category: 'routine',
        reason: null,
        time: spec.medsTime,
      });
    } else if (spec.elvanse === 'skipped') {
      medsSkipped.push('Elvanse');
    }

    if (spec.quetiapine === 'taken') {
      medsTaken.push({
        med_id: 'med-quetiapine',
        name: 'Quetiapine',
        dose: '25 mg',
        category: 'routine',
        reason: null,
        time: spec.eveningTime,
      });
    } else if (spec.quetiapine === 'skipped') {
      medsSkipped.push('Quetiapine');
    }

    if (spec.prn) {
      for (const p of spec.prn) {
        medsTaken.push({
          name: p.name,
          dose: p.dose,
          category: 'prn',
          reason: p.reason,
          time: null,
        });
      }
    }

    // Strict distinction: if both routine meds were skipped and no PRN -> [] (explicitly skipped)
    const finalMedsTaken: LogEntry['meds_taken'] =
      spec.elvanse === 'unlogged' && spec.quetiapine === 'unlogged' && !spec.prn?.length
        ? null
        : medsTaken;
    const finalMedsSkipped: LogEntry['meds_skipped'] =
      finalMedsTaken === null && medsSkipped.length === 0 ? null : medsSkipped;

    const vitals = createEmptyVitals();
    if (spec.bpSys != null) vitals.bp_systolic = spec.bpSys;
    if (spec.bpDia != null) vitals.bp_diastolic = spec.bpDia;
    if (spec.pulse != null) vitals.pulse_bpm = spec.pulse;
    if (spec.vitalsCtx) vitals.context = spec.vitalsCtx;
    if (spec.bpSys != null || spec.pulse != null) {
      vitals.vitals_time = spec.medsTime ?? '10:30';
    }

    return {
      id: `demo-${eventDate}-${idx}`,
      timestamp: ts,
      event_date: eventDate,
      updated_at: ts,
      input_mode: spec.lowEnergy ? 'low_energy_tap' : 'demo',
      language_detected: spec.lang ?? 'en',
      low_energy: Boolean(spec.lowEnergy),
      meds_taken: finalMedsTaken,
      meds_skipped: finalMedsSkipped,
      meds_time: spec.medsTime,
      sleep_hours: spec.sleep,
      energy_level: spec.energy,
      symptoms: spec.symptoms ?? [],
      cravings_triggers: spec.triggers ?? [],
      craving_episode: Boolean(spec.craving),
      coping_used: spec.coping ?? [],
      sobriety_status: spec.sobriety ?? null,
      substances_used: spec.sobriety === 'lapse' ? (spec.substances ?? []) : [],
      vitals,
      doctor_questions: [],
      raw_notes: spec.note,
      scrubbed_notes: spec.note,
      safety_flag_mentioned: false,
      red_flag: { level: 'none', matchedTerms: [], category: null },
      device_origin: 'demo',
    };
  });

  const standaloneQuestions: DoctorQuestion[] = [
    {
      id: 'dq-1',
      question: 'Should Elvanse 50 mg timing stay before 10:00 on weekends to avoid late sleep?',
      context: 'Taking it at 11:15 on weekend delayed evening sleep to 23:10.',
      priority: 1,
      data_ref: `Dose change ${doseChangeDate} · intake 08:35–11:15`,
      date_added: isoDateDaysAgo(4, endDate),
    },
    {
      id: 'dq-2',
      question: 'Is the brief BP rise (132/86, pulse 84) after coffee on 50 mg expected, or should I cut caffeine completely?',
      context: 'Resting readings without coffee stayed around 122–125 / 79–81.',
      priority: 1,
      data_ref: 'BP avg 124/80 (n=7) · 1 racing heart episode',
      date_added: isoDateDaysAgo(13, endDate),
    },
    {
      id: 'dq-3',
      question: 'What is the safest plan for Quetiapine 25 mg on an explicit 0 h sleep night?',
      context: 'Skipped both routine meds on the sleepless night and used Atarax 10 mg.',
      priority: 1,
      data_ref: `Confirmed 0 h night (${isoDateDaysAgo(12, endDate)})`,
      date_added: isoDateDaysAgo(12, endDate),
    },
    {
      id: 'dq-4',
      question: 'Low appetite appears ~6 logged days — any practical strategy before afternoon crash?',
      context: 'Happens mainly at lunchtime; dinner appetite is mostly fine.',
      priority: 2,
      data_ref: 'Low appetite: 6 logged days (stable)',
      date_added: isoDateDaysAgo(7, endDate),
    },
    {
      id: 'dq-5',
      question: 'Can we review the next follow-up date and whether 30-day BP logs are helpful for next visit?',
      context: 'Happy to keep logging sitting BP twice a week if useful.',
      priority: 2,
      data_ref: 'Vitals module active',
      date_added: isoDateDaysAgo(1, endDate),
    },
  ];

  return { medSchedule, entries, standaloneQuestions };
}
