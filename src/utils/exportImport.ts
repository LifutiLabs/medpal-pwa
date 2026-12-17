import { CareCompanionState, HealthReading } from '../types/health';

export function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportStateAsJSON(state: CareCompanionState) {
  const dateStamp = new Date().toISOString().slice(0, 10);
  downloadTextFile(
    `medpal-logger-backup-${dateStamp}.json`,
    JSON.stringify(state, null, 2),
    'application/json'
  );
}

function escapeCsvCell(value: string | number | undefined): string {
  if (value === undefined || value === null) return '';
  const str = typeof value === 'string' && /^(?:\s*[=+\-@]|[\t\r\n])/.test(value) ? `'${value}` : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportReadingsAsCSV(state: CareCompanionState) {
  const headers = [
    'Timestamp',
    'Systolic_mmHg',
    'Diastolic_mmHg',
    'Glucose_mmol_L',
    'Glucose_Context',
    'Weight_kg',
    'Context_Label',
    'Notes',
  ];

  const rows = [...state.readings]
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    .map((r) =>
      [
        escapeCsvCell(r.timestamp),
        escapeCsvCell(r.systolic),
        escapeCsvCell(r.diastolic),
        escapeCsvCell(r.glucoseMmol),
        escapeCsvCell(r.glucoseContext),
        escapeCsvCell(r.weightKg),
        escapeCsvCell(r.contextLabel),
        escapeCsvCell(r.notes),
      ].join(',')
    );

  const dateStamp = new Date().toISOString().slice(0, 10);
  downloadTextFile(
    `medpal-logger-vitals-${dateStamp}.csv`,
    [headers.join(','), ...rows].join('\n'),
    'text/csv;charset=utf-8'
  );
}

export function exportFullReportCSV(state: CareCompanionState) {
  const lines: string[] = [];
  lines.push('SECTION,FIELD_1,FIELD_2,FIELD_3,FIELD_4,FIELD_5,FIELD_6');

  for (const item of state.inventory) {
    lines.push(
      [
        'INVENTORY',
        escapeCsvCell(item.name),
        escapeCsvCell(item.dose),
        escapeCsvCell(item.category),
        escapeCsvCell(item.current),
        escapeCsvCell(item.unit),
        escapeCsvCell(item.schedule),
      ].join(',')
    );
  }

  for (const r of state.readings) {
    lines.push(
      [
        'READING',
        escapeCsvCell(r.timestamp),
        escapeCsvCell(r.systolic !== undefined && r.diastolic !== undefined ? `${r.systolic}/${r.diastolic}` : ''),
        escapeCsvCell(r.glucoseMmol),
        escapeCsvCell(r.glucoseContext),
        escapeCsvCell(r.weightKg),
        escapeCsvCell(r.contextLabel),
      ].join(',')
    );
  }

  for (const p of state.purchases) {
    lines.push(
      [
        'PURCHASE',
        escapeCsvCell(p.date),
        escapeCsvCell(p.itemName),
        escapeCsvCell(p.quantityAdded),
        escapeCsvCell(p.unit),
        escapeCsvCell(p.costZmw.toFixed(2)),
        escapeCsvCell(p.source),
      ].join(',')
    );
  }

  const dateStamp = new Date().toISOString().slice(0, 10);
  downloadTextFile(
    `medpal-logger-clinical-export-${dateStamp}.csv`,
    lines.join('\n'),
    'text/csv;charset=utf-8'
  );
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseImportedFile(
  filename: string,
  content: string
):
  | { type: 'full-state'; state: CareCompanionState }
  | { type: 'readings-csv'; readings: HealthReading[] } {
  const trimmed = content.trim();
  if (filename.toLowerCase().endsWith('.json') || trimmed.startsWith('{')) {
    const parsed = JSON.parse(trimmed) as Partial<CareCompanionState>;
    if (!Array.isArray(parsed.inventory) || !Array.isArray(parsed.readings) || !Array.isArray(parsed.purchases)) {
      throw new Error('The MedPal Logger backup is missing inventory, readings, or purchases.');
    }
    return {
      type: 'full-state',
      state: parsed as CareCompanionState,
    };
  }

  // Parse CSV vitals export
  const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    throw new Error('CSV file must include a header row and at least one reading row.');
  }

  const header = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const readings: HealthReading[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const getCol = (name: string) => {
      const idx = header.indexOf(name.toLowerCase());
      return idx >= 0 ? cols[idx] : '';
    };

    const timestamp = getCol('timestamp');
    if (!timestamp) continue;

    const sysRaw = getCol('systolic_mmhg');
    const diaRaw = getCol('diastolic_mmhg');
    const glucRaw = getCol('glucose_mmol_l');
    const ctxRaw = getCol('glucose_context');
    const wtRaw = getCol('weight_kg');
    const labelRaw = getCol('context_label');
    const notesRaw = getCol('notes');

    readings.push({
      id: `imp-${Date.now()}-${i}`,
      timestamp,
      systolic: sysRaw ? Number(sysRaw) : undefined,
      diastolic: diaRaw ? Number(diaRaw) : undefined,
      glucoseMmol: glucRaw ? Number(glucRaw) : undefined,
      glucoseContext: ctxRaw === 'post-meal' ? 'post-meal' : ctxRaw === 'fasting' ? 'fasting' : undefined,
      weightKg: wtRaw ? Number(wtRaw) : undefined,
      contextLabel: labelRaw || 'Imported reading',
      notes: notesRaw || undefined,
    });
  }

  if (readings.length === 0) {
    throw new Error('No valid readings found in CSV file.');
  }

  return { type: 'readings-csv', readings };
}
