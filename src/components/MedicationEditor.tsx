import { useRef, useState } from 'react';
import { Camera, Minus, Plus, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import type { DailyScheduleConfig, InventoryItem, MedicationCategory, MedicationChange } from '../types/health';
import { ChangeLog } from './ChangeLog';
import { resizeImageToDataUrl } from '../utils/photo';
import { formatAmount, MedThumb } from './MedThumb';
import { isAutoScheduleText } from '../utils/clinical';

export const MED_CATEGORIES: MedicationCategory[] = ['Diabetes', 'Blood Pressure', 'Cholesterol', 'Nerve Pain', 'Supplies & Devices', 'Other'];
const UNITS = ['tablets', 'capsules', 'tubes', 'bottles', 'strips', 'lancets', 'ml'];

export interface MedicationFormValues {
  name: string;
  dose: string;
  category: MedicationCategory;
  unit: string;
  instructions: string;
  active: boolean;
  isAsNeeded: boolean;
  scheduleConfig: DailyScheduleConfig;
  photo: string; // '' = no photo
  stock: number;
}

interface Props {
  item: InventoryItem | null; // null = adding a new medicine
  onSave: (values: MedicationFormValues) => void;
  onClose: () => void;
  history?: MedicationChange[];
}

const label = 'flex flex-col gap-1.5 text-base font-semibold text-on-surface';
const input = 'min-h-[52px] w-full rounded-xl border border-outline bg-surface px-3 text-base font-normal text-on-surface';

function Stepper({ name, value, unit, onChange }: { name: string; value: number; unit: string; onChange: (v: number) => void }) {
  const unitLabel = value > 1 ? unit : unit.replace(/s$/, '');
  return (
    <div className="flex min-h-[64px] items-center gap-3 rounded-xl border border-outline-variant px-3 py-2">
      <span className="min-w-0 flex-1 text-base font-semibold text-on-surface">{name}</span>
      <button type="button" aria-label={`Less in the ${name.toLowerCase()}`} disabled={value <= 0} onClick={() => onChange(Math.max(0, value - 0.5))} className="grid size-[48px] shrink-0 place-items-center rounded-full border border-outline-variant disabled:opacity-35">
        <Minus size={20} aria-hidden="true" />
      </button>
      <output aria-live="polite" aria-label={`${name} amount`} className="flex w-[4.5rem] shrink-0 flex-col items-center leading-tight">
        <span className="font-mono text-xl font-bold tabular-nums">{formatAmount(value)}</span>
        <span className="text-xs text-on-surface-variant">{value === 0 ? 'none' : unitLabel}</span>
      </output>
      <button type="button" aria-label={`More in the ${name.toLowerCase()}`} onClick={() => onChange(Math.min(6, value + 0.5))} className="grid size-[48px] shrink-0 place-items-center rounded-full border border-outline-variant">
        <Plus size={20} aria-hidden="true" />
      </button>
    </div>
  );
}

export function MedicationEditor({ item, onSave, onClose, history = [] }: Props) {
  const [v, setV] = useState<MedicationFormValues>(() => ({
    name: item?.name ?? '',
    dose: item?.dose ?? '',
    category: item?.category ?? 'Diabetes',
    unit: item?.unit ?? 'tablets',
    instructions: isAutoScheduleText(item?.schedule) ? '' : (item?.schedule ?? ''),
    active: item?.active ?? true,
    isAsNeeded: item?.isAsNeeded ?? false,
    scheduleConfig: item?.scheduleConfig ?? { morning: 1, noon: 0, evening: 0 },
    photo: item?.photo ?? '',
    stock: item?.current ?? 30,
  }));
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const set = <K extends keyof MedicationFormValues>(key: K, value: MedicationFormValues[K]) => setV((prev) => ({ ...prev, [key]: value }));
  const setDose = (slot: keyof DailyScheduleConfig, value: number) => setV((prev) => ({ ...prev, scheduleConfig: { ...prev.scheduleConfig, [slot]: value } }));

  const pickPhoto = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    try {
      set('photo', await resizeImageToDataUrl(file));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not use that photo.');
    } finally {
      setBusy(false);
    }
  };

  const perDay = v.scheduleConfig.morning + v.scheduleConfig.noon + v.scheduleConfig.evening;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-on-surface/40 sm:items-center sm:p-4" onClick={onClose}>
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="med-editor-title"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          if (!v.name.trim()) {
            toast.error('Please enter the medicine name.');
            return;
          }
          if (!v.isAsNeeded && perDay === 0 && v.category !== 'Supplies & Devices') {
            toast.error('Set how much is taken, or tick “Only when needed”.');
            return;
          }
          onSave(v);
        }}
        className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-surface shadow-xl sm:rounded-3xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-outline-variant px-5 py-3">
          <h2 id="med-editor-title" className="font-headline text-xl font-bold">{item ? 'Edit medicine' : 'Add a medicine'}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="grid size-[48px] place-items-center rounded-full hover:bg-surface-container">
            <X size={22} aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-col gap-5 overflow-y-auto px-5 py-4">
          {/* Photo for visual recognition */}
          <div className="flex items-center gap-4">
            <MedThumb item={{ photo: v.photo, name: v.name || 'medicine', category: v.category }} size={88} />
            <div className="flex flex-col gap-2">
              <button type="button" disabled={busy} onClick={() => fileRef.current?.click()} className="care-button">
                <Camera className="size-5" aria-hidden="true" /> {v.photo ? 'Change photo' : 'Add photo'}
              </button>
              {v.photo && (
                <button type="button" onClick={() => set('photo', '')} className="inline-flex min-h-[44px] items-center gap-1.5 px-2 text-base font-semibold text-error">
                  <Trash2 className="size-4" aria-hidden="true" /> Remove photo
                </button>
              )}
              <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { void pickPhoto(e.target.files?.[0]); e.target.value = ''; }} />
            </div>
          </div>
          <p className="-mt-3 text-sm text-on-surface-variant">A photo of the box or tablets helps when ticking off what was bought.</p>

          <label className={label}>Medicine name<input className={input} value={v.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Paracetamol" autoComplete="off" /></label>
          <div className="grid grid-cols-2 gap-3">
            <label className={label}>Strength<input className={input} value={v.dose} onChange={(e) => set('dose', e.target.value)} placeholder="e.g. 10mg" /></label>
            <label className={label}>
              Comes as
              <select className={input} value={v.unit} onChange={(e) => set('unit', e.target.value)}>
                {[...new Set([v.unit, ...UNITS])].map((u) => <option key={u} value={u}>{u}</option>)}
              </select>
            </label>
          </div>
          <label className={label}>
            What it’s for
            <select className={input} value={v.category} onChange={(e) => set('category', e.target.value as MedicationCategory)}>
              {MED_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>

          <fieldset className="flex flex-col gap-3">
            <legend className="mb-1 text-base font-semibold">How much, and when</legend>
            <label className="flex min-h-[48px] items-center gap-3 text-base">
              <input type="checkbox" className="size-6 accent-[var(--color-primary)]" checked={v.isAsNeeded} onChange={(e) => set('isAsNeeded', e.target.checked)} />
              Only when needed
            </label>
            {!v.isAsNeeded && (
              <>
                <div className="flex flex-col gap-2">
                  <Stepper name="Morning" unit={v.unit} value={v.scheduleConfig.morning} onChange={(n) => setDose('morning', n)} />
                  <Stepper name="Noon" unit={v.unit} value={v.scheduleConfig.noon} onChange={(n) => setDose('noon', n)} />
                  <Stepper name="Evening" unit={v.unit} value={v.scheduleConfig.evening} onChange={(n) => setDose('evening', n)} />
                </div>
                <p className="text-sm text-on-surface-variant">
                  {formatAmount(perDay)} {perDay > 1 ? v.unit : v.unit.replace(/s$/, '')} a day in total. The count at home goes down by this much each day.
                </p>
              </>
            )}
          </fieldset>

          <label className={label}>Instructions (optional)<input className={input} value={v.instructions} onChange={(e) => set('instructions', e.target.value)} placeholder="e.g. With food" /></label>

          {!item && (
            <label className={label}>How many are at home now?<input className={input} type="number" inputMode="numeric" min="0" value={v.stock} onChange={(e) => set('stock', Math.max(0, Number(e.target.value) || 0))} /></label>
          )}

          <label className="flex min-h-[56px] items-center gap-3 rounded-xl border border-outline-variant px-4 text-base font-semibold">
            <input type="checkbox" className="size-6 accent-[var(--color-primary)]" checked={v.active} onChange={(e) => set('active', e.target.checked)} />
            Currently taking this medicine
          </label>

          {item && (
            <details className="rounded-xl border border-outline-variant p-3">
              <summary className="flex min-h-[44px] cursor-pointer items-center text-base font-semibold">Change history ({history.length})</summary>
              <div className="mt-2">
                <ChangeLog changes={history} showItem={false} empty="No changes recorded for this medicine yet." />
              </div>
            </details>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 border-t border-outline-variant px-5 py-3">
          <button type="button" onClick={onClose} className="care-button">Cancel</button>
          <button type="submit" disabled={busy} className="care-button" data-variant="solid">{item ? 'Save changes' : 'Add medicine'}</button>
        </div>
      </form>
    </div>
  );
}
