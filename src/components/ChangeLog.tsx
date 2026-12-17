import { History } from 'lucide-react';
import type { MedicationChange } from '../types/health';
import { formatReadableDateTime } from '../utils/clinical';

/** Read-only list of medicine changes: what changed, who changed it, and when. */
export function ChangeLog({ changes, showItem = true, empty = 'No changes recorded yet.' }: { changes: MedicationChange[]; showItem?: boolean; empty?: string }) {
  if (changes.length === 0) return <p className="text-base text-on-surface-variant">{empty}</p>;
  const sorted = [...changes].sort((a, b) => b.changedAt.localeCompare(a.changedAt));
  return (
    <ol className="flex flex-col divide-y divide-outline-variant rounded-2xl border border-outline-variant bg-surface">
      {sorted.map((c) => (
        <li key={c.id} className="flex gap-3 px-4 py-3">
          <History className="mt-1 size-5 shrink-0 text-primary" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            {showItem && <p className="font-bold leading-tight">{c.itemName}</p>}
            <ul className="text-base">
              {c.details.map((d) => <li key={d}>{d}</li>)}
            </ul>
            <p className="text-sm text-on-surface-variant">
              {formatReadableDateTime(c.changedAt)} · {c.changedBy}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
