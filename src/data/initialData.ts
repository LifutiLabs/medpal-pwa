import type { CareCompanionState } from '../types/health';

// Synthetic examples for the local demo, not a patient record or treatment plan.
export const INITIAL_CARE_DATA: CareCompanionState = {
  version: 2,
  preferredName: 'Alex',
  patientName: 'Alex (sample patient)',
  clinicInfo: 'City Clinic (sample)',
  bpTarget: { systolic: 130, diastolic: 80 },
  glucoseTargets: { fastingMin: 4, fastingMax: 7, postMealMin: 4, postMealMax: 8 },
  inventory: [],
  devices: [
    { id: 'glucose-meter', name: 'Glucose meter', schedule: 'As scheduled', frequencyLabel: 'As scheduled', notes: 'Measures blood glucose in mmol/L' },
    { id: 'bp-monitor', name: 'Blood pressure monitor', schedule: 'As scheduled', frequencyLabel: 'As scheduled', notes: 'Measures blood pressure in mmHg' },
  ],
  readings: [],
  purchases: [],
};

export const EMPTY_CARE_DATA: CareCompanionState = {
  ...INITIAL_CARE_DATA,
  preferredName: '',
  patientName: 'Care recipient',
  clinicInfo: '',
  inventory: [],
  devices: [],
  readings: [],
  purchases: [],
};
