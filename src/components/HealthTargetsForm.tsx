import { useState } from 'react';
import { Save, Target } from 'lucide-react';
import { toast } from 'sonner';
import type { CareCompanionState } from '../types/health';

export interface HealthTargetsInput {
  bpSystolic: number;
  bpDiastolic: number;
  fastingMax: number;
  postMealMax: number;
  weightTargetKg?: number;
  spo2Min?: number;
}

const sectionClass = 'flex flex-col gap-3 rounded-2xl border border-outline-variant bg-surface p-5';
const labelClass = 'flex flex-col gap-1 text-[15px] font-semibold text-on-surface-variant';
const inputClass = 'min-h-[52px] rounded-xl border border-outline-variant bg-surface px-3 text-[17px] text-on-surface';

/** Clinical thresholds used by chat replies and charts. Lives in the admin console. */
export function HealthTargetsForm({ state, onSetHealthTargets }: { state: CareCompanionState; onSetHealthTargets: (t: HealthTargetsInput) => void }) {
  const [bpSys, setBpSys] = useState(String(state.bpTarget.systolic));
  const [bpDia, setBpDia] = useState(String(state.bpTarget.diastolic));
  const [fastingMax, setFastingMax] = useState(String(state.glucoseTargets.fastingMax));
  const [postMealMax, setPostMealMax] = useState(String(state.glucoseTargets.postMealMax));
  const [weightTarget, setWeightTarget] = useState(state.weightTargetKg ? String(state.weightTargetKg) : '');

  const saveTargets = (e: React.FormEvent) => {
    e.preventDefault();
    onSetHealthTargets({
      bpSystolic: Math.max(80, Number(bpSys) || state.bpTarget.systolic),
      bpDiastolic: Math.max(40, Number(bpDia) || state.bpTarget.diastolic),
      fastingMax: Math.max(5, Number(fastingMax) || state.glucoseTargets.fastingMax),
      postMealMax: Math.max(5, Number(postMealMax) || state.glucoseTargets.postMealMax),
      weightTargetKg: weightTarget.trim() ? Math.max(20, Number(weightTarget)) : undefined,
    });
    toast.success('Health targets saved');
  };

  return (
      <section className={sectionClass} aria-labelledby="targets-title">
        <h2 id="targets-title" className="flex items-center gap-2 font-headline text-xl font-bold text-on-surface">
          <Target className="size-5 text-primary" aria-hidden="true" /> Health targets
        </h2>
        <p className="text-base text-on-surface-variant">
          These are the doctor’s targets. They set the colours on Health trends and the lines on the charts. Chat replies stay encouraging either way.
        </p>
        <form onSubmit={saveTargets} className="flex flex-col gap-4">
          <fieldset className="flex flex-col gap-2">
            <legend className="text-[16px] font-semibold text-on-surface">Blood pressure (mmHg)</legend>
            <div className="grid grid-cols-2 gap-3">
              <label className={labelClass}>Systolic below<input type="number" inputMode="numeric" min="80" max="200" value={bpSys} onChange={(e) => setBpSys(e.target.value)} className={inputClass} /></label>
              <label className={labelClass}>Diastolic below<input type="number" inputMode="numeric" min="40" max="130" value={bpDia} onChange={(e) => setBpDia(e.target.value)} className={inputClass} /></label>
            </div>
          </fieldset>
          <fieldset className="flex flex-col gap-2">
            <legend className="text-[16px] font-semibold text-on-surface">Blood sugar (mmol/L)</legend>
            <div className="grid grid-cols-2 gap-3">
              <label className={labelClass}>Before-meal max<input type="number" inputMode="decimal" step="0.1" min="5" max="12" value={fastingMax} onChange={(e) => setFastingMax(e.target.value)} className={inputClass} /></label>
              <label className={labelClass}>Post-meal max<input type="number" inputMode="decimal" step="0.1" min="5" max="14" value={postMealMax} onChange={(e) => setPostMealMax(e.target.value)} className={inputClass} /></label>
            </div>
          </fieldset>
          <label className={labelClass}>Weight goal in kg (optional)<input type="number" inputMode="decimal" step="0.1" min="20" max="250" placeholder="optional" value={weightTarget} onChange={(e) => setWeightTarget(e.target.value)} className={inputClass} /></label>
          <button type="submit" className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-primary px-5 text-[17px] font-semibold text-on-primary hover:opacity-95">
            <Save className="size-4" aria-hidden="true" /> Save targets
          </button>
        </form>
      </section>

  );
}
