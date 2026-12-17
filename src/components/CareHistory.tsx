import { useMemo, useState, type ReactNode } from 'react';
import { Trash2 } from 'lucide-react';
import type { HealthReading, InventoryItem, PurchaseRecord } from '../types/health';
import { evaluateBloodGlucose, evaluateBloodPressure, formatQuantity, formatReadableDate, getCatNowInfo } from '../utils/clinical';
import { formatCost } from '../utils/currency';
import { MedThumb } from './MedThumb';
import { isDemoId } from '../data/demoData';

/*
 * Record tables built for phones first:
 * - scroll sideways like the charts, with the first column and header pinned
 * - grouped by day, compact rows, values only where they exist (no walls of "—")
 * - filters and "Show more" so long histories stay easy to follow
 */

const PAGE = 20;
type Tone = 'success' | 'warning' | 'error';

const pillTone: Record<Tone, string> = {
  success: 'bg-success-container text-on-success-container',
  warning: 'bg-warning-container text-on-warning-container',
  error: 'bg-error-container text-on-error-container',
};

function Pill({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${pillTone[tone]}`}>{children}</span>;
}

function dayLabel(ymd: string): string {
  const today = getCatNowInfo().ymd;
  const yesterday = getCatNowInfo('', new Date(Date.now() - 86_400_000)).ymd;
  if (ymd === today) return 'Today';
  if (ymd === yesterday) return 'Yesterday';
  return formatReadableDate(ymd);
}

function groupByDay<T>(items: T[], dateOf: (item: T) => string): { day: string; items: T[] }[] {
  const groups: { day: string; items: T[] }[] = [];
  for (const item of items) {
    const day = dateOf(item).slice(0, 10);
    const last = groups[groups.length - 1];
    if (last && last.day === day) last.items.push(item);
    else groups.push({ day, items: [item] });
  }
  return groups;
}

function FilterChips<T extends string>({ options, value, onChange, label }: { options: { id: T; label: string; count: number }[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
          className={`min-h-[44px] rounded-full border px-4 text-base font-semibold ${
            value === o.id ? 'border-primary bg-primary text-on-primary' : 'border-outline-variant bg-surface text-on-surface'
          }`}
        >
          {o.label} <span className="font-normal opacity-80">{o.count}</span>
        </button>
      ))}
    </div>
  );
}

function ScrollTable({ label, minWidth, children }: { label: string; minWidth: number; children: ReactNode }) {
  return (
    <div role="region" aria-label={`${label} (scrolls sideways)`} tabIndex={0} className="w-full min-w-0 max-w-full max-h-[70vh] overflow-auto overscroll-x-contain rounded-2xl border border-outline-variant bg-surface [contain:inline-size] focus-visible:outline-primary">
      <table className="w-full border-separate border-spacing-0 text-left" style={{ minWidth }}>
        {children}
      </table>
    </div>
  );
}

const th = 'sticky top-0 z-10 border-b border-outline-variant bg-surface-container px-3 py-2 text-sm font-semibold text-on-surface-variant whitespace-nowrap';
const stickyCol = 'sticky left-0 z-[5] bg-surface';
const td = 'border-b border-outline-variant px-3 py-2.5 align-middle';

function ShowMore({ shown, total, onMore }: { shown: number; total: number; onMore: () => void }) {
  if (shown >= total) return null;
  return (
    <button type="button" onClick={onMore} className="care-button w-full">
      Show more ({total - shown} older)
    </button>
  );
}

type ReadingFilter = 'all' | 'bp' | 'sugar' | 'weight';

export function VitalsHistory({
  readings,
  onDelete,
  bpTarget,
  glucoseTargets,
}: {
  readings: HealthReading[];
  onDelete?: (id: string) => void;
  bpTarget?: { systolic: number; diastolic: number };
  glucoseTargets?: { fastingMax: number; postMealMax: number };
}) {
  const [filter, setFilter] = useState<ReadingFilter>('all');
  const [limit, setLimit] = useState(PAGE);

  const sorted = useMemo(() => [...readings].sort((a, b) => b.timestamp.localeCompare(a.timestamp)), [readings]);
  const has = {
    bp: (r: HealthReading) => r.systolic !== undefined && r.diastolic !== undefined,
    sugar: (r: HealthReading) => r.glucoseMmol !== undefined,
    weight: (r: HealthReading) => r.weightKg !== undefined,
  };
  const filtered = filter === 'all' ? sorted : sorted.filter(has[filter]);
  const visible = filtered.slice(0, limit);

  if (!readings.length) return <p className="text-on-surface-variant">No readings yet.</p>;

  const cols = {
    bp: filter === 'all' || filter === 'bp',
    sugar: filter === 'all' || filter === 'sugar',
    weight: filter === 'all' || filter === 'weight',
  };
  const colCount = 1 + Number(cols.bp) + Number(cols.sugar) + Number(cols.weight) + (onDelete ? 1 : 0);
  const minWidth = filter === 'all' ? 560 : 320;

  const bpCell = (r: HealthReading) => {
    if (!has.bp(r)) return null;
    const e = evaluateBloodPressure(r.systolic!, r.diastolic!, bpTarget?.systolic, bpTarget?.diastolic);
    const tone: Tone = e.meetsPersonalTarget ? 'success' : e.tone;
    return (
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-mono text-lg font-bold tabular-nums">{r.systolic}/{r.diastolic}</span>
        <Pill tone={tone}>{tone === 'success' ? 'In target' : tone === 'error' ? 'High' : 'A little high'}</Pill>
      </div>
    );
  };
  const sugarCell = (r: HealthReading) => {
    if (!has.sugar(r)) return null;
    const ctx = r.glucoseContext ?? 'fasting';
    const e = evaluateBloodGlucose(r.glucoseMmol!, ctx, glucoseTargets?.fastingMax, glucoseTargets?.postMealMax);
    return (
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-mono text-lg font-bold tabular-nums">{r.glucoseMmol!.toFixed(1)}</span>
          <Pill tone={e.inTarget ? 'success' : 'warning'}>{e.inTarget ? 'In target' : r.glucoseMmol! < 4 ? 'Low' : 'High'}</Pill>
        </div>
        <span className="text-xs text-on-surface-variant">{ctx === 'fasting' ? 'Before breakfast' : 'After a meal'}</span>
      </div>
    );
  };
  const weightCell = (r: HealthReading) => (has.weight(r) ? <span className="font-mono text-lg font-bold tabular-nums">{r.weightKg!.toFixed(1)} <span className="font-body text-sm font-normal text-on-surface-variant">kg</span></span> : null);

  return (
    <div className="flex w-full min-w-0 flex-col gap-3">
      <FilterChips
        label="Show readings"
        value={filter}
        onChange={(v) => {
          setFilter(v);
          setLimit(PAGE);
        }}
        options={[
          { id: 'all', label: 'All', count: sorted.length },
          { id: 'bp', label: 'Blood pressure', count: sorted.filter(has.bp).length },
          { id: 'sugar', label: 'Blood sugar', count: sorted.filter(has.sugar).length },
          { id: 'weight', label: 'Weight', count: sorted.filter(has.weight).length },
        ]}
      />
      {filtered.length === 0 ? (
        <p className="text-on-surface-variant">No readings of this kind yet.</p>
      ) : (
        <ScrollTable label="All readings" minWidth={minWidth}>
          <thead>
            <tr>
              <th scope="col" className={`${th} left-0 z-20`}>Time</th>
              {cols.bp && <th scope="col" className={th}>Blood pressure <span className="font-normal">mmHg</span></th>}
              {cols.sugar && <th scope="col" className={th}>Blood sugar <span className="font-normal">mmol/L</span></th>}
              {cols.weight && <th scope="col" className={th}>Weight</th>}
              {onDelete && <th scope="col" className={th}><span className="sr-only">Remove</span></th>}
            </tr>
          </thead>
          {groupByDay(visible, (r) => r.timestamp).map((g) => (
            <tbody key={g.day}>
              <tr>
                <th scope="rowgroup" colSpan={colCount} className="border-b border-outline-variant bg-surface-container-low px-3 py-1.5 text-left text-sm font-bold text-on-surface">
                  <span className="sticky left-3 inline-block">{dayLabel(g.day)}</span>
                </th>
              </tr>
              {g.items.map((r) => (
                <tr key={r.id}>
                  <th scope="row" className={`${td} ${stickyCol} whitespace-nowrap font-mono text-base font-semibold tabular-nums text-on-surface-variant`}>
                    {r.timestamp.slice(11, 16)}
                    {isDemoId(r.id) && <span className="mt-0.5 block font-body text-[0.65rem] font-bold uppercase tracking-wide">Sample</span>}
                  </th>
                  {cols.bp && <td className={td}>{bpCell(r) ?? <span className="sr-only">none</span>}</td>}
                  {cols.sugar && <td className={td}>{sugarCell(r) ?? <span className="sr-only">none</span>}</td>}
                  {cols.weight && <td className={td}>{weightCell(r) ?? <span className="sr-only">none</span>}</td>}
                  {onDelete && (
                    <td className={`${td} w-12 text-right`}>
                      {!isDemoId(r.id) && (
                      <button
                        type="button"
                        onClick={() => onDelete(r.id)}
                        aria-label={`Remove the ${dayLabel(g.day).toLowerCase()} ${r.timestamp.slice(11, 16)} entry`}
                        className="grid size-11 place-items-center rounded-full text-on-surface-variant hover:bg-error-container hover:text-on-error-container"
                      >
                        <Trash2 className="size-5" aria-hidden="true" />
                      </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          ))}
        </ScrollTable>
      )}
      <ShowMore shown={visible.length} total={filtered.length} onMore={() => setLimit((n) => n + PAGE)} />
    </div>
  );
}

export function PurchaseHistory({ purchases, inventory = [] }: { purchases: PurchaseRecord[]; inventory?: InventoryItem[] }) {
  const [limit, setLimit] = useState(PAGE);
  const sorted = useMemo(() => [...purchases].sort((a, b) => b.date.localeCompare(a.date)), [purchases]);
  if (!purchases.length) return <p className="text-on-surface-variant">No purchases yet.</p>;

  const today = getCatNowInfo().ymd;
  const monthKey = today.slice(0, 7);
  const thirtyAgo = getCatNowInfo('', new Date(Date.now() - 30 * 86_400_000)).ymd;
  const sum = (list: PurchaseRecord[]) => list.reduce((t, p) => t + (p.costZmw || 0), 0);
  const totals = [
    { label: 'This month', value: sum(sorted.filter((p) => p.date.startsWith(monthKey))) },
    { label: 'Last 30 days', value: sum(sorted.filter((p) => p.date >= thirtyAgo)) },
    { label: 'All time', value: sum(sorted) },
  ];
  const visible = sorted.slice(0, limit);
  const byId = new Map(inventory.map((i) => [i.id, i]));

  return (
    <div className="flex w-full min-w-0 flex-col gap-3">
      <dl className="grid grid-cols-3 gap-2">
        {totals.map((t) => (
          <div key={t.label} className="min-w-0 rounded-xl border border-outline-variant bg-surface px-2.5 py-2">
            <dt className="text-xs font-semibold text-on-surface-variant">{t.label}</dt>
            <dd className="truncate font-mono text-base font-bold tabular-nums sm:text-lg">{t.value > 0 ? formatCost(t.value) : '—'}</dd>
          </div>
        ))}
      </dl>
      <ScrollTable label="Purchases" minWidth={520}>
        <thead>
          <tr>
            <th scope="col" className={`${th} left-0 z-20`}>Medicine</th>
            <th scope="col" className={th}>Amount</th>
            <th scope="col" className={th}>Cost</th>
            <th scope="col" className={th}>From</th>
          </tr>
        </thead>
        {groupByDay(visible, (p) => p.date).map((g) => (
          <tbody key={g.day}>
            <tr>
              <th scope="rowgroup" colSpan={4} className="border-b border-outline-variant bg-surface-container-low px-3 py-1.5 text-left text-sm font-bold text-on-surface">
                <span className="sticky left-3 inline-block">{dayLabel(g.day)}</span>
              </th>
            </tr>
            {g.items.map((p) => {
              const item = byId.get(p.itemId);
              return (
                <tr key={p.id}>
                  <th scope="row" className={`${td} ${stickyCol} max-w-[11rem] font-semibold`}>
                    <span className="flex items-center gap-2">
                      {item && <MedThumb item={item} size={32} />}
                      <span className="min-w-0 leading-tight [overflow-wrap:anywhere]">{p.itemName}</span>
                    </span>
                  </th>
                  <td className={`${td} whitespace-nowrap font-mono tabular-nums`}>+{formatQuantity(p.quantityAdded)} <span className="font-body text-sm text-on-surface-variant">{p.unit}</span></td>
                  <td className={`${td} whitespace-nowrap font-mono tabular-nums`}>{p.costZmw > 0 ? formatCost(p.costZmw) : <span className="text-on-surface-variant">—</span>}</td>
                  <td className={`${td} text-on-surface-variant`}>{p.source || '—'}</td>
                </tr>
              );
            })}
          </tbody>
        ))}
      </ScrollTable>
      <ShowMore shown={visible.length} total={sorted.length} onMore={() => setLimit((n) => n + PAGE)} />
    </div>
  );
}
