import type { HealthReading, InventoryItem, PurchaseRecord } from '../types/health';
import { getCatNowInfo } from '../utils/clinical';

/**
 * Made-up sample data for demonstrating MedPal. None of it belongs to a real
 * person: the medicine names are fictional and the readings are invented.
 *
 * - Every id starts with `demo-` so sample rows are never synced, edited or exported.
 * - Only admins (and the no-server local demo) ever see it; patients see real data only.
 * - Dates are relative to today, so the newest sample reading is always "yesterday".
 */

export const DEMO_PREFIX = 'demo-';
export const isDemoId = (id: string) => id.startsWith(DEMO_PREFIX);

const SAMPLE_INVENTORY: InventoryItem[] = [
  { id: 'demo-glucofine', name: 'Glucofine (sample)', dose: '500mg', schedule: 'With breakfast and dinner', category: 'Diabetes', purposeLabel: 'Diabetes', active: true, current: 42, max: 60, unit: 'tablets', dailyUsage: 2, scheduleConfig: { morning: 1, noon: 0, evening: 1 } },
  { id: 'demo-pressolin', name: 'Pressolin (sample)', dose: '5mg', schedule: 'Once a day in the morning', category: 'Blood Pressure', purposeLabel: 'Blood pressure', active: true, current: 6, max: 30, unit: 'tablets', dailyUsage: 1, scheduleConfig: { morning: 1, noon: 0, evening: 0 } },
  { id: 'demo-cardiotab', name: 'Cardiotab (sample)', dose: '12.5mg', schedule: 'Half a tablet morning and evening', category: 'Blood Pressure', purposeLabel: 'Blood pressure', active: true, current: 18, max: 30, unit: 'tablets', dailyUsage: 1, scheduleConfig: { morning: 0.5, noon: 0, evening: 0.5 } },
  { id: 'demo-lipidol', name: 'Lipidol (sample)', dose: '20mg', schedule: 'In the evening', category: 'Cholesterol', purposeLabel: 'Cholesterol', active: true, current: 25, max: 30, unit: 'tablets', dailyUsage: 1, scheduleConfig: { morning: 0, noon: 0, evening: 1 } },
  { id: 'demo-nervaplus', name: 'Nerva Plus (sample)', dose: '1 tablet', schedule: 'At lunch', category: 'Nerve Pain', purposeLabel: 'Nerve pain', active: true, current: 20, max: 30, unit: 'tablets', dailyUsage: 1, scheduleConfig: { morning: 0, noon: 1, evening: 0 } },
  { id: 'demo-soothe-gel', name: 'Soothe Gel (sample)', dose: 'Thin layer', schedule: 'When needed', category: 'Nerve Pain', purposeLabel: 'Nerve pain', active: true, current: 1, max: 2, unit: 'tubes', dailyUsage: 0, isAsNeeded: true, scheduleConfig: { morning: 0, noon: 0, evening: 0 } },
  { id: 'demo-strips', name: 'Test strips (sample)', dose: '1 per check', schedule: 'Morning and evening checks', category: 'Supplies & Devices', purposeLabel: 'Blood sugar checks', active: true, current: 34, max: 50, unit: 'strips', dailyUsage: 2 },
  { id: 'demo-lancets', name: 'Lancets (sample)', dose: '1 per check', schedule: 'Morning and evening checks', category: 'Supplies & Devices', purposeLabel: 'Blood sugar checks', active: true, current: 60, max: 100, unit: 'lancets', dailyUsage: 2 },
];

// [days ago, time, systolic, diastolic, glucose, context, weight?] (invented values)
const SAMPLE_READINGS: [number, string, number, number, number, 'fasting' | 'post-meal', number?][] = [
  [27, '06:30', 126, 80, 6.6, 'fasting', 74.2],
  [26, '19:00', 121, 76, 8.4, 'post-meal'],
  [23, '06:45', 131, 83, 6.9, 'fasting'],
  [22, '19:15', 118, 74, 7.2, 'post-meal'],
  [19, '06:30', 124, 79, 6.4, 'fasting', 73.8],
  [18, '19:30', 116, 72, 9.1, 'post-meal'],
  [15, '07:00', 128, 81, 7.1, 'fasting'],
  [13, '19:00', 120, 75, 7.6, 'post-meal'],
  [11, '06:15', 119, 77, 6.2, 'fasting', 73.5],
  [9, '19:45', 123, 78, 8.8, 'post-meal'],
  [6, '06:30', 117, 74, 6.0, 'fasting'],
  [4, '19:00', 125, 79, 7.4, 'post-meal', 73.1],
  [2, '06:40', 121, 76, 6.5, 'fasting'],
  [1, '19:20', 118, 73, 7.9, 'post-meal'],
];

// [days ago, item id, quantity, cost]
const SAMPLE_PURCHASES: [number, string, number, number][] = [
  [24, 'demo-strips', 50, 230],
  [24, 'demo-lancets', 100, 85],
  [20, 'demo-glucofine', 60, 180],
  [20, 'demo-pressolin', 30, 75],
  [12, 'demo-lipidol', 30, 95],
  [5, 'demo-soothe-gel', 1, 40],
];

export interface DemoData {
  inventory: InventoryItem[];
  readings: HealthReading[];
  purchases: PurchaseRecord[];
}

function daysAgo(n: number): string {
  return getCatNowInfo('', new Date(Date.now() - n * 86_400_000)).ymd;
}

export function buildDemoData(): DemoData {
  const today = getCatNowInfo().ymd;
  const byId = new Map(SAMPLE_INVENTORY.map((i) => [i.id, i]));
  return {
    inventory: SAMPLE_INVENTORY.map((item) => ({ ...item, baselineStock: item.current, baselineDate: today })),
    readings: SAMPLE_READINGS.map(([ago, time, sys, dia, glucose, ctx, weight], i) => ({
      id: `demo-reading-${i + 1}`,
      timestamp: `${daysAgo(ago)}T${time}`,
      systolic: sys,
      diastolic: dia,
      glucoseMmol: glucose,
      glucoseContext: ctx,
      contextLabel: ctx === 'fasting' ? 'Morning before breakfast' : 'Evening after dinner',
      ...(weight ? { weightKg: weight } : {}),
    })),
    purchases: SAMPLE_PURCHASES.map(([ago, itemId, qty, cost], i) => {
      const item = byId.get(itemId)!;
      return {
        id: `demo-purchase-${i + 1}`,
        date: daysAgo(ago),
        itemId,
        itemName: item.name,
        quantityAdded: qty,
        unit: item.unit,
        costZmw: cost,
        source: 'Sample pharmacy',
      };
    }),
  };
}
