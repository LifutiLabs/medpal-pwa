import type { ReactNode } from 'react';
import type { HealthReading, InventoryItem, PurchaseRecord } from '../types/health';
import { assessInventoryItem, formatQuantity, formatReadableDate, formatReadableDateTime } from '../utils/clinical';
import { formatCost } from '../utils/currency';

interface Row { id: string; cells: ReactNode[] }

function ResponsiveRecords({ columns, rows, name }: { columns: string[]; rows: Row[]; name: string }) {
  if (!rows.length) return <p className="text-on-surface-variant">No records yet.</p>;
  return (
    <>
      <ul aria-label={name} className="grid gap-3 md:hidden">
        {rows.map(({ id, cells }) => <li key={id} className="min-w-0 rounded-xl border border-outline-variant bg-surface p-4">
          <dl className="grid gap-2">
            {cells.map((cell, i) => <div key={columns[i]} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-baseline gap-3">
              <dt className="font-semibold">{columns[i]}</dt><dd className="min-w-0 [overflow-wrap:anywhere]">{cell}</dd>
            </div>)}
          </dl>
        </li>)}
      </ul>
      <table aria-label={name} className="hidden w-full table-fixed border-collapse text-left md:table">
        <thead><tr className="bg-surface-container">{columns.map((label) => <th key={label} scope="col" className="p-2 [overflow-wrap:anywhere]">{label}</th>)}</tr></thead>
        <tbody className="divide-y divide-outline-variant">{rows.map(({ id, cells }) => <tr key={id}>
          {cells.map((cell, i) => <td key={columns[i]} className="p-2 align-top [overflow-wrap:anywhere]">{cell}</td>)}
        </tr>)}</tbody>
      </table>
    </>
  );
}

export function PurchaseHistory({ purchases }: { purchases: PurchaseRecord[] }) {
  const rows = [...purchases].sort((a, b) => b.date.localeCompare(a.date)).map((p) => ({ id: p.id, cells: [p.itemName, formatReadableDate(p.date), `${formatQuantity(p.quantityAdded)} ${p.unit}`, formatCost(p.costZmw), p.source || '—'] }));
  return <ResponsiveRecords name="Purchase history" columns={['Item', 'Date', 'Added', 'Cost', 'Source']} rows={rows} />;
}

export function VitalsHistory({ readings, onDelete }: { readings: HealthReading[]; onDelete?: (id: string) => void }) {
  const rows = [...readings].sort((a, b) => b.timestamp.localeCompare(a.timestamp)).map((r) => ({
    id: r.id,
    cells: [formatReadableDateTime(r.timestamp), r.systolic !== undefined && r.diastolic !== undefined ? `${r.systolic}/${r.diastolic} mmHg` : '—', r.glucoseMmol !== undefined ? `${r.glucoseMmol.toFixed(1)} mmol/L` : '—', r.weightKg !== undefined ? `${r.weightKg.toFixed(1)} kg` : '—', [r.contextLabel, r.notes].filter(Boolean).join(': ') || '—', ...(onDelete ? [<button type="button" className="care-button text-error" onClick={() => onDelete(r.id)} aria-label={`Remove entry from ${formatReadableDateTime(r.timestamp)}`}>Remove</button>] : [])],
  }));
  return <ResponsiveRecords name="Vitals history" columns={['Date & time', 'Blood pressure', 'Blood sugar', 'Weight', 'Context', ...(onDelete ? ['Action'] : [])]} rows={rows} />;
}

export function InventoryStatus({ items, renderActions }: { items: InventoryItem[]; renderActions?: (item: InventoryItem) => ReactNode }) {
  const rows = items.map((item) => {
    const status = assessInventoryItem(item);
    return { id: item.id, cells: [item.name, [item.dose, item.schedule].filter(Boolean).join(' · ') || '—', `${formatQuantity(status.effectiveStock)} ${item.unit}`, item.active ? status.supplyText : 'Inactive', ...(renderActions ? [renderActions(item)] : [])] };
  });
  return <ResponsiveRecords name="Inventory status" columns={['Item', 'Schedule', 'In stock', 'Status', ...(renderActions ? ['Actions'] : [])]} rows={rows} />;
}
