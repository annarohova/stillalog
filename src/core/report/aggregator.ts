import type {
  AggregatedReport,
  DayAdherenceState,
  DoctorQuestion,
  LogEntry,
  MedAdherenceRow,
  MedScheduleItem,
  PrnSummaryItem,
  RedFlagLevel,
  ReportWindow,
  SleepBucketPoint,
  SleepDailyPoint,
  SymptomTally,
  TriggerTally,
  VitalsMonthlyBucket,
  VitalsSummary,
} from '../../types/schema';

function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function buildDateRange(periodStart: string, windowDays: number): string[] {
  const dates: string[] = [];
  for (let i = 0; i < windowDays; i++) {
    dates.push(addDays(periodStart, i));
  }
  return dates;
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function timeToMinutes(hhmm: string): number | null {
  const m = hhmm.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
}

function minutesToTime(totalMins: number): string {
  const wrapped = ((Math.round(totalMins) % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function medianOf(sortedNumbers: number[]): number | null {
  if (sortedNumbers.length === 0) return null;
  const mid = Math.floor(sortedNumbers.length / 2);
  if (sortedNumbers.length % 2 === 1) {
    return sortedNumbers[mid];
  }
  return (sortedNumbers[mid - 1] + sortedNumbers[mid]) / 2;
}

interface DayRollup {
  date: string;
  entries: LogEntry[];
  sleepHours: number | null;
  energyLevel: number | null;
  lowEnergy: boolean;
  medsTakenNames: Set<string>;
  medsSkippedNames: Set<string>;
  explicitSkipAllMeds: boolean;
  hasAnyMedsInfo: boolean;
  medTimesByName: Map<string, string[]>;
  symptoms: Set<string>;
  cravingEpisode: boolean;
  triggers: string[];
  coping: string[];
  sobrietyStatus: 'sober' | 'lapse' | null;
  substancesUsed: string[];
  redFlag: RedFlagLevel;
}

function buildDayRollups(entries: LogEntry[]): Map<string, DayRollup> {
  const map = new Map<string, DayRollup>();

  // Process chronologically so later same-day entries update scalar values cleanly
  const sorted = [...entries].sort((a, b) => a.timestamp.localeCompare(b.timestamp));

  for (const entry of sorted) {
    const date = entry.event_date;
    let day = map.get(date);
    if (!day) {
      day = {
        date,
        entries: [],
        sleepHours: null,
        energyLevel: null,
        lowEnergy: false,
        medsTakenNames: new Set(),
        medsSkippedNames: new Set(),
        explicitSkipAllMeds: false,
        hasAnyMedsInfo: false,
        medTimesByName: new Map(),
        symptoms: new Set(),
        cravingEpisode: false,
        triggers: [],
        coping: [],
        sobrietyStatus: null,
        substancesUsed: [],
        redFlag: 'none',
      };
      map.set(date, day);
    }

    day.entries.push(entry);

    // Strictly preserve null vs explicit 0!
    if (entry.sleep_hours !== null) {
      day.sleepHours = entry.sleep_hours;
    }
    if (entry.energy_level !== null) {
      day.energyLevel = entry.energy_level;
    }
    if (entry.low_energy) {
      day.lowEnergy = true;
    }

    // Medication states (nullable meds_skipped preserved safely)
    const entrySkipped = entry.meds_skipped ?? [];
    if (entry.meds_taken !== null) {
      day.hasAnyMedsInfo = true;
      if (entry.meds_taken.length === 0 && entrySkipped.length === 0) {
        day.explicitSkipAllMeds = true;
      } else {
        for (const mt of entry.meds_taken) {
          const norm = mt.name.toLowerCase();
          day.medsTakenNames.add(norm);
          const t = mt.time ?? (mt.category === 'routine' ? entry.meds_time : null);
          if (t) {
            const arr = day.medTimesByName.get(norm) ?? [];
            arr.push(t);
            day.medTimesByName.set(norm, arr);
          }
        }
      }
    }
    if (entrySkipped.length > 0) {
      day.hasAnyMedsInfo = true;
      for (const sk of entrySkipped) {
        day.medsSkippedNames.add(sk.toLowerCase());
      }
    }

    for (const s of entry.symptoms) day.symptoms.add(s);
    if (entry.craving_episode) day.cravingEpisode = true;
    day.triggers.push(...entry.cravings_triggers);
    day.coping.push(...entry.coping_used);

    // Strictly separate sobriety_status from cravings: never infer lapse from craving_episode
    if (entry.sobriety_status === 'lapse') {
      day.sobrietyStatus = 'lapse';
      day.substancesUsed.push(...entry.substances_used);
    } else if (entry.sobriety_status === 'sober' && day.sobrietyStatus !== 'lapse') {
      day.sobrietyStatus = 'sober';
    }

    if (entry.red_flag.level === '112') {
      day.redFlag = '112';
    } else if (entry.red_flag.level === '1177' && day.redFlag !== '112') {
      day.redFlag = '1177';
    }
  }

  return map;
}

function getDoseChangeInWindow(
  med: MedScheduleItem,
  periodStart: string,
  periodEnd: string,
): { label: string | null; date: string | null } {
  const sorted = [...med.dose_history].sort((a, b) => a.effective_from.localeCompare(b.effective_from));
  for (let i = sorted.length - 1; i >= 1; i--) {
    const curr = sorted[i];
    const prev = sorted[i - 1];
    if (curr.effective_from >= periodStart && curr.effective_from <= periodEnd && curr.dose !== prev.dose) {
      return {
        label: `${prev.dose.replace(/\s*mg$/i, '')} → ${curr.dose} [${curr.effective_from}]`,
        date: curr.effective_from,
      };
    }
  }
  return { label: null, date: null };
}

function buildSleepBuckets(
  dates: string[],
  dayMap: Map<string, DayRollup>,
  granularity: 'weekly' | 'monthly',
  doseChangeDates: Map<string, string>,
): SleepBucketPoint[] {
  const buckets: Array<{ label: string; dates: string[] }> = [];

  if (granularity === 'weekly') {
    for (let i = 0; i < dates.length; i += 7) {
      const slice = dates.slice(i, i + 7);
      const weekNum = Math.floor(i / 7) + 1;
      buckets.push({ label: `W${weekNum}`, dates: slice });
    }
  } else {
    const monthMap = new Map<string, string[]>();
    for (const d of dates) {
      const ym = d.slice(0, 7);
      const arr = monthMap.get(ym) ?? [];
      arr.push(d);
      monthMap.set(ym, arr);
    }
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    for (const [ym, dList] of monthMap.entries()) {
      const mIdx = parseInt(ym.slice(5, 7), 10) - 1;
      buckets.push({ label: monthNames[mIdx] ?? ym, dates: dList });
    }
  }

  return buckets.map((b) => {
    const sleepVals: number[] = [];
    const energyVals: number[] = [];
    let hasConfirmedZero = false;
    let hasDoseChange = false;
    let doseChangeLabel: string | null = null;

    for (const d of b.dates) {
      const dc = doseChangeDates.get(d);
      if (dc) {
        hasDoseChange = true;
        doseChangeLabel = dc;
      }
      const rollup = dayMap.get(d);
      if (!rollup) continue;
      if (rollup.sleepHours !== null) {
        sleepVals.push(rollup.sleepHours);
        if (rollup.sleepHours === 0) hasConfirmedZero = true;
      }
      if (rollup.energyLevel !== null) {
        energyVals.push(rollup.energyLevel);
      }
    }

    const sortedSleep = [...sleepVals].sort((a, c) => a - c);
    const mean = sleepVals.length > 0 ? round1(sleepVals.reduce((s, v) => s + v, 0) / sleepVals.length) : null;
    const median = sortedSleep.length > 0 ? round1(medianOf(sortedSleep)!) : null;
    const energyMean =
      energyVals.length > 0 ? round1(energyVals.reduce((s, v) => s + v, 0) / energyVals.length) : null;

    return {
      label: b.label,
      startDate: b.dates[0],
      endDate: b.dates[b.dates.length - 1],
      loggedCount: sleepVals.length,
      mean,
      min: sortedSleep.length > 0 ? sortedSleep[0] : null,
      max: sortedSleep.length > 0 ? sortedSleep[sortedSleep.length - 1] : null,
      median,
      energyMean,
      hasConfirmedZero,
      lowCoverage: sleepVals.length < 2,
      hasDoseChange,
      doseChangeLabel,
    };
  });
}

function buildVitalsSummary(
  windowEntries: LogEntry[],
  dates: string[],
  doseChangeDates: Map<string, string>,
): VitalsSummary {
  const sysVals: number[] = [];
  const diaVals: number[] = [];
  const pulseVals: number[] = [];

  for (const e of windowEntries) {
    if (e.vitals.bp_systolic !== null && e.vitals.bp_diastolic !== null) {
      sysVals.push(e.vitals.bp_systolic);
      diaVals.push(e.vitals.bp_diastolic);
    }
    if (e.vitals.pulse_bpm !== null) {
      pulseVals.push(e.vitals.pulse_bpm);
    }
  }

  const avgInt = (arr: number[]) =>
    arr.length > 0 ? Math.round(arr.reduce((s, v) => s + v, 0) / arr.length) : null;

  // Monthly min-mean-max buckets (used for 90-365 day reports alongside dose changes)
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthKeys = Array.from(new Set(dates.map((d) => d.slice(0, 7))));
  const monthlyBuckets: VitalsMonthlyBucket[] = monthKeys.map((ym) => {
    const mEntries = windowEntries.filter((e) => e.event_date.startsWith(ym));
    const mSys: number[] = [];
    const mDia: number[] = [];
    const mPulse: number[] = [];
    for (const e of mEntries) {
      if (e.vitals.bp_systolic !== null && e.vitals.bp_diastolic !== null) {
        mSys.push(e.vitals.bp_systolic);
        mDia.push(e.vitals.bp_diastolic);
      }
      if (e.vitals.pulse_bpm !== null) {
        mPulse.push(e.vitals.pulse_bpm);
      }
    }
    const hasDoseChange = Array.from(doseChangeDates.keys()).some((d) => d.startsWith(ym));
    const mIdx = parseInt(ym.slice(5, 7), 10) - 1;
    return {
      label: monthNames[mIdx] ?? ym,
      sampleCount: Math.max(mSys.length, mPulse.length),
      bpSystolicMean: avgInt(mSys),
      bpSystolicMin: mSys.length > 0 ? Math.min(...mSys) : null,
      bpSystolicMax: mSys.length > 0 ? Math.max(...mSys) : null,
      bpDiastolicMean: avgInt(mDia),
      bpDiastolicMin: mDia.length > 0 ? Math.min(...mDia) : null,
      bpDiastolicMax: mDia.length > 0 ? Math.max(...mDia) : null,
      pulseMean: avgInt(mPulse),
      pulseMin: mPulse.length > 0 ? Math.min(...mPulse) : null,
      pulseMax: mPulse.length > 0 ? Math.max(...mPulse) : null,
      hasDoseChange,
    };
  });

  return {
    bpCount: sysVals.length,
    bpSystolicMean: avgInt(sysVals),
    bpSystolicMin: sysVals.length > 0 ? Math.min(...sysVals) : null,
    bpSystolicMax: sysVals.length > 0 ? Math.max(...sysVals) : null,
    bpDiastolicMean: avgInt(diaVals),
    bpDiastolicMin: diaVals.length > 0 ? Math.min(...diaVals) : null,
    bpDiastolicMax: diaVals.length > 0 ? Math.max(...diaVals) : null,
    pulseCount: pulseVals.length,
    pulseMean: avgInt(pulseVals),
    pulseMin: pulseVals.length > 0 ? Math.min(...pulseVals) : null,
    pulseMax: pulseVals.length > 0 ? Math.max(...pulseVals) : null,
    monthlyBuckets,
  };
}

/**
 * 100% Deterministic Null-Safe Clinical Report Aggregator.
 * Never collapses null into 0; enforces Taken + Skipped + Unlogged === windowDays.
 */
export function aggregateReport(params: {
  entries: LogEntry[];
  medSchedule: MedScheduleItem[];
  standaloneQuestions: DoctorQuestion[];
  windowDays: ReportWindow;
  anchorEndDate?: string; // YYYY-MM-DD
}): AggregatedReport {
  const generatedDate = new Date().toISOString().slice(0, 10);
  const periodEnd = params.anchorEndDate ?? generatedDate;
  const periodStart = addDays(periodEnd, -(params.windowDays - 1));
  const dates = buildDateRange(periodStart, params.windowDays);

  const priorEnd = addDays(periodStart, -1);
  const priorStart = addDays(priorEnd, -(params.windowDays - 1));

  const windowEntries = params.entries.filter(
    (e) => e.event_date >= periodStart && e.event_date <= periodEnd,
  );
  const priorEntries = params.entries.filter(
    (e) => e.event_date >= priorStart && e.event_date <= priorEnd,
  );

  const dayMap = buildDayRollups(windowEntries);
  const priorDayMap = buildDayRollups(priorEntries);

  // Coverage KPIs
  let loggedDaysCount = 0;
  let sleepLoggedDaysCount = 0;
  let medsLoggedDaysCount = 0;
  let lowEnergyCount = 0;
  let redFlagCount = 0;
  let highestRedFlag: RedFlagLevel = 'none';

  const sleepValues: number[] = [];
  const energyValues: number[] = [];
  let sleepHasConfirmedZero = false;

  for (const d of dates) {
    const r = dayMap.get(d);
    if (!r) continue;
    loggedDaysCount += 1;
    if (r.sleepHours !== null) {
      sleepLoggedDaysCount += 1;
      sleepValues.push(r.sleepHours);
      if (r.sleepHours === 0) sleepHasConfirmedZero = true;
    }
    if (r.hasAnyMedsInfo) {
      medsLoggedDaysCount += 1;
    }
    if (r.lowEnergy) {
      lowEnergyCount += 1;
    }
    if (r.energyLevel !== null) {
      energyValues.push(r.energyLevel);
    }
    if (r.redFlag !== 'none') {
      redFlagCount += 1;
      if (r.redFlag === '112') highestRedFlag = '112';
      else if (highestRedFlag === 'none') highestRedFlag = '1177';
    }
  }

  // Strictly null-excluding averages (0h confirmed IS included!)
  const sleepAvg =
    sleepValues.length > 0
      ? round1(sleepValues.reduce((sum, v) => sum + v, 0) / sleepValues.length)
      : null;
  const sleepMin = sleepValues.length > 0 ? Math.min(...sleepValues) : null;
  const sleepMax = sleepValues.length > 0 ? Math.max(...sleepValues) : null;

  const priorSleepVals: number[] = [];
  for (const r of priorDayMap.values()) {
    if (r.sleepHours !== null) priorSleepVals.push(r.sleepHours);
  }
  const priorSleepAvg =
    priorSleepVals.length > 0
      ? priorSleepVals.reduce((sum, v) => sum + v, 0) / priorSleepVals.length
      : null;
  const sleepDeltaVsPrior =
    sleepAvg !== null && priorSleepAvg !== null ? round1(sleepAvg - priorSleepAvg) : null;

  const energyAvg =
    energyValues.length > 0
      ? round1(energyValues.reduce((sum, v) => sum + v, 0) / energyValues.length)
      : null;

  // Dose-change dates map for vertical dashed markers on charts
  const doseChangeDates = new Map<string, string>();
  const activeRoutineMeds = params.medSchedule.filter((m) => m.category === 'routine' && m.active);

  const routineMeds: MedAdherenceRow[] = activeRoutineMeds.map((med) => {
    const medKey = med.brand_name.toLowerCase();
    const dc = getDoseChangeInWindow(med, periodStart, periodEnd);
    if (dc.date && dc.label) {
      doseChangeDates.set(dc.date, `${med.brand_name} ${dc.label}`);
    }

    let takenDays = 0;
    let skippedDays = 0;
    let unloggedDays = 0;
    const timeMinutes: number[] = [];
    const dailyStates: MedAdherenceRow['dailyStates'] = [];

    for (const d of dates) {
      const r = dayMap.get(d);
      let state: DayAdherenceState = 'unlogged';
      if (r) {
        if (r.medsTakenNames.has(medKey)) {
          state = 'taken';
          const times = r.medTimesByName.get(medKey) ?? [];
          for (const t of times) {
            const mins = timeToMinutes(t);
            if (mins !== null) timeMinutes.push(mins);
          }
        } else if (r.medsSkippedNames.has(medKey) || r.explicitSkipAllMeds) {
          state = 'skipped';
        }
      }

      if (state === 'taken') takenDays += 1;
      else if (state === 'skipped') skippedDays += 1;
      else unloggedDays += 1;

      dailyStates.push({
        date: d,
        state,
        isDoseChange: dc.date === d,
      });
    }

    const sortedMins = [...timeMinutes].sort((a, b) => a - b);
    const medianMin = medianOf(sortedMins);

    // Weekly or monthly adherence buckets for 90d / 180d / 365d scaling
    const weeklyPctBuckets: NonNullable<MedAdherenceRow['weeklyPctBuckets']> = [];
    if (params.windowDays >= 90) {
      const step = params.windowDays === 90 ? 7 : 30;
      for (let i = 0; i < dailyStates.length; i += step) {
        const chunk = dailyStates.slice(i, i + step);
        const t = chunk.filter((c) => c.state === 'taken').length;
        const s = chunk.filter((c) => c.state === 'skipped').length;
        const logged = t + s;
        weeklyPctBuckets.push({
          label: params.windowDays === 90 ? `W${Math.floor(i / step) + 1}` : chunk[0]?.date.slice(5, 7) ?? '',
          taken: t,
          logged,
          pct: logged > 0 ? Math.round((t / logged) * 100) : null,
          hasDoseChange: chunk.some((c) => c.isDoseChange),
        });
      }
    }

    return {
      med,
      takenDays,
      skippedDays,
      unloggedDays,
      windowDays: params.windowDays,
      auditValid: takenDays + skippedDays + unloggedDays === params.windowDays,
      medianTime: medianMin !== null ? minutesToTime(medianMin) : null,
      minTime: sortedMins.length > 0 ? minutesToTime(sortedMins[0]) : null,
      maxTime: sortedMins.length > 0 ? minutesToTime(sortedMins[sortedMins.length - 1]) : null,
      doseChangeLabel: dc.label,
      doseChangeDate: dc.date,
      dailyStates,
      weeklyPctBuckets: params.windowDays >= 90 ? weeklyPctBuckets : undefined,
    };
  });

  // PRN / Vid behov summary
  const prnMap = new Map<string, { name: string; dose: string | null; count: number; reasons: Set<string> }>();
  for (const e of windowEntries) {
    if (!e.meds_taken) continue;
    for (const m of e.meds_taken) {
      if (m.category !== 'prn') continue;
      const key = `${m.name.toLowerCase()}|${m.dose ?? ''}`;
      const existing = prnMap.get(key) ?? { name: m.name, dose: m.dose, count: 0, reasons: new Set<string>() };
      existing.count += 1;
      if (m.reason) existing.reasons.add(m.reason);
      prnMap.set(key, existing);
    }
  }
  const prnMeds: PrnSummaryItem[] = Array.from(prnMap.values())
    .map((p) => ({
      name: p.name,
      dose: p.dose,
      count: p.count,
      reasons: Array.from(p.reasons),
    }))
    .sort((a, b) => b.count - a.count);

  // Daily Sleep & Energy series (with 7-day moving average for 30d)
  const sleepDailyPoints: SleepDailyPoint[] = dates.map((d, idx) => {
    const r = dayMap.get(d);
    // 7-day null-safe moving average ending on idx
    const trailingVals: number[] = [];
    for (let j = Math.max(0, idx - 6); j <= idx; j++) {
      const tr = dayMap.get(dates[j]);
      if (tr && tr.sleepHours !== null) trailingVals.push(tr.sleepHours);
    }
    const movingAvg7d =
      trailingVals.length >= 2
        ? round1(trailingVals.reduce((s, v) => s + v, 0) / trailingVals.length)
        : null;

    return {
      date: d,
      label: d.slice(5),
      sleepHours: r ? r.sleepHours : null,
      movingAvg7d,
      energyLevel: r ? r.energyLevel : null,
      isDoseChange: doseChangeDates.has(d),
      doseChangeLabel: doseChangeDates.get(d) ?? null,
    };
  });

  const granularity: AggregatedReport['granularity'] =
    params.windowDays <= 30 ? 'daily' : params.windowDays === 90 ? 'weekly' : 'monthly';

  const sleepBuckets =
    granularity === 'daily'
      ? []
      : buildSleepBuckets(dates, dayMap, granularity, doseChangeDates);

  // Cravings, Triggers, Coping & Sobriety (strictly separated; null days excluded)
  let cravingEpisodesCount = 0;
  let soberConfirmedDaysCount = 0;
  let lapseDaysCount = 0;
  const triggerCounts = new Map<string, number>();
  const copingCounts = new Map<string, number>();
  const substanceCounts = new Map<string, number>();

  for (const d of dates) {
    const r = dayMap.get(d);
    if (!r) continue;
    if (r.cravingEpisode) cravingEpisodesCount += 1;
    if (r.sobrietyStatus === 'sober') soberConfirmedDaysCount += 1;
    else if (r.sobrietyStatus === 'lapse') {
      lapseDaysCount += 1;
      for (const sub of new Set(r.substancesUsed)) {
        substanceCounts.set(sub, (substanceCounts.get(sub) ?? 0) + 1);
      }
    }
    for (const tr of r.triggers) {
      triggerCounts.set(tr, (triggerCounts.get(tr) ?? 0) + 1);
    }
    for (const cp of r.coping) {
      copingCounts.set(cp, (copingCounts.get(cp) ?? 0) + 1);
    }
  }

  const triggers: TriggerTally[] = Array.from(triggerCounts.entries())
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  const copingStrategies = Array.from(copingCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([label]) => label)
    .slice(0, 5);

  const substancesReported: TriggerTally[] = Array.from(substanceCounts.entries())
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count);

  // Symptoms & Side Effects with first-half vs second-half trend
  const midpoint = Math.floor(dates.length / 2);
  const symptomStats = new Map<string, { total: number; firstHalf: number; secondHalf: number }>();

  dates.forEach((d, idx) => {
    const r = dayMap.get(d);
    if (!r) return;
    for (const sym of r.symptoms) {
      const stat = symptomStats.get(sym) ?? { total: 0, firstHalf: 0, secondHalf: 0 };
      stat.total += 1;
      if (idx < midpoint) stat.firstHalf += 1;
      else stat.secondHalf += 1;
      symptomStats.set(sym, stat);
    }
  });

  const symptoms: SymptomTally[] = Array.from(symptomStats.entries())
    .map(([symptom, stat]) => {
      let trend: SymptomTally['trend'] = 'stable';
      if (/racing\s+heart|palpitation|chest|faint/i.test(symptom)) {
        trend = 'check';
      } else if (stat.firstHalf > stat.secondHalf) {
        trend = 'better';
      } else if (stat.secondHalf > stat.firstHalf + 1) {
        trend = 'worsening';
      }
      return { symptom, days: stat.total, trend };
    })
    .sort((a, b) => b.days - a.days)
    .slice(0, 6);

  // Short reflection note from the latest entry with a non-trivial note
  const reflectionCandidate = [...windowEntries]
    .sort((a, b) => b.event_date.localeCompare(a.event_date))
    .find((e) => e.raw_notes && !e.low_energy && e.raw_notes.length <= 140);
  const reflectionNote = reflectionCandidate ? reflectionCandidate.raw_notes : null;

  // Vitals summary (BP & pulse)
  const vitals = buildVitalsSummary(windowEntries, dates, doseChangeDates);

  // Questions for Doctor (combine standalone + entry-embedded, deduplicated, sorted by priority)
  const qMap = new Map<string, DoctorQuestion>();
  for (const q of params.standaloneQuestions) {
    if (!q.resolved) qMap.set(q.id, q);
  }
  for (const e of windowEntries) {
    for (const q of e.doctor_questions) {
      if (!q.resolved && !qMap.has(q.id)) {
        qMap.set(q.id, q);
      }
    }
  }
  const questions = Array.from(qMap.values()).sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    return b.date_added.localeCompare(a.date_added);
  });

  // Report Layout Overflow Rule:
  // If >3 questions OR estimated height > 6 lines (~21 mm), route to dedicated Page 2!
  const estimatedQuestionLines = questions.reduce((sum, q) => {
    const qLines = Math.ceil(q.question.length / 72);
    const ctxLines = q.context ? Math.ceil(q.context.length / 78) : 0;
    return sum + qLines + ctxLines;
  }, 0);
  const needsPageTwo = questions.length > 3 || estimatedQuestionLines > 6;

  return {
    windowDays: params.windowDays,
    periodStart,
    periodEnd,
    generatedDate,
    granularity,
    loggedDaysCount,
    sleepLoggedDaysCount,
    medsLoggedDaysCount,
    lowEnergyCount,
    redFlagCount,
    highestRedFlag,
    routineMeds,
    prnMeds,
    sleepAvg,
    sleepMin,
    sleepMax,
    sleepHasConfirmedZero,
    sleepDeltaVsPrior,
    energyAvg,
    energyLoggedDaysCount: energyValues.length,
    sleepDailyPoints,
    sleepBuckets,
    cravingEpisodesCount,
    triggers,
    copingStrategies,
    soberConfirmedDaysCount,
    lapseDaysCount,
    substancesReported,
    symptoms,
    reflectionNote,
    vitals,
    questions,
    needsPageTwo,
    totalPages: needsPageTwo ? 2 : 1,
  };
}
