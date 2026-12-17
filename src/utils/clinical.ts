import { DailyScheduleConfig, GlucoseContext, InventoryItem } from '../types/health';

export const CAT_TIMEZONE = 'Etc/GMT-2';

export interface CatNowInfo {
  ymd: string;        // YYYY-MM-DD in CAT
  hm: string;         // HH:mm in CAT
  isoLocal: string;   // YYYY-MM-DDTHH:mm in CAT
  hour: number;       // 0..23 in CAT
  greeting: string;   // Good morning / Good afternoon / Good evening
  defaultGlucoseContext: GlucoseContext;
  defaultGlucoseLabel: string;
  defaultBpSlot: 'Morning' | 'Afternoon' | 'Evening';
  displayTimeCat: string; // e.g. "14:05 CAT"
  displayDateCat: string; // e.g. "Wed, Dec 16, 2026"
}

export function getCatNowInfo(preferredName = '', date: Date = new Date()): CatNowInfo {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: CAT_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const getPart = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? '00';

  const year = getPart('year');
  const month = getPart('month');
  const day = getPart('day');
  const rawHour = getPart('hour');
  const hourNum = Number(rawHour) % 24;
  const hour = String(hourNum).padStart(2, '0');
  const minute = getPart('minute');

  const ymd = `${year}-${month}-${day}`;
  const hm = `${hour}:${minute}`;
  const isoLocal = `${ymd}T${hm}`;

  const cleanName = preferredName.trim();
  const suffix = cleanName ? `, ${cleanName}!` : '!';
  let greeting = `Good morning${suffix}`;
  if (hourNum >= 12 && hourNum < 17) {
    greeting = `Good afternoon${suffix}`;
  } else if (hourNum >= 17 || hourNum < 4) {
    greeting = `Good evening${suffix}`;
  }

  // Morning (04:00 - 11:59 CAT) defaults to Morning Before Breakfast; later defaults to Evening/Afternoon
  const defaultGlucoseContext: GlucoseContext =
    hourNum >= 4 && hourNum < 12 ? 'fasting' : 'post-meal';
  const defaultGlucoseLabel =
    defaultGlucoseContext === 'fasting'
      ? 'Morning (Before Breakfast)'
      : 'Evening (After Dinner)';

  let defaultBpSlot: 'Morning' | 'Afternoon' | 'Evening' = 'Morning';
  if (hourNum >= 12 && hourNum < 17) {
    defaultBpSlot = 'Afternoon';
  } else if (hourNum >= 17 || hourNum < 4) {
    defaultBpSlot = 'Evening';
  }

  const displayDateCat = new Intl.DateTimeFormat('en-US', {
    timeZone: CAT_TIMEZONE,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);

  return {
    ymd,
    hm,
    isoLocal,
    hour: hourNum,
    greeting,
    defaultGlucoseContext,
    defaultGlucoseLabel,
    defaultBpSlot,
    displayTimeCat: `${hm} CAT`,
    displayDateCat,
  };
}

export function getTodayDateKey(): string {
  return getCatNowInfo().ymd;
}

export function getCurrentLocalDateTimeInput(): string {
  return getCatNowInfo().isoLocal;
}

/**
 * True when a medicine's schedule text was written by the app from the doses
 * (e.g. "Morning: 1 · Evening: 1 • 2/day"), not typed as instructions by a person.
 * Such text goes stale when doses change, so it is never shown or kept as instructions.
 */
export function isAutoScheduleText(text?: string): boolean {
  const t = (text ?? '').trim();
  if (!t) return true;
  if (t.includes('/day')) return true;
  if (['Apply as needed', 'As needed', 'Daily schedule'].includes(t)) return true;
  return /^(Morning|Noon|Evening): [\d½¼¾.]+( · (Morning|Noon|Evening): [\d½¼¾.]+)*$/.test(t);
}

export function formatScheduleSummary(cfg?: DailyScheduleConfig, isAsNeeded?: boolean): string {
  if (isAsNeeded) return 'Apply as needed';
  if (!cfg) return 'Daily schedule';
  const parts: string[] = [];
  if (cfg.morning > 0) parts.push(`Morning: ${formatQuantity(cfg.morning)}`);
  if (cfg.noon > 0) parts.push(`Noon: ${formatQuantity(cfg.noon)}`);
  if (cfg.evening > 0) parts.push(`Evening: ${formatQuantity(cfg.evening)}`);
  if (parts.length === 0) return 'As needed';
  return parts.join(' · ');
}

/** Picks one of several warm phrasings so the chat doesn't feel robotic. */
function pickCaring(options: string[]): string {
  return options[Math.floor(Math.random() * options.length)];
}

export interface BPEvaluation {
  ahaCategory: 'Normal' | 'Elevated' | 'Stage 1' | 'Stage 2';
  meetsPersonalTarget: boolean;
  targetLabel: string;
  tone: 'success' | 'warning' | 'error';
  guidance: string;
  friendlyReply: string;
}

export function evaluateBloodPressure(
  systolic: number,
  diastolic: number,
  targetSys = 130,
  targetDia = 80
): BPEvaluation {
  let ahaCategory: BPEvaluation['ahaCategory'] = 'Normal';
  if (systolic >= 140 || diastolic >= 90) {
    ahaCategory = 'Stage 2';
  } else if ((systolic >= 130 && systolic <= 139) || (diastolic >= 80 && diastolic <= 89)) {
    ahaCategory = 'Stage 1';
  } else if (systolic >= 120 && systolic <= 129 && diastolic < 80) {
    ahaCategory = 'Elevated';
  }

  const meetsPersonalTarget = systolic < targetSys && diastolic < targetDia;

  let tone: BPEvaluation['tone'] = 'success';
  if (ahaCategory === 'Stage 2') {
    tone = 'error';
  } else if (ahaCategory === 'Stage 1' || !meetsPersonalTarget || ahaCategory === 'Elevated') {
    tone = 'warning';
  }

  const targetLabel = meetsPersonalTarget
    ? `On Target (<${targetSys}/${targetDia})`
    : `Above Target (≥${targetSys}/${targetDia})`;

  let guidance = 'Within personal <130/80 mmHg target.';
  // Chat replies are caring, not a scorecard: no numbers, no target comparisons.
  // Targets and categories stay in Health trends and the doctor report.
  let friendlyReply = pickCaring([
    'Thank you, that’s saved. Well done for keeping on top of it today.',
    'All saved. Thank you for checking in, it really helps.',
    'Got it, thank you. Looking after yourself like this makes a real difference.',
  ]);

  if (systolic >= 180 || diastolic >= 120) {
    guidance = 'Very high reading. Rest and recheck; seek care if it stays this high or with symptoms.';
    friendlyReply =
      'Thank you, that’s saved. This one is quite high, so please sit and rest quietly for 5 minutes, then check again. If it’s still this high, or you feel unwell (chest pain, a bad headache, trouble seeing or speaking), please call your doctor or get help straight away.';
  } else if (ahaCategory === 'Stage 2') {
    guidance = "Higher than usual right now. Rest quietly for 10 minutes and recheck, or mention it to your clinic if it stays elevated.";
    friendlyReply =
      'Thank you, that’s saved. It’s a little higher than usual today. Sitting quietly for 10 minutes and checking once more can help. If it stays up, it’s worth mentioning to your clinic.';
  } else if (!meetsPersonalTarget || ahaCategory === 'Stage 1') {
    guidance = 'A little above personal <130/80 mmHg target. Continue scheduled medicines.';
    friendlyReply = pickCaring([
      'Thank you, that’s saved. Keep taking your medicines as usual, you’re doing well.',
      'All saved, thank you. Gentle rest and your usual routine will help.',
    ]);
  } else if (ahaCategory === 'Elevated') {
    guidance = 'Meets personal <130/80 target; slightly elevated range.';
  }

  return {
    ahaCategory,
    meetsPersonalTarget,
    targetLabel,
    tone,
    guidance,
    friendlyReply,
  };
}

export interface GlucoseEvaluation {
  statusLabel: string;
  targetRangeLabel: string;
  inTarget: boolean;
  tone: 'success' | 'warning' | 'error';
  guidance: string;
  friendlyReply: string;
}

export function evaluateBloodGlucose(
  mmol: number,
  context: GlucoseContext,
  fastingMax = 7.0,
  postMealMax = 8.0
): GlucoseEvaluation {
  const min = 4.0;
  const max = context === 'fasting' ? fastingMax : postMealMax;
  const periodWord = context === 'fasting' ? 'morning' : 'after-dinner';
  const targetRangeLabel =
    context === 'fasting' ? 'Fasting target: 4.0–7.0 mmol/L' : 'Post-meal target: 4.0–8.0 mmol/L';

  if (mmol < min) {
    return {
      statusLabel: 'Below 4.0 mmol/L',
      targetRangeLabel,
      inTarget: false,
      tone: 'warning',
      guidance: 'Slightly below 4.0 mmol/L — a small snack or sweet drink can help.',
      friendlyReply: mmol < 3.0
        ? 'Thank you, that’s saved. This one is low, so please have something sweet now, like juice, a sweet drink or sweets, and check again in 15 minutes. If you feel shaky, confused or faint, ask someone nearby to help or call your doctor.'
        : 'Thank you, that’s saved. It’s a little low, so a small snack or a warm sweet drink would be good now. Check again in about 15 minutes.',
    };
  }
  if (mmol <= max) {
    return {
      statusLabel: 'In Target',
      targetRangeLabel,
      inTarget: true,
      tone: 'success',
      guidance: `Comfortable ${periodWord} glucose within ${min.toFixed(1)}–${max.toFixed(1)} mmol/L.`,
      friendlyReply: pickCaring([
        'Thank you, that’s saved. Lovely to see you checking in.',
        'All saved. Thank you for taking care of yourself today.',
        'Got it, thank you. Keep up the good work.',
      ]),
    };
  }
  if (mmol <= max + 2.0) {
    return {
      statusLabel: `Slightly Above ${max.toFixed(1)}`,
      targetRangeLabel,
      inTarget: false,
      tone: 'warning',
      guidance: `A little above the ${max.toFixed(1)} mmol/L ${periodWord} range.`,
      friendlyReply: pickCaring([
        'Thank you, that’s saved. A glass of water and your usual meals will help keep things steady.',
        'All saved, thank you. Keep going with your usual routine, you’re doing well.',
      ]),
    };
  }
  return {
    statusLabel: `Above ${max.toFixed(1)}`,
    targetRangeLabel,
    inTarget: false,
    tone: 'warning',
    guidance: `Higher than the ${max.toFixed(1)} mmol/L ${periodWord} range.`,
    friendlyReply: mmol >= 15
      ? 'Thank you, that’s saved. This one is quite high, so please drink some water and check again in a couple of hours. If it stays this high, or you feel very thirsty, sick or drowsy, please call your doctor.'
      : 'Thank you, that’s saved. It’s a bit higher today, so some water and your usual medicines will help. We’ll see how the next one looks.',
  };
}

export function daysBetweenDates(startYmd: string, endYmd: string): number {
  // Calendar dates compared in UTC, so daylight-saving changes on the phone can't drop a day.
  const s = Date.parse(`${startYmd}T00:00:00Z`);
  const e = Date.parse(`${endYmd}T00:00:00Z`);
  if (Number.isNaN(s) || Number.isNaN(e)) return 0;
  return Math.max(0, Math.round((e - s) / 86_400_000));
}

export function getEffectiveRemainingStock(item: InventoryItem): number {
  const base = item.baselineStock ?? item.current;
  if (!item.active || item.isAsNeeded || item.dailyUsage <= 0) {
    return Math.max(0, Math.round(base * 10) / 10);
  }
  if (isGlucoseSupply(item)) {
    return Math.max(0, Math.round(item.current * 10) / 10);
  }
  if (!item.baselineDate) {
    return Math.max(0, Math.round(item.current * 10) / 10);
  }
  const elapsed = daysBetweenDates(item.baselineDate, getTodayDateKey());
  const remaining = base - elapsed * item.dailyUsage;
  return Math.max(0, Math.round(remaining * 10) / 10);
}

export interface StockAssessment {
  effectiveStock: number;
  daysRemaining: number | null;
  isLowStock: boolean;
  statusLabel: string;
  supplyText: string;
  pct: number;
}

export function assessInventoryItem(item: InventoryItem): StockAssessment {
  const effectiveStock = getEffectiveRemainingStock(item);
  const pct = item.max > 0 ? Math.min(100, Math.round((effectiveStock / item.max) * 100)) : 0;

  if (!item.active) {
    return {
      effectiveStock,
      daysRemaining: null,
      isLowStock: false,
      statusLabel: 'Paused',
      supplyText: 'Not currently taking',
      pct,
    };
  }

  if (item.isAsNeeded || item.dailyUsage <= 0) {
    const isLowStock = effectiveStock <= 0;
    return {
      effectiveStock,
      daysRemaining: null,
      isLowStock,
      statusLabel: isLowStock ? 'Out of Stock' : 'In Stock',
      supplyText: 'As needed',
      pct,
    };
  }

  const daysRemaining = Math.floor((effectiveStock / item.dailyUsage) * 10) / 10;
  const isLowStock = daysRemaining < 7;

  return {
    effectiveStock,
    daysRemaining,
    isLowStock,
    statusLabel: isLowStock ? 'Low Stock (<7d)' : 'In Stock',
    supplyText: `~${Math.floor(daysRemaining)} days left`,
    pct,
  };
}

export function formatReadableDate(dateStr: string): string {
  if (!dateStr) return '';
  const clean = dateStr.includes('T') ? dateStr : `${dateStr}T12:00`;
  const dt = new Date(clean);
  if (Number.isNaN(dt.getTime())) return dateStr;
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  });
}

export function formatReadableDateTime(dateTimeStr: string): string {
  if (!dateTimeStr) return '';
  const [datePartRaw, timePartRaw] = dateTimeStr.split('T');
  const dateLabel = formatReadableDate(datePartRaw);
  if (!timePartRaw) return dateLabel;
  return `${dateLabel} · ${timePartRaw.slice(0, 5)} CAT`;
}

export function formatShortChartDate(dateTimeStr: string): string {
  const clean = dateTimeStr.includes('T') ? dateTimeStr : `${dateTimeStr}T12:00`;
  const dt = new Date(clean);
  if (Number.isNaN(dt.getTime())) return dateTimeStr;
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function formatQuantity(val: number): string {
  return Number.isInteger(val) ? String(val) : val.toFixed(1);
}

/** Test strips and lancets: one of each is used per blood sugar check (matched by id or unit). */
export function isGlucoseSupply(item: Pick<InventoryItem, 'id' | 'unit' | 'active'>): boolean {
  if (item.active === false) return false;
  return item.id === 'strips' || item.id === 'lancets' || /^(strips?|lancets?)$/i.test(item.unit.trim());
}
