import { useState } from 'react';
import { ChartNoAxesCombined, ChevronDown, Droplets, HeartPulse, NotebookPen, Pill, Printer, Scale, Share2 } from 'lucide-react';
import type { CareCompanionState, HealthReading, InventoryItem } from '../types/health';
import { assessInventoryItem, evaluateBloodGlucose, evaluateBloodPressure, formatQuantity, formatReadableDateTime, getCatNowInfo, isAutoScheduleText } from '../utils/clinical';
import { ClinicalCharts } from './ClinicalCharts';
import { PurchaseHistory } from './CareHistory';
import { formatAmount, MedThumb } from './MedThumb';
import { DoctorReport } from './DoctorReport';

type Tone = 'success' | 'warning' | 'error' | 'neutral';

const pillClass: Record<Tone, string> = {
  success: 'bg-success-container text-on-success-container',
  warning: 'bg-warning-container text-on-warning-container',
  error: 'bg-error-container text-on-error-container',
  neutral: 'bg-surface-container text-on-surface-variant',
};

function StatusPill({ tone, children }: { tone: Tone; children: string }) {
  return <span className={`inline-flex items-center rounded-full px-3 py-1 text-sm font-bold ${pillClass[tone]}`}>{children}</span>;
}

/** "Today", "Yesterday" or a short date, in Zambia time. */
function dayLabel(timestamp: string): string {
  const ymd = timestamp.slice(0, 10);
  const today = getCatNowInfo().ymd;
  const yesterday = getCatNowInfo('', new Date(Date.now() - 86_400_000)).ymd;
  if (ymd === today) return 'Today';
  if (ymd === yesterday) return 'Yesterday';
  return formatReadableDateTime(ymd);
}

function groupByDay(rows: HealthReading[]): Array<[string, HealthReading[]]> {
  const groups = new Map<string, HealthReading[]>();
  for (const r of rows) {
    const day = r.timestamp.slice(0, 10);
    groups.set(day, [...(groups.get(day) ?? []), r]);
  }
  return [...groups.entries()];
}

function describeEntry(r: HealthReading): { icon: typeof HeartPulse; text: string } {
  if (r.systolic !== undefined && r.diastolic !== undefined) return { icon: HeartPulse, text: `${r.systolic}/${r.diastolic} mmHg` };
  if (r.glucoseMmol !== undefined) return { icon: Droplets, text: `${r.glucoseMmol.toFixed(1)} mmol/L` };
  if (r.weightKg !== undefined) return { icon: Scale, text: `${r.weightKg.toFixed(1)} kg` };
  return { icon: NotebookPen, text: r.notes || 'Note' };
}

const SLOTS = [
  { key: 'morning', label: 'Morning' },
  { key: 'noon', label: 'Noon' },
  { key: 'evening', label: 'Evening' },
] as const;

function unitWord(item: InventoryItem, amount: number) {
  const singular = item.unit.replace(/s$/, '');
  return amount > 1 ? item.unit : singular;
}

function DailyPlan({ medicines }: { medicines: InventoryItem[] }) {
  const scheduled = medicines.filter((m) => m.category !== 'Supplies & Devices');
  const asNeeded = scheduled.filter((m) => m.isAsNeeded);
  const groups = SLOTS.map((slot) => ({
    ...slot,
    items: scheduled.filter((m) => !m.isAsNeeded && (m.scheduleConfig?.[slot.key] ?? 0) > 0),
  })).filter((g) => g.items.length > 0);
  if (groups.length === 0 && asNeeded.length === 0) {
    return <p className="rounded-2xl border border-outline-variant bg-surface p-4 text-base text-on-surface-variant">No medicines are set up yet. Your caregiver can add them.</p>;
  }
  const Row = ({ item, amount }: { item: InventoryItem; amount?: number }) => (
    <li className="flex items-center gap-3 px-4 py-2.5">
      <MedThumb item={item} size={44} />
      <div className="min-w-0 flex-1">
        <p className="font-semibold leading-tight">{item.name}</p>
        <p className="text-sm text-on-surface-variant">
          {[item.dose !== '—' && item.dose, !isAutoScheduleText(item.schedule) && item.schedule].filter(Boolean).join(' · ')}
        </p>
      </div>
      {amount !== undefined && <span className="shrink-0 font-mono text-lg font-bold tabular-nums">{formatAmount(amount)} <span className="font-body text-sm font-normal text-on-surface-variant">{unitWord(item, amount)}</span></span>}
    </li>
  );
  return (
    <div className="flex flex-col gap-3">
      {groups.map((g) => (
        <section key={g.key} aria-label={g.label} className="overflow-hidden rounded-2xl border border-outline-variant bg-surface">
          <h3 className="bg-surface-container px-4 py-2 text-base font-bold">{g.label}</h3>
          <ul className="divide-y divide-outline-variant">{g.items.map((m) => <Row key={m.id} item={m} amount={m.scheduleConfig![g.key]} />)}</ul>
        </section>
      ))}
      {asNeeded.length > 0 && (
        <section aria-label="When needed" className="overflow-hidden rounded-2xl border border-outline-variant bg-surface">
          <h3 className="bg-surface-container px-4 py-2 text-base font-bold">When needed</h3>
          <ul className="divide-y divide-outline-variant">{asNeeded.map((m) => <Row key={m.id} item={m} />)}</ul>
        </section>
      )}
    </div>
  );
}

function StockList({ items }: { items: InventoryItem[] }) {
  const sortedItems = [...items].sort((a, b) => Number(assessInventoryItem(b).isLowStock) - Number(assessInventoryItem(a).isLowStock));
  return (
    <ul className="divide-y divide-outline-variant rounded-2xl border border-outline-variant bg-surface">
      {sortedItems.map((item) => {
        const a = assessInventoryItem(item);
        return (
          <li key={item.id} className="flex items-center gap-3 px-4 py-2.5">
            <MedThumb item={item} size={40} />
            <span className="min-w-0 flex-1 font-semibold leading-tight">{item.name}</span>
            <span className={`shrink-0 text-right text-sm ${a.isLowStock ? 'font-bold text-error' : 'text-on-surface-variant'}`}>
              {formatQuantity(a.effectiveStock)} {item.unit}
              <span className="block">{a.isLowStock ? 'Running low' : a.supplyText}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export function MyStatsView({ state, reportState, onShare, sampleDataOn }: { state: CareCompanionState; reportState?: CareCompanionState; onShare: () => void; sampleDataOn?: boolean }) {
  const [section, setSection] = useState<'readings' | 'medicines'>('readings');
  const [showAllEntries, setShowAllEntries] = useState(false);
  const sorted = [...state.readings].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  const bp = sorted.find((r) => r.systolic !== undefined && r.diastolic !== undefined);
  const sugar = sorted.find((r) => r.glucoseMmol !== undefined);
  const weight = sorted.find((r) => r.weightKg !== undefined);
  const medicines = state.inventory.filter((item) => item.active);

  const bpEval = bp ? evaluateBloodPressure(bp.systolic!, bp.diastolic!, state.bpTarget.systolic, state.bpTarget.diastolic) : null;
  const sugarEval = sugar
    ? evaluateBloodGlucose(sugar.glucoseMmol!, sugar.glucoseContext ?? 'fasting', state.glucoseTargets.fastingMax, state.glucoseTargets.postMealMax)
    : null;

  const cards = [
    {
      label: 'Blood pressure',
      icon: HeartPulse,
      value: bp && `${bp.systolic}/${bp.diastolic}`,
      unit: 'mmHg',
      date: bp?.timestamp,
      tone: (bpEval ? (bpEval.meetsPersonalTarget ? 'success' : bpEval.tone) : 'neutral') as Tone,
      status: bpEval ? (bpEval.meetsPersonalTarget ? 'In target' : bpEval.tone === 'error' ? 'High' : 'A little high') : '',
    },
    {
      label: 'Blood sugar',
      icon: Droplets,
      value: sugar?.glucoseMmol?.toFixed(1),
      unit: 'mmol/L',
      date: sugar?.timestamp,
      tone: (sugarEval ? (sugarEval.inTarget ? 'success' : 'warning') : 'neutral') as Tone,
      status: sugarEval ? (sugarEval.inTarget ? 'In target' : sugar!.glucoseMmol! < 4 ? 'Low' : 'High') : '',
    },
    {
      label: 'Weight',
      icon: Scale,
      value: weight?.weightKg?.toFixed(1),
      unit: 'kg',
      date: weight?.timestamp,
      tone: 'neutral' as Tone,
      status: '',
    },
  ];

  const entries = showAllEntries ? sorted : sorted.slice(0, 8);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-5 sm:px-6">
      {sampleDataOn && (
        <p className="rounded-xl border border-warning-border bg-warning-container px-4 py-2.5 text-base text-on-warning-container">
          Sample data is showing alongside real entries.
        </p>
      )}
      <div role="group" aria-label="What to show" className="grid grid-cols-2 gap-2 rounded-2xl bg-surface-container p-1.5">
        {(['readings', 'medicines'] as const).map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={section === id}
            onClick={() => setSection(id)}
            className={`inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl text-base font-bold transition-colors ${
              section === id ? 'bg-surface text-primary shadow-sm' : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            {id === 'readings' ? <ChartNoAxesCombined className="size-5" aria-hidden="true" /> : <Pill className="size-5" aria-hidden="true" />}
            {id === 'readings' ? 'Readings' : 'Medicines'}
          </button>
        ))}
      </div>

      {section === 'readings' ? (
        <>
          <section aria-labelledby="latest-title" className="flex flex-col gap-2">
            <h2 id="latest-title" className="text-lg font-bold text-on-surface">
              Latest results <span className="text-base font-normal text-on-surface-variant">· your most recent of each</span>
            </h2>
            <div className="grid gap-3 sm:grid-cols-3">
            {cards.map(({ label, icon: Icon, value, unit, date, tone, status }) => (
              <article key={label} className="flex flex-col gap-1 rounded-2xl border border-outline-variant bg-surface p-4">
                <h3 className="flex items-center gap-2 text-base font-semibold text-on-surface-variant">
                  <Icon className="size-5 text-primary" aria-hidden="true" /> Latest {label.toLowerCase()}
                </h3>
                {value ? (
                  <>
                    <p className="flex items-baseline gap-1.5">
                      <span className="font-mono text-3xl font-bold tabular-nums text-on-surface">{value}</span>
                      <span className="text-base text-on-surface-variant">{unit}</span>
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {status ? <StatusPill tone={tone}>{status}</StatusPill> : <span />}
                      {date && <span className="text-sm text-on-surface-variant">{formatReadableDateTime(date)}</span>}
                    </div>
                  </>
                ) : (
                  <p className="text-base text-on-surface-variant">No reading yet</p>
                )}
              </article>
            ))}
          </div>
          </section>

          <section aria-labelledby="trends-title" className="flex min-w-0 flex-col gap-3">
            <h2 id="trends-title" className="font-headline text-xl font-bold">Trends</h2>
            {state.readings.length > 0 ? (
              <ClinicalCharts
                readings={state.readings}
                targets={{ bpSystolic: state.bpTarget.systolic, bpDiastolic: state.bpTarget.diastolic, fastingMax: state.glucoseTargets.fastingMax, postMealMax: state.glucoseTargets.postMealMax, weightGoal: state.weightTargetKg }}
              />
            ) : (
              <p className="rounded-2xl border border-outline-variant bg-surface p-4 text-base text-on-surface-variant">Charts appear after your first reading.</p>
            )}
          </section>

          {/* Quiet by default: the cards and charts above tell the story; this is the detail. */}
          <details className="group rounded-2xl border border-outline-variant bg-surface">
            <summary className="flex min-h-[56px] cursor-pointer list-none items-center gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
              <span className="min-w-0 flex-1">
                <span className="block text-base font-semibold text-on-surface">
                  Recent entries{sorted.length > 0 && <span className="font-normal text-on-surface-variant"> · {sorted.length}</span>}
                </span>
                {sorted[0] && (
                  <span className="block truncate text-sm text-on-surface-variant">
                    Latest: {describeEntry(sorted[0]).text}, {dayLabel(sorted[0].timestamp).toLowerCase()} at {sorted[0].timestamp.slice(11, 16)}
                  </span>
                )}
              </span>
              <ChevronDown className="size-5 shrink-0 text-on-surface-variant transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            {sorted.length === 0 ? (
              <p className="px-4 pb-4 text-base text-on-surface-variant">Nothing logged yet.</p>
            ) : (
              <div className="border-t border-outline-variant px-4 pb-3">
                {groupByDay(entries).map(([day, rows]) => (
                  <div key={day}>
                    <h3 className="pt-3 pb-1 text-sm font-semibold text-on-surface-variant">{dayLabel(rows[0].timestamp)}</h3>
                    <ul>
                      {rows.map((r) => {
                        const { icon: Icon, text } = describeEntry(r);
                        return (
                          <li key={r.id} className="flex items-center gap-3 py-1.5">
                            <Icon className="size-4 shrink-0 text-on-surface-variant" aria-hidden="true" />
                            <span className="min-w-0 flex-1 truncate text-base text-on-surface">
                              {text}
                              {r.contextLabel && r.contextLabel !== 'Note' && !/check$/i.test(r.contextLabel) && (
                                <span className="text-sm text-on-surface-variant"> · {r.contextLabel}</span>
                              )}
                            </span>
                            <span className="shrink-0 font-mono text-sm tabular-nums text-on-surface-variant">{r.timestamp.slice(11, 16)}</span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
                {sorted.length > 8 && (
                  <button
                    type="button"
                    className="mt-2 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl text-base font-semibold text-primary hover:bg-surface-container"
                    aria-expanded={showAllEntries}
                    onClick={() => setShowAllEntries(!showAllEntries)}
                  >
                    {showAllEntries ? 'Show fewer' : `Show all ${sorted.length}`}
                    <ChevronDown className={`size-5 ${showAllEntries ? 'rotate-180' : ''}`} aria-hidden="true" />
                  </button>
                )}
              </div>
            )}
          </details>
        </>
      ) : (
        <section aria-labelledby="medicine-list" className="flex min-w-0 flex-col gap-4">
          <h2 id="medicine-list" className="font-headline text-xl font-bold">Each day</h2>
          <DailyPlan medicines={medicines} />
          {medicines.length > 0 && (
            <>
              <h2 className="font-headline text-xl font-bold">How much is left</h2>
              <StockList items={medicines} />
            </>
          )}
          <details className="rounded-2xl border border-outline-variant bg-surface p-3">
            <summary className="flex min-h-[48px] cursor-pointer items-center font-semibold">Purchase history</summary>
            <PurchaseHistory purchases={state.purchases} inventory={state.inventory} />
          </details>
        </section>
      )}

      <div className="no-print grid grid-cols-1 gap-2 sm:grid-cols-2">
        <button type="button" className="care-button" onClick={onShare}><Share2 className="size-5" aria-hidden="true" /> Share last 7 days</button>
        <button type="button" className="care-button" onClick={() => window.print()}><Printer className="size-5" aria-hidden="true" /> Print last 30 days</button>
      </div>
      {/* The printout always uses real data only, never samples. */}
      <DoctorReport state={reportState ?? state} />
    </div>
  );
}
