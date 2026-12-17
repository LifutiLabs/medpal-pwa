import type { CareCompanionState } from '../types/health';
import { describeDoses } from '../components/MedThumb';
import { assessInventoryItem, evaluateBloodGlucose, evaluateBloodPressure, formatQuantity, getCatNowInfo } from './clinical';

export function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function cell(value: string | number | undefined | null): string {
  if (value === undefined || value === null) return '';
  // Guard against spreadsheet formula injection.
  const str = typeof value === 'string' && /^(?:\s*[=+\-@]|[\t\r\n])/.test(value) ? `'${value}` : String(value);
  return /[",\r\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

const COLUMNS = ['Date', 'Time', 'Type', 'Medicine', 'Value', 'Unit', 'Status', 'Details', 'Quantity', 'Cost', 'By'] as const;
type Row = Partial<Record<(typeof COLUMNS)[number], string | number>>;

/**
 * One spreadsheet with everything, one row per entry, so it can be sorted and
 * filtered in Excel or Google Sheets: current medicines, readings (one row per
 * measurement), purchases and the medicine change log.
 */
export function exportAllAsCSV(state: CareCompanionState) {
  const today = getCatNowInfo().ymd;
  const { bpTarget: bt, glucoseTargets: gt } = state;
  const medicines: Row[] = state.inventory.map((item) => ({
    Date: today,
    Type: 'Medicine (current)',
    Medicine: item.name,
    Value: item.dose !== '—' ? item.dose : '',
    Status: item.active ? 'Taking' : 'Not taking',
    Details: [describeDoses(item), item.purposeLabel].filter(Boolean).join(' · '),
    Quantity: `${formatQuantity(assessInventoryItem(item).effectiveStock)} ${item.unit} left`,
  }));

  const dated: Row[] = [];
  for (const r of state.readings) {
    const base = { Date: r.timestamp.slice(0, 10), Time: r.timestamp.slice(11, 16) };
    const note = [r.contextLabel, r.notes].filter(Boolean).join(': ');
    if (r.systolic !== undefined && r.diastolic !== undefined) {
      const e = evaluateBloodPressure(r.systolic, r.diastolic, bt.systolic, bt.diastolic);
      dated.push({ ...base, Type: 'Blood pressure', Value: `${r.systolic}/${r.diastolic}`, Unit: 'mmHg', Status: e.meetsPersonalTarget ? 'In target' : e.tone === 'error' ? 'High' : 'A little high', Details: note });
    }
    if (r.glucoseMmol !== undefined) {
      const ctx = r.glucoseContext ?? 'fasting';
      const e = evaluateBloodGlucose(r.glucoseMmol, ctx, gt.fastingMax, gt.postMealMax);
      dated.push({ ...base, Type: 'Blood sugar', Value: r.glucoseMmol.toFixed(1), Unit: 'mmol/L', Status: e.inTarget ? 'In target' : r.glucoseMmol < 4 ? 'Low' : 'High', Details: [ctx === 'fasting' ? 'Before breakfast' : 'After a meal', r.notes].filter(Boolean).join(' · ') });
    }
    if (r.weightKg !== undefined) dated.push({ ...base, Type: 'Weight', Value: r.weightKg.toFixed(1), Unit: 'kg', Details: note });
  }
  for (const p of state.purchases) {
    dated.push({ Date: p.date, Type: 'Purchase', Medicine: p.itemName, Quantity: `+${formatQuantity(p.quantityAdded)} ${p.unit}`, Cost: p.costZmw > 0 ? p.costZmw.toFixed(2) : '', Details: p.source || '' });
  }
  for (const c of state.medChanges ?? []) {
    dated.push({ Date: c.changedAt.slice(0, 10), Time: c.changedAt.slice(11, 16), Type: 'Medicine change', Medicine: c.itemName, Details: c.details.join('; '), By: c.changedBy });
  }
  dated.sort((a, b) => `${b.Date}${b.Time ?? ''}`.localeCompare(`${a.Date}${a.Time ?? ''}`));

  const lines = [COLUMNS.join(','), ...[...medicines, ...dated].map((row) => COLUMNS.map((c) => cell(row[c])).join(','))];
  // BOM so Excel reads ½ and other characters correctly.
  downloadTextFile(`medpal-all-data-${today}.csv`, '\uFEFF' + lines.join('\r\n'), 'text/csv;charset=utf-8');
}
