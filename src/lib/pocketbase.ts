import PocketBase from 'pocketbase';
import { INITIAL_CARE_DATA } from '../data/initialData';
import {
  MedicationChange,
  CareCompanionState,
  GlucoseContext,
  HealthReading,
  InventoryItem,
  MedicationCategory,
  PurchaseRecord,
  UserRole,
} from '../types/health';

export const POCKETBASE_URL = import.meta.env.VITE_PB_URL || '';

const pb = new PocketBase(POCKETBASE_URL);
pb.autoCancellation(false);

/** The three collections MedPal Logger expects on the server, matching pb_schema.json exactly. */
export const REQUIRED_COLLECTIONS = ['medications', 'health_records', 'medication_purchases'] as const;

/** Thrown when one or more collections are missing on the server (PocketBase 404). */
export class PocketBaseSchemaError extends Error {
  missingCollections: string[];
  constructor(missing: string[]) {
    super(
      `These data collections aren't set up on the server yet: ${missing.join(
        ', '
      )}. Import pb_schema.json in the PocketBase admin to turn on sync.`
    );
    this.name = 'PocketBaseSchemaError';
    this.missingCollections = missing;
  }
}

function errStatus(err: unknown): number | undefined {
  return err && typeof err === 'object' && 'status' in err ? (err as { status?: number }).status : undefined;
}

function errMessage(err: unknown): string {
  if (!err || typeof err !== 'object') return '';
  const e = err as { message?: string; response?: { message?: string }; data?: { message?: string } };
  return `${e.response?.message ?? ''} ${e.data?.message ?? ''} ${e.message ?? ''}`;
}

/**
 * True only when a whole collection is missing ("Missing collection context.").
 * A 404 for a single record (e.g. one deleted in the dashboard) is NOT this.
 */
export function isCollectionMissingError(err: unknown): boolean {
  return errStatus(err) === 404 && /collection/i.test(errMessage(err));
}

/** A 404 for one record: it was already deleted on the server. */
export function isRecordGoneError(err: unknown): boolean {
  return errStatus(err) === 404 && !isCollectionMissingError(err);
}

/** The server refused the change itself (no permission, invalid data): retrying won't help. */
export function isRejectedError(err: unknown): boolean {
  const status = errStatus(err);
  return status === 400 || status === 403;
}

/** Server id of the record whose `field` equals `value`, or null if there isn't one. */
async function findIdByKey(collection: string, field: string, value: string): Promise<string | null> {
  try {
    const row = await pb.collection(collection).getFirstListItem(pb.filter(`${field} = {:value}`, { value }));
    return row.id;
  } catch (err) {
    if (isRecordGoneError(err)) return null;
    throw err; // network/server problem: let the queue retry later
  }
}

/**
 * Creates a record only if one with the same key isn't already there, so a retry
 * after a lost reply (common on mobile data) never makes a duplicate.
 */
async function createOnce(collection: string, keyField: string, payload: Record<string, unknown>): Promise<string> {
  const existing = await findIdByKey(collection, keyField, String(payload[keyField]));
  if (existing) return existing;
  const created = await pb.collection(collection).create(payload);
  return created.id;
}

/** Keeps the sign-in fresh so people aren't signed out after the token's lifetime. */
export async function refreshAuthIfNeeded(): Promise<void> {
  if (!POCKETBASE_URL || !pb.authStore.isValid || !navigator.onLine) return;
  try {
    await pb.collection('users').authRefresh();
  } catch (err) {
    // 401/403/404: the account was removed or blocked; sign out cleanly.
    const status = errStatus(err);
    if (status === 401 || status === 403 || status === 404) pb.authStore.clear();
  }
}

export function getPocketBase(): PocketBase {
  return pb;
}

export function getCareSession(): { email: string; role: UserRole; name: string } | null {
  const record = pb.authStore.record;
  if (!POCKETBASE_URL || !pb.authStore.isValid || record?.collectionName !== 'users' || record.verified !== true) return null;
  const role = record.role;
  if (role !== 'admin' && role !== 'editor' && role !== 'viewer') return null;
  const email = String(record.email ?? '');
  const name = typeof record.name === 'string' ? record.name.trim() : '';
  const username = typeof record.username === 'string' ? record.username.trim() : '';
  return { email, role, name: name || username || email.split('@')[0].trim() };
}

export async function loginWithPocketId() {
  if (!POCKETBASE_URL) throw new Error('Configure VITE_PB_URL to enable sign-in.');
  await pb.collection('users').authWithOAuth2({ provider: 'oidc' });
  const session = getCareSession();
  if (!session) {
    pb.authStore.clear();
    throw new Error('Use a verified Pocket ID account with an assigned MedPal Logger role.');
  }
  return session;
}

export function logoutPocketBase() {
  pb.authStore.clear();
}

function getAuthUserId(): string | undefined {
  return pb.authStore.record?.id;
}

function mapMedicationRecord(rec: Record<string, unknown>): InventoryItem {
  const key = String(rec.item_key || rec.id);
  const template = INITIAL_CARE_DATA.inventory.find((i) => i.id === key);
  const morning =
    typeof rec.dose_morning === 'number'
      ? rec.dose_morning
      : template?.scheduleConfig?.morning ?? 0;
  const noon =
    typeof rec.dose_noon === 'number'
      ? rec.dose_noon
      : template?.scheduleConfig?.noon ?? 0;
  const evening =
    typeof rec.dose_evening === 'number'
      ? rec.dose_evening
      : template?.scheduleConfig?.evening ?? 0;

  return {
    id: key,
    pbId: String(rec.id),
    name: String(rec.name || template?.name || key),
    dose: String(rec.dose ?? template?.dose ?? ''),
    schedule: String(rec.schedule ?? template?.schedule ?? ''),
    category: (rec.category as MedicationCategory) || template?.category || 'Diabetes',
    purposeLabel: String(rec.purpose_label ?? template?.purposeLabel ?? ''),
    active: typeof rec.active === 'boolean' ? rec.active : template?.active ?? true,
    current: typeof rec.current_stock === 'number' ? rec.current_stock : template?.current ?? 0,
    max: typeof rec.max_stock === 'number' ? rec.max_stock : template?.max ?? 30,
    unit: String(rec.unit ?? template?.unit ?? 'tablets'),
    dailyUsage:
      typeof rec.daily_usage === 'number'
        ? rec.daily_usage
        : template?.dailyUsage ?? morning + noon + evening,
    scheduleConfig: { morning, noon, evening },
    isAsNeeded: typeof rec.is_as_needed === 'boolean' ? rec.is_as_needed : template?.isAsNeeded,
    baselineStock:
      typeof rec.baseline_stock === 'number'
        ? rec.baseline_stock
        : typeof rec.current_stock === 'number'
        ? rec.current_stock
        : template?.current,
    baselineDate: rec.baseline_date ? String(rec.baseline_date) : undefined,
    lastPurchaseDate: rec.last_purchase_date ? String(rec.last_purchase_date) : undefined,
    lastPurchaseQty: typeof rec.last_purchase_qty === 'number' ? rec.last_purchase_qty : undefined,
    doses: template?.doses,
    photo: typeof rec.photo === 'string' && rec.photo ? rec.photo : undefined,
  };
}

function mapHealthRecord(rec: Record<string, unknown>): HealthReading {
  const ctx =
    rec.glucose_context === 'post-meal'
      ? 'post-meal'
      : rec.glucose_context === 'fasting'
      ? 'fasting'
      : undefined;
  return {
    id: String(rec.record_key || rec.id),
    pbId: String(rec.id),
    timestamp: String(rec.recorded_at || ''),
    systolic: typeof rec.systolic === 'number' && rec.systolic > 0 ? rec.systolic : undefined,
    diastolic: typeof rec.diastolic === 'number' && rec.diastolic > 0 ? rec.diastolic : undefined,
    glucoseMmol:
      typeof rec.glucose_mmol === 'number' && rec.glucose_mmol > 0 ? rec.glucose_mmol : undefined,
    glucoseContext: ctx as GlucoseContext | undefined,
    contextLabel: String(rec.context_label || ''),
    weightKg: typeof rec.weight_kg === 'number' && rec.weight_kg > 0 ? rec.weight_kg : undefined,
    notes: rec.notes ? String(rec.notes) : undefined,
  };
}

function mapPurchaseRecord(rec: Record<string, unknown>): PurchaseRecord {
  return {
    id: String(rec.purchase_key || rec.id),
    pbId: String(rec.id),
    date: String(rec.purchase_date || ''),
    itemId: String(rec.item_key || ''),
    itemName: String(rec.item_name || ''),
    quantityAdded: typeof rec.quantity_added === 'number' ? rec.quantity_added : 0,
    unit: String(rec.unit || 'tablets'),
    costZmw: typeof rec.cost_zmw === 'number' ? rec.cost_zmw : 0,
    source: String(rec.source || ''),
  };
}

export async function fetchAllFromPocketBase(): Promise<{
  inventory: InventoryItem[] | null;
  readings: HealthReading[] | null;
  purchases: PurchaseRecord[] | null;
}> {
  if (!getCareSession()) {
    return { inventory: null, readings: null, purchases: null };
  }

  const [medsRes, recordsRes, purchasesRes] = await Promise.allSettled([
    pb.collection('medications').getFullList({ sort: 'created' }),
    pb.collection('health_records').getFullList({ sort: '-recorded_at' }),
    pb.collection('medication_purchases').getFullList({ sort: '-purchase_date' }),
  ]);

  const missing: string[] = [];
  const unwrap = (
    res: PromiseSettledResult<unknown[]>,
    name: string
  ): Record<string, unknown>[] => {
    if (res.status === 'fulfilled') return res.value as Record<string, unknown>[];
    if (isCollectionMissingError(res.reason)) {
      missing.push(name);
      return [];
    }
    throw res.reason;
  };

  const medsRaw = unwrap(medsRes, 'medications');
  const recordsRaw = unwrap(recordsRes, 'health_records');
  const purchasesRaw = unwrap(purchasesRes, 'medication_purchases');

  if (missing.length > 0) {
    throw new PocketBaseSchemaError(missing);
  }

  return {
    inventory: medsRaw.map((r) => mapMedicationRecord(r)),
    readings: recordsRaw.map((r) => mapHealthRecord(r)),
    purchases: purchasesRaw.map((r) => mapPurchaseRecord(r)),
  };
}

function mapMedChange(rec: Record<string, unknown>): MedicationChange {
  let details: string[] = [];
  try {
    const parsed = typeof rec.details === 'string' ? JSON.parse(rec.details) : rec.details;
    if (Array.isArray(parsed)) details = parsed.map(String);
  } catch {
    details = [String(rec.details ?? '')];
  }
  return {
    id: String(rec.change_key || rec.id),
    pbId: String(rec.id),
    itemId: String(rec.item_key || ''),
    itemName: String(rec.item_name || ''),
    changedAt: String(rec.changed_at || ''),
    changedBy: String(rec.changed_by || ''),
    details,
  };
}

/** The change log is optional: an older server without the collection just returns null. */
export async function fetchMedChangesFromPocketBase(): Promise<MedicationChange[] | null> {
  if (!getCareSession()) return null;
  try {
    const rows = await pb.collection('medication_changes').getFullList({ sort: '-changed_at' });
    return rows.map((r) => mapMedChange(r as unknown as Record<string, unknown>));
  } catch {
    return null;
  }
}

export async function pushMedChangeToPocketBase(change: MedicationChange): Promise<string | undefined> {
  if (!getCareSession()) return undefined;
  const userId = getAuthUserId();
  return createOnce('medication_changes', 'change_key', {
    change_key: change.id,
    item_key: change.itemId,
    item_name: change.itemName,
    changed_at: change.changedAt,
    changed_by: change.changedBy,
    details: JSON.stringify(change.details),
    ...(userId ? { user: userId } : {}),
  });
}

export async function pushReadingToPocketBase(reading: HealthReading): Promise<string | undefined> {
  if (!getCareSession()) return undefined;
  const userId = getAuthUserId();

  return createOnce('health_records', 'record_key', {
    record_key: reading.id,
    recorded_at: reading.timestamp,
    systolic: reading.systolic ?? null,
    diastolic: reading.diastolic ?? null,
    glucose_mmol: reading.glucoseMmol ?? null,
    glucose_context: reading.glucoseContext ?? '',
    context_label: reading.contextLabel,
    weight_kg: reading.weightKg ?? null,
    notes: reading.notes ?? '',
    ...(userId ? { user: userId } : {}),
  });
}

export async function deleteReadingFromPocketBase(
  pbId?: string,
  recordKey?: string
): Promise<void> {
  if (!getCareSession()) return;
  if (pbId) {
    try {
      await pb.collection('health_records').delete(pbId);
    } catch (err) {
      if (!isRecordGoneError(err)) throw err; // already deleted on the server: nothing to do
    }
    return;
  }
  if (recordKey) {
    const id = await findIdByKey('health_records', 'record_key', recordKey); // network errors retry later
    if (!id) return; // already absent on the server
    try {
      await pb.collection('health_records').delete(id);
    } catch (err) {
      if (!isRecordGoneError(err)) throw err;
    }
  }
}

// App field → PocketBase field(s), so an edit uploads only what it changed.
const MED_FIELD_MAP: Record<string, string[]> = {
  name: ['name'],
  dose: ['dose'],
  schedule: ['schedule'],
  category: ['category'],
  purposeLabel: ['purpose_label'],
  active: ['active'],
  current: ['current_stock'],
  max: ['max_stock'],
  unit: ['unit'],
  dailyUsage: ['daily_usage'],
  scheduleConfig: ['dose_morning', 'dose_noon', 'dose_evening'],
  isAsNeeded: ['is_as_needed'],
  baselineStock: ['baseline_stock'],
  baselineDate: ['baseline_date'],
  lastPurchaseDate: ['last_purchase_date'],
  lastPurchaseQty: ['last_purchase_qty'],
  photo: ['photo'],
};

/**
 * Saves a medicine. With `fields`, an existing record gets only those fields, so
 * changes made elsewhere in the meantime (another phone, the PocketBase dashboard)
 * are not overwritten by this phone's older copy. New records are created whole.
 */
export async function upsertMedicationInPocketBase(item: InventoryItem, fields?: string[]): Promise<string | undefined> {
  if (!getCareSession()) return undefined;
  const userId = getAuthUserId();

  const payload = {
    item_key: item.id,
    name: item.name,
    dose: item.dose,
    schedule: item.schedule,
    category: item.category,
    purpose_label: item.purposeLabel,
    active: item.active,
    current_stock: item.current,
    max_stock: item.max,
    unit: item.unit,
    daily_usage: item.dailyUsage,
    dose_morning: item.scheduleConfig?.morning ?? 0,
    dose_noon: item.scheduleConfig?.noon ?? 0,
    dose_evening: item.scheduleConfig?.evening ?? 0,
    is_as_needed: !!item.isAsNeeded,
    baseline_stock: item.baselineStock ?? item.current,
    baseline_date: item.baselineDate ?? '',
    last_purchase_date: item.lastPurchaseDate ?? '',
    last_purchase_qty: item.lastPurchaseQty ?? 0,
    photo: item.photo ?? '',
    ...(userId ? { user: userId } : {}),
  };

  const patch: Record<string, unknown> = fields
    ? Object.fromEntries(
        fields.flatMap((f) => MED_FIELD_MAP[f] ?? []).map((k) => [k, (payload as Record<string, unknown>)[k]])
      )
    : payload;

  if (item.pbId) {
    try {
      await pb.collection('medications').update(item.pbId, patch);
      return item.pbId;
    } catch (err) {
      // Deleted on the server (e.g. in the dashboard): fall through and match by key or re-create.
      if (!isRecordGoneError(err)) throw err;
    }
  }

  // Only create when the server says there's no such medicine; any other error retries later.
  const existingId = await findIdByKey('medications', 'item_key', item.id);
  if (existingId) {
    await pb.collection('medications').update(existingId, patch);
    return existingId;
  }
  const created = await pb.collection('medications').create(payload);
  return created.id;
}

export async function pushPurchaseToPocketBase(purchase: PurchaseRecord): Promise<string | undefined> {
  if (!getCareSession()) return undefined;
  const userId = getAuthUserId();

  return createOnce('medication_purchases', 'purchase_key', {
    purchase_key: purchase.id,
    purchase_date: purchase.date,
    item_key: purchase.itemId,
    item_name: purchase.itemName,
    quantity_added: purchase.quantityAdded,
    unit: purchase.unit,
    cost_zmw: purchase.costZmw,
    source: purchase.source,
    ...(userId ? { user: userId } : {}),
  });
}

export async function seedInitialDataToPocketBase(state: CareCompanionState): Promise<{
  medsSeeded: number;
  recordsSeeded: number;
  purchasesSeeded: number;
}> {
  if (!getCareSession()) {
    throw new Error('Please sign in before seeding PocketBase.');
  }
  const userId = getAuthUserId();

  let medsSeeded = 0;
  let recordsSeeded = 0;
  let purchasesSeeded = 0;

  const existingMeds = await pb.collection('medications').getList(1, 1);
  if (existingMeds.totalItems === 0) {
    for (const item of state.inventory) {
      await pb.collection('medications').create({
        item_key: item.id,
        name: item.name,
        dose: item.dose,
        schedule: item.schedule,
        category: item.category,
        purpose_label: item.purposeLabel,
        active: item.active,
        current_stock: item.current,
        max_stock: item.max,
        unit: item.unit,
        daily_usage: item.dailyUsage,
        dose_morning: item.scheduleConfig?.morning ?? 0,
        dose_noon: item.scheduleConfig?.noon ?? 0,
        dose_evening: item.scheduleConfig?.evening ?? 0,
        is_as_needed: !!item.isAsNeeded,
        baseline_stock: item.baselineStock ?? item.current,
        baseline_date: item.baselineDate ?? '',
        last_purchase_date: item.lastPurchaseDate ?? '',
        last_purchase_qty: item.lastPurchaseQty ?? 0,
        ...(userId ? { user: userId } : {}),
      });
      medsSeeded++;
    }
  }

  const existingRecords = await pb.collection('health_records').getList(1, 1);
  if (existingRecords.totalItems === 0) {
    for (const r of state.readings) {
      await pb.collection('health_records').create({
        record_key: r.id,
        recorded_at: r.timestamp,
        systolic: r.systolic ?? null,
        diastolic: r.diastolic ?? null,
        glucose_mmol: r.glucoseMmol ?? null,
        glucose_context: r.glucoseContext ?? '',
        context_label: r.contextLabel,
        weight_kg: r.weightKg ?? null,
        notes: r.notes ?? '',
        ...(userId ? { user: userId } : {}),
      });
      recordsSeeded++;
    }
  }

  const existingPurchases = await pb.collection('medication_purchases').getList(1, 1);
  if (existingPurchases.totalItems === 0) {
    for (const p of state.purchases) {
      await pb.collection('medication_purchases').create({
        purchase_key: p.id,
        purchase_date: p.date,
        item_key: p.itemId,
        item_name: p.itemName,
        quantity_added: p.quantityAdded,
        unit: p.unit,
        cost_zmw: p.costZmw,
        source: p.source,
        ...(userId ? { user: userId } : {}),
      });
      purchasesSeeded++;
    }
  }

  return { medsSeeded, recordsSeeded, purchasesSeeded };
}

// --- Temporary edit access for viewers (app_settings.viewer_edit_until) ---

let viewerEditUntilMs = 0;

/** True while an admin has temporarily allowed viewers to log entries. */
export function viewerCanEditNow(): boolean {
  return viewerEditUntilMs > Date.now();
}

/** Care settings shared by every phone (Caregiver admin → Setup). */
export interface SharedSettings {
  /** Doctor's targets: saved together, applied only when all four are present. */
  bpSystolic?: number;
  bpDiastolic?: number;
  fastingMax?: number;
  postMealMax?: number;
  weightGoal?: number;
  patientName?: string;
  clinicInfo?: string;
  currencySymbol?: string;
}

/**
 * Reads the single app_settings row: temporary viewer access and the shared care
 * settings. `shared` is null until an admin has saved targets (or on older servers).
 */
export async function fetchAppSettings(): Promise<{ viewerEditUntil: string | null; shared: SharedSettings | null }> {
  if (!getCareSession()) return { viewerEditUntil: null, shared: null };
  try {
    const rows = await pb.collection('app_settings').getList(1, 1, { sort: '-updated' });
    const r = (rows.items[0] as Record<string, unknown> | undefined) ?? {};
    const until = String(r.viewer_edit_until || '');
    viewerEditUntilMs = until ? Date.parse(until.replace(' ', 'T')) || 0 : 0;
    const n = (k: string) => (typeof r[k] === 'number' && (r[k] as number) > 0 ? (r[k] as number) : undefined);
    const shared: SharedSettings | null = rows.items[0]
      ? {
          bpSystolic: n('bp_systolic'),
          bpDiastolic: n('bp_diastolic'),
          fastingMax: n('fasting_max'),
          postMealMax: n('post_meal_max'),
          weightGoal: n('weight_goal'),
          patientName: typeof r.patient_name === 'string' ? r.patient_name : undefined,
          clinicInfo: typeof r.clinic_info === 'string' ? r.clinic_info : undefined,
          // Empty means "not set yet" (keep the default K).
          currencySymbol: typeof r.currency_symbol === 'string' && r.currency_symbol.trim() ? r.currency_symbol : undefined,
        }
      : null;
    return { viewerEditUntil: until || null, shared };
  } catch {
    viewerEditUntilMs = 0;
    return { viewerEditUntil: null, shared: null };
  }
}

/** Reads the shared setting; quietly returns null on older servers without the collection. */
export async function fetchViewerEditUntil(): Promise<string | null> {
  return (await fetchAppSettings()).viewerEditUntil;
}

/** Admin only (enforced by the collection rules). */
export async function saveSharedSettings(settings: SharedSettings): Promise<void> {
  // Only the settings passed in are written, so saving one never resets another.
  const payload: Record<string, unknown> = { updated_by: getCareSession()?.name ?? '' };
  if (settings.bpSystolic !== undefined) {
    payload.bp_systolic = settings.bpSystolic;
    payload.bp_diastolic = settings.bpDiastolic;
    payload.fasting_max = settings.fastingMax;
    payload.post_meal_max = settings.postMealMax;
    payload.weight_goal = settings.weightGoal ?? 0;
  }
  if (settings.patientName !== undefined) payload.patient_name = settings.patientName;
  if (settings.clinicInfo !== undefined) payload.clinic_info = settings.clinicInfo;
  if (settings.currencySymbol !== undefined) payload.currency_symbol = settings.currencySymbol;
  const rows = await pb.collection('app_settings').getList(1, 1, { sort: '-updated' });
  if (rows.items[0]) await pb.collection('app_settings').update(rows.items[0].id, payload);
  else await pb.collection('app_settings').create(payload);
}

/** Admin only (enforced by the collection rules). Pass null to switch access off. */
export async function saveViewerEditUntil(until: Date | null): Promise<string | null> {
  const value = until ? until.toISOString().replace('T', ' ') : '';
  const payload = { viewer_edit_until: value, updated_by: getCareSession()?.name ?? '' };
  const rows = await pb.collection('app_settings').getList(1, 1, { sort: '-updated' });
  if (rows.items[0]) await pb.collection('app_settings').update(rows.items[0].id, payload);
  else await pb.collection('app_settings').create(payload);
  viewerEditUntilMs = until ? until.getTime() : 0;
  return value || null;
}

/**
 * Live updates: calls onChange whenever any MedPal record is created, edited or
 * deleted on the server (including edits made directly in the PocketBase dashboard).
 * Returns a function that stops listening. Fails quietly if realtime is unavailable.
 */
export function subscribeToCareChanges(onChange: () => void): () => void {
  if (!POCKETBASE_URL || !getCareSession()) return () => {};
  const names = ['medications', 'health_records', 'medication_purchases', 'medication_changes', 'app_settings'];
  const stops: Array<() => Promise<void>> = [];
  let closed = false;
  for (const name of names) {
    pb.collection(name)
      .subscribe('*', () => onChange())
      .then((stop) => {
        if (closed) void stop().catch(() => {});
        else stops.push(stop);
      })
      .catch(() => {
        // Collection missing or realtime blocked: the focus/interval refresh still covers it.
      });
  }
  return () => {
    closed = true;
    for (const stop of stops) void stop().catch(() => {});
  };
}
