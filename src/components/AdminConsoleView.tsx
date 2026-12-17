import React, { useState } from 'react';
import {
  AlertTriangle,
  ChartNoAxesCombined,
  ChevronDown,
  Database,
  FileSpreadsheet,
  Minus,
  Pencil,
  Pill,
  Plus,
  Save,
  Settings2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { isDemoId } from '../data/demoData';
import type { MedicationScheduleUpdate, NewMedicationInput } from '../hooks/useCareData';
import type { CareCompanionState, InventoryItem } from '../types/health';
import { assessInventoryItem, formatQuantity, getCatNowInfo, isAutoScheduleText } from '../utils/clinical';
import { exportAllAsCSV } from '../utils/exportImport';
import { PurchaseHistory, VitalsHistory } from './CareHistory';
import { ChangeLog } from './ChangeLog';
import { useConfirm } from './ConfirmSheet';
import { ClinicalCharts } from './ClinicalCharts';
import { HealthTargetsForm, type HealthTargetsInput } from './HealthTargetsForm';
import { MedicationEditor, type MedicationFormValues } from './MedicationEditor';
import { describeDoses, MedThumb } from './MedThumb';
import { saveViewerEditUntil } from '../lib/pocketbase';

interface AdminConsoleViewProps {
  state: CareCompanionState; // includes sample data when it is on
  realState: CareCompanionState; // only the family's own data (for exports)
  demoDataEnabled: boolean;
  onToggleDemoData: (on: boolean) => void;
  viewerEditUntil: string | null;
  currencySymbol: string;
  onSetCurrencySymbol: (symbol: string) => void;
  onViewerEditUntilChange: (until: string | null) => void;
  isAuthenticated: boolean;
  onUpdateStock: (itemId: string, newCount: number) => void;
  onUpdateMedicationSchedule: (update: MedicationScheduleUpdate) => void;
  onAddMedication: (input: NewMedicationInput) => void;
  onDeleteReading: (readingId: string) => void;
  onSetHealthTargets: (targets: HealthTargetsInput) => void;
  chartTargets?: { bpSystolic: number; bpDiastolic: number; fastingMax: number; postMealMax: number; weightGoal?: number };
}

type Tab = 'medicines' | 'records' | 'setup';

const card = 'flex flex-col gap-3 rounded-2xl border border-outline-variant bg-surface p-5';
const h2 = 'font-headline text-xl font-bold text-on-surface';

/** Large, labelled on/off switch. */
function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-[34px] w-[60px] shrink-0 rounded-full transition-colors disabled:opacity-40 ${checked ? 'bg-primary' : 'bg-surface-container-high'}`}
    >
      <span className={`absolute top-[3px] size-[28px] rounded-full bg-surface shadow transition-all ${checked ? 'left-[29px]' : 'left-[3px]'}`} />
    </button>
  );
}

export const AdminConsoleView: React.FC<AdminConsoleViewProps> = ({
  state,
  realState,
  demoDataEnabled,
  onToggleDemoData,
  viewerEditUntil,
  currencySymbol,
  onSetCurrencySymbol,
  onViewerEditUntilChange,
  isAuthenticated,
  onUpdateStock,
  onUpdateMedicationSchedule,
  onAddMedication,
  onDeleteReading,
  onSetHealthTargets,
  chartTargets,
}) => {
  const [tab, setTab] = useState<Tab>('medicines');
  const [editing, setEditing] = useState<InventoryItem | 'new' | null>(null);
  const [countItem, setCountItem] = useState<InventoryItem | null>(null);
  const [countValue, setCountValue] = useState(0);
  const [confirm, confirmSheet] = useConfirm();

  const taking = state.inventory.filter((i) => i.active);
  const notTaking = state.inventory.filter((i) => !i.active);
  const lowCount = taking.filter((i) => assessInventoryItem(i).isLowStock).length;

  const sampleGuard = (item: { id: string }) => {
    if (isDemoId(item.id)) {
      toast('This is sample data, so it can’t be changed. Turn sample data off under Setup.');
      return true;
    }
    return false;
  };

  const toggleActive = (item: InventoryItem) => {
    if (sampleGuard(item)) return;
    onUpdateMedicationSchedule({
      itemId: item.id,
      active: !item.active,
      name: item.name,
      dose: item.dose,
      category: item.category,
      isAsNeeded: !!item.isAsNeeded,
      scheduleConfig: item.scheduleConfig ?? { morning: 0, noon: 0, evening: 0 },
      scheduleText: item.schedule,
    });
    toast.success(item.active ? `${item.name} marked as not taking` : `${item.name} marked as taking`);
  };

  const saveMedicine = (v: MedicationFormValues) => {
    if (editing === 'new') {
      onAddMedication({
        name: v.name,
        dose: v.dose || '—',
        category: v.category,
        unit: v.unit,
        initialStock: v.stock,
        isAsNeeded: v.isAsNeeded,
        scheduleConfig: v.isAsNeeded ? { morning: 0, noon: 0, evening: 0 } : v.scheduleConfig,
        scheduleText: v.instructions,
        photo: v.photo,
        active: v.active,
      });
      toast.success(`${v.name} added`);
    } else if (editing) {
      onUpdateMedicationSchedule({
        itemId: editing.id,
        active: v.active,
        name: v.name,
        dose: v.dose,
        category: v.category,
        isAsNeeded: v.isAsNeeded,
        scheduleConfig: v.isAsNeeded ? { morning: 0, noon: 0, evening: 0 } : v.scheduleConfig,
        scheduleText: v.instructions,
        unit: v.unit,
        purposeLabel: v.category,
        photo: v.photo,
      });
      toast.success(`${v.name} saved`);
    }
    setEditing(null);
  };

  const openCount = (item: InventoryItem) => {
    if (sampleGuard(item)) return;
    setCountItem(item);
    setCountValue(assessInventoryItem(item).effectiveStock);
  };

  // 30-day averages for the Records tab
  const sorted = [...state.readings].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  const anchor = sorted[0] ? new Date(sorted[0].timestamp) : new Date();
  const start = new Date(anchor);
  start.setDate(start.getDate() - 30);
  const recent = sorted.filter((r) => {
    const d = new Date(r.timestamp);
    return d >= start && d <= anchor;
  });
  const avg = (vals: number[]) => (vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null);
  const bpRecent = recent.filter((r) => r.systolic !== undefined && r.diastolic !== undefined);
  const avgSys = avg(bpRecent.map((r) => r.systolic!));
  const avgDia = avg(bpRecent.map((r) => r.diastolic!));
  const avgFasting = avg(recent.filter((r) => r.glucoseMmol !== undefined && (r.glucoseContext ?? 'fasting') === 'fasting').map((r) => r.glucoseMmol!));
  const avgPostMeal = avg(recent.filter((r) => r.glucoseMmol !== undefined && r.glucoseContext === 'post-meal').map((r) => r.glucoseMmol!));
  const latestWeight = recent.find((r) => r.weightKg !== undefined)?.weightKg;

  const MedicineCard = ({ item }: { item: InventoryItem }) => {
    const a = assessInventoryItem(item);
    const sample = isDemoId(item.id);
    return (
      <li className={`flex flex-col gap-3 rounded-2xl border bg-surface p-4 ${item.active ? 'border-outline-variant' : 'border-dashed border-outline-variant opacity-80'}`}>
        <div className="flex items-start gap-3">
          <MedThumb item={item} />
          <div className="min-w-0 flex-1">
            <h3 className="flex flex-wrap items-center gap-2 text-lg font-bold leading-tight text-on-surface">
              {item.name}
              {sample && <span className="rounded-full bg-surface-container px-2 py-0.5 text-xs font-bold uppercase tracking-wide text-on-surface-variant">Sample</span>}
            </h3>
            <p className="text-base text-on-surface-variant">{[item.dose !== '—' && item.dose, item.purposeLabel || item.category].filter(Boolean).join(' · ')}</p>
          </div>
          {!sample && (
            <div className="flex flex-col items-center gap-1">
              <Switch checked={item.active} onChange={() => toggleActive(item)} label={`Taking ${item.name}`} />
              <span className="text-xs font-semibold text-on-surface-variant">{item.active ? 'Taking' : 'Not taking'}</span>
            </div>
          )}
        </div>

        {item.active && (
          <>
            <div className="flex flex-wrap gap-1.5">
              {describeDoses(item)
                .split(' · ')
                .filter(Boolean)
                .map((part) => (
                  <span key={part} className="rounded-lg bg-primary-container/60 px-2.5 py-1 text-sm font-semibold text-on-primary-container">{part}</span>
                ))}
              {!isAutoScheduleText(item.schedule) && <span className="px-1 py-1 text-sm text-on-surface-variant">{item.schedule}</span>}
            </div>
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="font-semibold tabular-nums">{formatQuantity(a.effectiveStock)} {item.unit} left</span>
                <span className={`flex items-center gap-1 font-semibold ${a.isLowStock ? 'text-error' : 'text-on-surface-variant'}`}>
                  {a.isLowStock && <AlertTriangle className="size-4" aria-hidden="true" />} {a.supplyText}
                </span>
              </div>
              <div className="h-2.5 overflow-hidden rounded-full bg-surface-container-high">
                <div className={`h-full rounded-full ${a.isLowStock ? 'bg-error' : 'bg-success'}`} style={{ width: `${a.pct}%` }} />
              </div>
            </div>
          </>
        )}

        {sample ? (
          <p className="text-sm text-on-surface-variant">Made-up sample for demos. Turn sample data off under Setup.</p>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="care-button" onClick={() => setEditing(item)}>
              <Pencil className="size-4" aria-hidden="true" /> Edit
            </button>
            <button type="button" className="care-button" onClick={() => openCount(item)}>Update count</button>
          </div>
        )}
      </li>
    );
  };

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-5 sm:px-6">
      <div role="tablist" aria-label="Caregiver sections" className="no-print sticky top-0 z-10 grid grid-cols-3 gap-1.5 rounded-2xl bg-surface-container p-1.5">
        {([
          ['medicines', 'Medicines', Pill],
          ['records', 'Records', ChartNoAxesCombined],
          ['setup', 'Setup', Settings2],
        ] as const).map(([id, text, Icon]) => (
          <button
            key={id}
            role="tab"
            type="button"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`inline-flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-xl text-sm font-bold sm:flex-row sm:gap-2 sm:text-base ${tab === id ? 'bg-surface text-primary shadow-sm' : 'text-on-surface-variant'}`}
          >
            <Icon className="size-5" aria-hidden="true" /> {text}
          </button>
        ))}
      </div>

      {demoDataEnabled && (
        <p className="flex items-center gap-2 rounded-xl border border-warning-border bg-warning-container px-4 py-2.5 text-base text-on-warning-container">
          <Database className="size-5 shrink-0" aria-hidden="true" /> Sample data is showing. Turn it off under Setup.
        </p>
      )}

      {tab === 'medicines' && (
        <section className="flex flex-col gap-4" aria-label="Medicines">
          <p className="text-base text-on-surface-variant">
            {taking.length} taking now{lowCount > 0 ? ` · ${lowCount} running low` : ''}. Switch a medicine off when it is stopped; its history is kept.
          </p>
          <button type="button" className="care-button" data-variant="solid" onClick={() => setEditing('new')}>
            <Plus className="size-5" aria-hidden="true" /> Add a medicine
          </button>
          {taking.length === 0 && <p className="rounded-2xl border border-outline-variant bg-surface p-4 text-base text-on-surface-variant">No medicines yet. Tap “Add a medicine” to start.</p>}
          <ul className="grid gap-3 md:grid-cols-2">{taking.map((item) => <MedicineCard key={item.id} item={item} />)}</ul>
          {notTaking.length > 0 && (
            <details className="rounded-2xl border border-outline-variant bg-surface-container-low p-3">
              <summary className="flex min-h-[48px] cursor-pointer items-center gap-2 text-base font-semibold">
                <ChevronDown className="size-5" aria-hidden="true" /> Not taking ({notTaking.length})
              </summary>
              <ul className="mt-2 grid gap-3 md:grid-cols-2">{notTaking.map((item) => <MedicineCard key={item.id} item={item} />)}</ul>
            </details>
          )}
        </section>
      )}

      {tab === 'records' && (
        <section className="flex min-w-0 flex-col gap-6" aria-label="Records">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              ['Avg blood pressure', avgSys !== null && avgDia !== null ? `${Math.round(avgSys)}/${Math.round(avgDia)}` : '—', 'mmHg · 30 days'],
              ['Avg before-meal sugar', avgFasting !== null ? avgFasting.toFixed(1) : '—', 'mmol/L · 30 days'],
              ['Avg after-meal sugar', avgPostMeal !== null ? avgPostMeal.toFixed(1) : '—', 'mmol/L · 30 days'],
              ['Latest weight', latestWeight !== undefined ? latestWeight.toFixed(1) : '—', 'kg'],
            ].map(([title, value, unit]) => (
              <article key={title} className="flex flex-col gap-0.5 rounded-2xl border border-outline-variant bg-surface p-4">
                <span className="text-sm font-semibold text-on-surface-variant">{title}</span>
                <span className="font-mono text-2xl font-bold tabular-nums">{value}</span>
                <span className="text-sm text-on-surface-variant">{unit}</span>
              </article>
            ))}
          </div>
          <ClinicalCharts readings={state.readings} targets={chartTargets} />
          <section className="min-w-0 space-y-3">
            <h2 className={h2}>Medicine changes</h2>
            <p className="text-base text-on-surface-variant">Every change to a medicine, dose or count, with who made it. Entries can’t be edited or deleted.</p>
            <ChangeLog changes={state.medChanges ?? []} />
          </section>
          <section className="min-w-0 space-y-3">
            <h2 className={h2}>All readings</h2>
            <VitalsHistory
              readings={sorted}
              bpTarget={state.bpTarget}
              glucoseTargets={state.glucoseTargets}
              onDelete={async (id) => {
                if (sampleGuard({ id })) return;
                const ok = await confirm({ title: 'Remove this reading?', message: 'This can’t be undone.', confirmLabel: 'Remove reading', cancelLabel: 'Keep it', tone: 'danger' });
                if (ok) onDeleteReading(id);
              }}
            />
          </section>
          <section className="min-w-0 space-y-3">
            <h2 className={h2}>Purchases</h2>
            <PurchaseHistory purchases={state.purchases} inventory={state.inventory} />
          </section>
        </section>
      )}

      {tab === 'setup' && (
        <section className="flex flex-col gap-5" aria-label="Setup">
          <div className={card}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className={h2}>Sample data</h2>
                <p className="mt-1 text-base text-on-surface-variant">
                  Shows made-up medicines, readings and purchases so you can try or demonstrate the app. Only admins see them; the patient always sees real data only. Samples are never saved to the server and
                  can’t be edited. This setting applies to this device.
                </p>
              </div>
              <Switch checked={demoDataEnabled} onChange={onToggleDemoData} label="Show sample data" />
            </div>
          </div>

          <ViewerAccessCard until={viewerEditUntil} onChange={onViewerEditUntilChange} available={isAuthenticated} />


          {/* Re-created when the server's targets arrive, so it never saves stale defaults. */}
          <HealthTargetsForm
            key={`${state.bpTarget.systolic}/${state.bpTarget.diastolic}/${state.glucoseTargets.fastingMax}/${state.glucoseTargets.postMealMax}/${state.weightTargetKg ?? ''}`}
            state={state}
            onSetHealthTargets={onSetHealthTargets}
          />

          <CurrencyCard symbol={currencySymbol} onSave={onSetCurrencySymbol} />

          <div className={card}>
            <h2 className={h2}>Download your data</h2>
            <p className="text-base text-on-surface-variant">
              One spreadsheet with everything: readings, purchases, current medicines and the change log, one row each. Opens in Excel or Google Sheets. Never includes sample data.
            </p>
            <button type="button" className="care-button" onClick={() => exportAllAsCSV(realState)}>
              <FileSpreadsheet className="size-5 text-primary" aria-hidden="true" /> Download all data (CSV)
            </button>
            <p className="text-sm text-on-surface-variant">For a complete server backup, use PocketBase → Settings → Backups.</p>
          </div>
        </section>
      )}

      {confirmSheet}
      {editing && (
        <MedicationEditor
          item={editing === 'new' ? null : editing}
          history={editing === 'new' ? [] : (state.medChanges ?? []).filter((c) => c.itemId === editing.id)}
          onSave={saveMedicine}
          onClose={() => setEditing(null)}
        />
      )}

      {countItem && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-on-surface/40 sm:items-center sm:p-4" onClick={() => setCountItem(null)}>
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="count-title"
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              onUpdateStock(countItem.id, countValue);
              toast.success(`${countItem.name}: ${formatQuantity(countValue)} ${countItem.unit}`);
              setCountItem(null);
            }}
            className="flex w-full max-w-md flex-col gap-4 rounded-t-3xl bg-surface p-5 shadow-xl sm:rounded-3xl"
          >
            <div className="flex items-center justify-between">
              <h2 id="count-title" className={h2}>How many {countItem.unit} are left?</h2>
              <button type="button" aria-label="Close" onClick={() => setCountItem(null)} className="grid size-[48px] place-items-center rounded-full hover:bg-surface-container"><X size={22} aria-hidden="true" /></button>
            </div>
            <div className="flex items-center gap-3">
              <MedThumb item={countItem} size={48} />
              <span className="text-lg font-semibold">{countItem.name}</span>
            </div>
            <div className="flex items-center justify-center gap-3">
              <button type="button" aria-label="One less" onClick={() => setCountValue((n) => Math.max(0, n - 1))} className="grid size-[56px] place-items-center rounded-full border border-outline-variant"><Minus aria-hidden="true" /></button>
              <input type="number" inputMode="decimal" min="0" step="0.5" aria-label="Count" value={countValue} onChange={(e) => setCountValue(Math.max(0, Number(e.target.value) || 0))} className="min-h-[60px] w-28 rounded-2xl border-2 border-primary text-center font-mono text-2xl font-bold" />
              <button type="button" aria-label="One more" onClick={() => setCountValue((n) => n + 1)} className="grid size-[56px] place-items-center rounded-full border border-outline-variant"><Plus aria-hidden="true" /></button>
            </div>
            <button type="submit" className="care-button" data-variant="solid">Save count</button>
          </form>
        </div>
      )}
    </div>
  );
};

function ViewerAccessCard({ until, onChange, available }: { until: string | null; onChange: (u: string | null) => void; available: boolean }) {
  const [busy, setBusy] = useState(false);
  const untilMs = until ? Date.parse(until.replace(' ', 'T')) : 0;
  const open = untilMs > Date.now();
  const set = async (date: Date | null, message: string) => {
    setBusy(true);
    try {
      onChange(await saveViewerEditUntil(date));
      toast.success(message);
    } catch {
      toast.error('Couldn’t change access. Check the server has the latest schema, then try again.');
    } finally {
      setBusy(false);
    }
  };
  // "Tonight" means 23:59 in Zambia (CAT, UTC+2), whatever time zone this phone is in.
  const endOfToday = () => new Date(`${getCatNowInfo().ymd}T23:59:00+02:00`);
  const btn = 'min-h-[52px] rounded-xl border border-outline-variant px-4 text-base font-semibold text-on-surface hover:bg-surface-container disabled:opacity-40';
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-outline-variant bg-surface p-5">
      <div>
        <h2 className="font-headline text-xl font-bold text-on-surface">Let viewers log entries</h2>
        <p className="mt-1 text-base text-on-surface-variant">
          Viewers can normally only look. Open access for a while (for example when someone is helping out for the day) and they get the chat shortcuts. It closes by itself. The server enforces it, on every device.
        </p>
      </div>
      <p className={`rounded-xl px-4 py-3 text-base font-semibold ${open ? 'bg-primary-container text-on-primary-container' : 'bg-surface-container text-on-surface-variant'}`} role="status">
        {open ? `Open until ${new Date(untilMs).toLocaleString([], { timeZone: 'Africa/Lusaka', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : 'Closed: viewers can only look'}
      </p>
      {!available ? (
        <p className="text-sm text-on-surface-variant">Sign in to the server to change this.</p>
      ) : (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <button type="button" className={btn} disabled={busy} onClick={() => set(new Date(Date.now() + 3_600_000), 'Viewers can log for 1 hour')}>For 1 hour</button>
          <button type="button" className={btn} disabled={busy} onClick={() => set(endOfToday(), 'Viewers can log until tonight')}>Until tonight</button>
          <button type="button" className={btn} disabled={busy} onClick={() => set(new Date(Date.now() + 7 * 86_400_000), 'Viewers can log for 7 days')}>For 7 days</button>
          {open && (
            <button type="button" className={`${btn} sm:col-span-3 border-error text-error`} disabled={busy} onClick={() => set(null, 'Viewer access closed')}>Close access now</button>
          )}
        </div>
      )}
    </div>
  );
}

function CurrencyCard({ symbol, onSave }: { symbol: string; onSave: (s: string) => void }) {
  const [value, setValue] = useState(symbol);
  return (
    <form
      className="flex flex-col gap-3 rounded-2xl border border-outline-variant bg-surface p-5"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(value);
      }}
    >
      <div>
        <h2 className="font-headline text-xl font-bold text-on-surface">Currency</h2>
        <p className="mt-1 text-base text-on-surface-variant">The symbol on medicine prices, for everyone. K for kwacha by default.</p>
      </div>
      <div className="flex items-center gap-2">
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          maxLength={4}
          aria-label="Currency symbol"
          className="min-h-[56px] w-24 rounded-xl border border-outline bg-surface px-3 text-center text-xl font-bold text-on-surface"
        />
        <span className="min-w-0 flex-1 truncate font-mono text-lg text-on-surface-variant" aria-hidden="true">{value.trim()}240.00</span>
        <button type="submit" disabled={!value.trim() || value.trim() === symbol} className="min-h-[56px] rounded-xl bg-primary px-5 text-base font-semibold text-on-primary disabled:opacity-40">
          Save
        </button>
      </div>
    </form>
  );
}
