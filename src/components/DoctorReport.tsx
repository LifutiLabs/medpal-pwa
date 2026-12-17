import { createPortal } from 'react-dom';
import type { CareCompanionState } from '../types/health';
import { formatReadableDate, getCatNowInfo } from '../utils/clinical';
import { readingsInLastDays, summarisePeriod } from '../utils/reports';
import { formatAmount } from './MedThumb';

const DAYS = 30;

/** Printable doctor report: the last 30 days, real data only (rendered for print). */
export function DoctorReport({ state }: { state: CareCompanionState }) {
  const sum = summarisePeriod(state, DAYS);
  const readings = readingsInLastDays(state.readings, DAYS);
  const today = getCatNowInfo().ymd;
  const from = getCatNowInfo('', new Date(Date.now() - (DAYS - 1) * 86_400_000)).ymd;
  const medicines = state.inventory.filter((i) => i.active && i.category !== 'Supplies & Devices');
  const changes = (state.medChanges ?? []).filter((c) => c.changedAt.slice(0, 10) >= from);
  const name = state.patientName && state.patientName !== 'Care recipient' ? state.patientName : '';
  const dose = (n: number) => (n > 0 ? formatAmount(n) : '');
  const pct = (n: number, of: number) => `${n} of ${of} (${Math.round((n / of) * 100)}%)`;

  return createPortal(
    <article className="doctor-report">
      <h1>Health summary: last {DAYS} days</h1>
      <p>
        {name && <>{name} · </>}
        {formatReadableDate(from)} to {formatReadableDate(today)}
        {state.clinicInfo ? ` · ${state.clinicInfo}` : ''}
      </p>
      <p className="muted">
        Targets: blood pressure below {state.bpTarget.systolic}/{state.bpTarget.diastolic} mmHg · blood sugar 4.0–{state.glucoseTargets.fastingMax.toFixed(1)} mmol/L before
        breakfast, 4.0–{state.glucoseTargets.postMealMax.toFixed(1)} after meals.
      </p>

      <h2>Averages</h2>
      {!sum.bp && !sum.sugar && !sum.weight ? (
        <p>No readings in this period.</p>
      ) : (
        <table>
          <thead>
            <tr><th>Measure</th><th>Average</th><th>Readings in target</th><th>Range</th></tr>
          </thead>
          <tbody>
            {sum.bp && (
              <tr>
                <td>Blood pressure</td>
                <td>{sum.bp.avgSys}/{sum.bp.avgDia} mmHg</td>
                <td>{pct(sum.bp.inTarget, sum.bp.count)}</td>
                <td>highest {sum.bp.highest!.systolic}/{sum.bp.highest!.diastolic}</td>
              </tr>
            )}
            {sum.sugar && (
              <tr>
                <td>Blood sugar</td>
                <td>
                  {[sum.sugar.fastingAvg !== null && `${sum.sugar.fastingAvg.toFixed(1)} before breakfast`, sum.sugar.postMealAvg !== null && `${sum.sugar.postMealAvg.toFixed(1)} after meals`]
                    .filter(Boolean)
                    .join(' · ')}{' '}
                  mmol/L
                </td>
                <td>{pct(sum.sugar.inTarget, sum.sugar.count)}</td>
                <td>{sum.sugar.lowest!.glucoseMmol!.toFixed(1)}–{sum.sugar.highest!.glucoseMmol!.toFixed(1)}</td>
              </tr>
            )}
            {sum.weight && (
              <tr>
                <td>Weight</td>
                <td>{sum.weight.latest.toFixed(1)} kg (latest)</td>
                <td>{sum.weight.count} readings</td>
                <td>{sum.weight.change !== null ? `${sum.weight.change > 0 ? '+' : ''}${sum.weight.change.toFixed(1)} kg over the period` : ''}</td>
              </tr>
            )}
          </tbody>
        </table>
      )}

      <h2>Current medicines</h2>
      {medicines.length ? (
        <table>
          <thead>
            <tr><th>Medicine</th><th>Strength</th><th>Morning</th><th>Noon</th><th>Evening</th><th>For</th></tr>
          </thead>
          <tbody>
            {medicines.map((m) => (
              <tr key={m.id}>
                <td>{m.name}</td>
                <td>{m.dose !== '—' ? m.dose : ''}</td>
                {m.isAsNeeded ? (
                  <td colSpan={3}>When needed</td>
                ) : (
                  <>
                    <td>{dose(m.scheduleConfig?.morning ?? 0)}</td>
                    <td>{dose(m.scheduleConfig?.noon ?? 0)}</td>
                    <td>{dose(m.scheduleConfig?.evening ?? 0)}</td>
                  </>
                )}
                <td>{m.purposeLabel || m.category}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p>No medicines recorded.</p>
      )}

      {changes.length > 0 && (
        <>
          <h2>Medicine changes in this period</h2>
          <ul>
            {changes.map((c) => (
              <li key={c.id}>
                {formatReadableDate(c.changedAt.slice(0, 10))}: <strong>{c.itemName}</strong>, {c.details.join('; ')}
              </li>
            ))}
          </ul>
        </>
      )}

      <h2>All readings ({readings.length})</h2>
      {readings.length ? (
        <table className="compact">
          <thead>
            <tr><th>Date</th><th>Time</th><th>Blood pressure</th><th>Blood sugar</th><th>Weight</th></tr>
          </thead>
          <tbody>
            {readings.map((r) => (
              <tr key={r.id}>
                <td>{formatReadableDate(r.timestamp.slice(0, 10))}</td>
                <td>{r.timestamp.slice(11, 16)}</td>
                <td>{r.systolic !== undefined && r.diastolic !== undefined ? `${r.systolic}/${r.diastolic}` : ''}</td>
                <td>
                  {r.glucoseMmol !== undefined ? `${r.glucoseMmol.toFixed(1)} ${(r.glucoseContext ?? 'fasting') === 'fasting' ? '(before breakfast)' : '(after meal)'}` : ''}
                </td>
                <td>{r.weightKg !== undefined ? `${r.weightKg.toFixed(1)} kg` : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p>No readings in this period.</p>
      )}
      <p className="muted">Recorded with MedPal by the patient or caregiver at home. Prepared {formatReadableDate(today)}.</p>
    </article>,
    document.body
  );
}
