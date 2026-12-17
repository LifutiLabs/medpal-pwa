import type { CareCompanionState, HealthReading } from '../types/health';
import { evaluateBloodGlucose, evaluateBloodPressure, getCatNowInfo } from './clinical';

/** Readings from the last `days` days (CAT dates, today included), newest first. */
export function readingsInLastDays(readings: HealthReading[], days: number): HealthReading[] {
  const from = getCatNowInfo('', new Date(Date.now() - (days - 1) * 86_400_000)).ymd;
  return [...readings].filter((r) => r.timestamp.slice(0, 10) >= from).sort((a, b) => b.timestamp.localeCompare(a.timestamp));
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

export interface PeriodSummary {
  days: number;
  bp: { count: number; avgSys: number; avgDia: number; inTarget: number; highest?: HealthReading } | null;
  sugar: { count: number; fastingAvg: number | null; postMealAvg: number | null; inTarget: number; lowest?: HealthReading; highest?: HealthReading } | null;
  weight: { count: number; latest: number; change: number | null } | null;
}

export function summarisePeriod(state: CareCompanionState, days: number): PeriodSummary {
  const rs = readingsInLastDays(state.readings, days);
  const bps = rs.filter((r) => r.systolic !== undefined && r.diastolic !== undefined);
  const sugars = rs.filter((r) => r.glucoseMmol !== undefined);
  const weights = rs.filter((r) => r.weightKg !== undefined);
  const { bpTarget: bt, glucoseTargets: gt } = state;

  const fasting = sugars.filter((r) => (r.glucoseContext ?? 'fasting') === 'fasting').map((r) => r.glucoseMmol!);
  const postMeal = sugars.filter((r) => r.glucoseContext === 'post-meal').map((r) => r.glucoseMmol!);

  return {
    days,
    bp: bps.length
      ? {
          count: bps.length,
          avgSys: Math.round(avg(bps.map((r) => r.systolic!))),
          avgDia: Math.round(avg(bps.map((r) => r.diastolic!))),
          inTarget: bps.filter((r) => evaluateBloodPressure(r.systolic!, r.diastolic!, bt.systolic, bt.diastolic).meetsPersonalTarget).length,
          highest: [...bps].sort((a, b) => b.systolic! - a.systolic!)[0],
        }
      : null,
    sugar: sugars.length
      ? {
          count: sugars.length,
          fastingAvg: fasting.length ? avg(fasting) : null,
          postMealAvg: postMeal.length ? avg(postMeal) : null,
          inTarget: sugars.filter((r) => evaluateBloodGlucose(r.glucoseMmol!, r.glucoseContext ?? 'fasting', gt.fastingMax, gt.postMealMax).inTarget).length,
          lowest: [...sugars].sort((a, b) => a.glucoseMmol! - b.glucoseMmol!)[0],
          highest: [...sugars].sort((a, b) => b.glucoseMmol! - a.glucoseMmol!)[0],
        }
      : null,
    weight: weights.length
      ? {
          count: weights.length,
          latest: weights[0].weightKg!,
          change: weights.length > 1 ? weights[0].weightKg! - weights[weights.length - 1].weightKg! : null,
        }
      : null,
  };
}
