import { createPortal } from 'react-dom';
import type { CareCompanionState } from '../types/health';
import { assessInventoryItem, formatQuantity, formatReadableDateTime } from '../utils/clinical';

export function DoctorReport({ state }: { state: CareCompanionState }) {
  const readings = [...state.readings].sort((a, b) => b.timestamp.localeCompare(a.timestamp)).slice(0, 15);
  return createPortal(
    <article className="doctor-report">
      <h1>Summary</h1>
      <p>{state.patientName}{state.clinicInfo ? ` · ${state.clinicInfo}` : ''}</p>
      <p>Prepared {new Date().toLocaleDateString()}</p>
      <h2>Recent entries</h2>
      {readings.length ? readings.map((reading) => (
        <section key={reading.id} className="print-break-avoid">
          <strong>{formatReadableDateTime(reading.timestamp)}</strong>
          <p>{[
            reading.systolic !== undefined && reading.diastolic !== undefined && `Blood pressure: ${reading.systolic}/${reading.diastolic} mmHg`,
            reading.glucoseMmol !== undefined && `Blood sugar: ${reading.glucoseMmol.toFixed(1)} mmol/L${reading.glucoseContext ? ` (${reading.glucoseContext})` : ''}`,
            reading.weightKg !== undefined && `Weight: ${reading.weightKg.toFixed(1)} kg`,
          ].filter(Boolean).join(' · ')}</p>
          {(reading.contextLabel || reading.notes) && <p>{[reading.contextLabel, reading.notes].filter(Boolean).join(': ')}</p>}
        </section>
      )) : <p>No entries recorded.</p>}
      <h2>Active medication and supplies</h2>
      {state.inventory.filter((item) => item.active).map((item) => (
        <section className="print-break-avoid" key={item.id}>
          <strong>{item.name}</strong>
          <p>{[item.dose, item.schedule, `${formatQuantity(assessInventoryItem(item).effectiveStock)} ${item.unit} in stock`].filter(Boolean).join(' · ')}</p>
        </section>
      ))}
    </article>, document.body
  );
}
