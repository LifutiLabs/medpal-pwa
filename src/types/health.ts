export type MedicationCategory =
  | 'Diabetes'
  | 'Blood Pressure'
  | 'Cholesterol'
  | 'Nerve Pain'
  | 'Other'
  | 'Supplies & Devices';

export type DoseTimeSlot = 'Morning' | 'Noon' | 'Evening' | 'As Needed';

export interface DoseScheduleItem {
  slotId: string;
  timeSlot: DoseTimeSlot;
  instruction: string;
  amount: number; // e.g., 0.5 for half a tablet, 1 for a whole tablet
}

export interface DailyScheduleConfig {
  morning: number;
  noon: number;
  evening: number;
}

export interface InventoryItem {
  id: string;
  pbId?: string;
  name: string;
  dose: string;
  schedule: string;
  category: MedicationCategory;
  purposeLabel: string;
  active: boolean;
  current: number;
  max: number;
  unit: string;
  dailyUsage: number; // Auto-derived from scheduleConfig (morning + noon + evening) or expected daily strip/lancet use
  scheduleConfig?: DailyScheduleConfig;
  isAsNeeded?: boolean;
  baselineStock?: number;
  baselineDate?: string; // YYYY-MM-DD (CAT)
  lastPurchaseDate?: string;
  lastPurchaseQty?: number;
  doses?: DoseScheduleItem[];
  /** Small JPEG data URL (resized on device) used to recognise the pack. */
  photo?: string;
}

export interface TrackedDevice {
  id: string;
  name: string;
  schedule: string;
  frequencyLabel: string;
  notes: string;
}

export type GlucoseContext = 'fasting' | 'post-meal';

export interface HealthReading {
  id: string;
  pbId?: string;
  timestamp: string; // YYYY-MM-DDTHH:mm in CAT (UTC+02:00)
  systolic?: number;
  diastolic?: number;
  glucoseMmol?: number;
  glucoseContext?: GlucoseContext;
  contextLabel: string;
  weightKg?: number;
  notes?: string;
}

export interface PurchaseRecord {
  id: string;
  pbId?: string;
  date: string; // YYYY-MM-DD (CAT)
  itemId: string;
  itemName: string;
  quantityAdded: number;
  unit: string;
  costZmw: number;
  source: string;
}

export interface ChatMessage {
  id: string;
  sender: 'assistant' | 'user';
  text: string;
  tone?: 'default' | 'success' | 'warning';
  timestampCat: string;
}

export interface ChatSessionArchive {
  id: string;
  archivedAtCat: string;
  title: string;
  messageCount: number;
  messages: ChatMessage[];
}

/** One entry in the medicine change log (who changed what, and when). */
export interface MedicationChange {
  id: string;
  pbId?: string;
  itemId: string;
  itemName: string;
  changedAt: string; // YYYY-MM-DDTHH:mm (CAT)
  changedBy: string;
  details: string[]; // e.g. ["Evening dose: 1 → ½"]
}

export type AppThemeId = 'teal' | 'dark';

export type UserRole = 'admin' | 'editor' | 'viewer';

export interface PendingSyncOperation {
  id: string;
  type: 'create_reading' | 'delete_reading' | 'create_purchase' | 'upsert_medication' | 'create_med_change' | 'save_settings';
  payload: unknown;
  /** upsert_medication only: the fields this change touched. Absent = whole record (new medicine). */
  fields?: string[];
  createdAt: string;
  /** Email of the signed-in person who made the change; only they upload it. */
  owner?: string;
}

export interface CareCompanionState {
  version: number;
  preferredName: string;
  patientName: string;
  clinicInfo: string;
  bpTarget: { systolic: number; diastolic: number };
  glucoseTargets: {
    fastingMin: number;
    fastingMax: number;
    postMealMin: number;
    postMealMax: number;
  };
  weightTargetKg?: number;
  spo2Min?: number;
  inventory: InventoryItem[];
  devices: TrackedDevice[];
  readings: HealthReading[];
  purchases: PurchaseRecord[];
  medChanges?: MedicationChange[];
  /** Shared by every phone (Caregiver admin → Setup). Default K. */
  currencySymbol?: string;
}
