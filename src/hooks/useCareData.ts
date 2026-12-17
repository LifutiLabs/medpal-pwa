import { useCallback, useMemo, useEffect, useRef, useState } from 'react';
import { EMPTY_CARE_DATA, INITIAL_CARE_DATA as SAMPLE_CARE_DATA } from '../data/initialData';
import { buildDemoData } from '../data/demoData';
import { getCurrencySymbol, setCurrencySymbol } from '../utils/currency';
import {
  POCKETBASE_URL,
  PocketBaseSchemaError,
  deleteReadingFromPocketBase,
  fetchAllFromPocketBase,
  getPocketBase,
  getCareSession,
  isCollectionMissingError,
  loginWithPocketId,
  logoutPocketBase,
  pushPurchaseToPocketBase,
  pushMedChangeToPocketBase,
  fetchMedChangesFromPocketBase,
  pushReadingToPocketBase,
  seedInitialDataToPocketBase,
  upsertMedicationInPocketBase,
  subscribeToCareChanges,
  
  viewerCanEditNow,
  fetchAppSettings,
  isRejectedError,
  refreshAuthIfNeeded,
  saveSharedSettings,
  type SharedSettings,
} from '../lib/pocketbase';
import {
  AppThemeId,
  CareCompanionState,
  ChatMessage,
  ChatSessionArchive,
  DailyScheduleConfig,
  GlucoseContext,
  HealthReading,
  InventoryItem,
  MedicationCategory,
  PendingSyncOperation,
  PurchaseRecord,
  MedicationChange,
} from '../types/health';
import {
  isGlucoseSupply,
  daysBetweenDates,
  formatScheduleSummary,
  getCatNowInfo,
  getEffectiveRemainingStock,
  getTodayDateKey,
} from '../utils/clinical';

const INITIAL_CARE_DATA = POCKETBASE_URL ? EMPTY_CARE_DATA : SAMPLE_CARE_DATA;
const workspaceKey = POCKETBASE_URL || 'demo';
const STORAGE_KEY = `carecompanion:${workspaceKey}:state`;
const SYNC_QUEUE_KEY = `carecompanion:${workspaceKey}:queue`;
const CHAT_ARCHIVE_KEY = `carecompanion:${workspaceKey}:history`;
const ACTIVE_CHAT_KEY = `carecompanion:${workspaceKey}:chat`;
const THEME_STORAGE_KEY = 'carecompanion_theme_v1';
const DEMO_DATA_KEY = `carecompanion:${workspaceKey}:demo-data`;

function normalizeInitialInventory(items: InventoryItem[]): InventoryItem[] {
  const today = getTodayDateKey();
  return items.map((item) => ({
    ...item,
    active: item.active !== undefined ? item.active : true,
    baselineStock: item.baselineStock ?? item.current,
    baselineDate: item.baselineDate ?? today,
  }));
}

function loadInitialState(): CareCompanionState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        ...INITIAL_CARE_DATA,
        inventory: normalizeInitialInventory(INITIAL_CARE_DATA.inventory),
      };
    }
    const parsed = JSON.parse(raw) as Partial<CareCompanionState>;
    if (
      !Array.isArray(parsed.inventory) ||
      !Array.isArray(parsed.readings) ||
      !Array.isArray(parsed.purchases)
    ) {
      return {
        ...INITIAL_CARE_DATA,
        inventory: normalizeInitialInventory(INITIAL_CARE_DATA.inventory),
      };
    }
    return {
      ...INITIAL_CARE_DATA,
      ...parsed,
      preferredName: parsed.preferredName || INITIAL_CARE_DATA.preferredName,
      inventory: normalizeInitialInventory(parsed.inventory),
    };
  } catch {
    return {
      ...INITIAL_CARE_DATA,
      inventory: normalizeInitialInventory(INITIAL_CARE_DATA.inventory),
    };
  }
}

function loadSyncQueue(): PendingSyncOperation[] {
  try {
    const raw = window.localStorage.getItem(SYNC_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadChatArchives(): ChatSessionArchive[] {
  try {
    const raw = window.localStorage.getItem(CHAT_ARCHIVE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadActiveChat(): ChatMessage[] {
  try {
    const raw = window.localStorage.getItem(ACTIVE_CHAT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadTheme(): AppThemeId {
  try {
    const val = window.localStorage.getItem(THEME_STORAGE_KEY);
    // Only Light (teal) and Dark remain; older Blue/Plum choices fall back to Light.
    return val === 'dark' ? 'dark' : 'teal';
  } catch {
    return 'teal';
  }
}

export interface NewReadingInput {
  timestamp: string;
  systolic?: number;
  diastolic?: number;
  glucoseMmol?: number;
  glucoseContext?: GlucoseContext;
  contextLabel: string;
  weightKg?: number;
  notes?: string;
  deductSupplies: boolean;
}

export interface NewPurchaseInput {
  itemId: string;
  quantity: number;
  costZmw: number;
  date: string;
  source: string;
}

export interface MedicationScheduleUpdate {
  itemId: string;
  active: boolean;
  name: string;
  dose: string;
  category: MedicationCategory;
  isAsNeeded: boolean;
  scheduleConfig: DailyScheduleConfig;
  scheduleText?: string;
  unit?: string;
  purposeLabel?: string;
  /** undefined keeps the current photo, '' removes it. */
  photo?: string;
}

export interface NewMedicationInput {
  name: string;
  dose: string;
  category: MedicationCategory;
  unit: string;
  initialStock: number;
  isAsNeeded: boolean;
  scheduleConfig: DailyScheduleConfig;
  scheduleText?: string;
  purposeLabel?: string;
  photo?: string;
  active?: boolean;
}

function amountText(n: number): string {
  const whole = Math.floor(n);
  if (Math.abs(n - whole - 0.5) < 0.01) return whole === 0 ? '½' : `${whole}½`;
  return String(Math.round(n * 100) / 100);
}

/** Plain-language list of what changed between two versions of a medicine. */
function describeMedicationChanges(before: InventoryItem, after: InventoryItem): string[] {
  const out: string[] = [];
  const same = (a: unknown, b: unknown) => String(a ?? '') === String(b ?? '');
  if (!same(before.name, after.name)) out.push(`Name: ${before.name} → ${after.name}`);
  if (!same(before.dose, after.dose)) out.push(`Strength: ${before.dose || '—'} → ${after.dose || '—'}`);
  if (before.active !== after.active) out.push(after.active ? 'Started taking again' : 'Stopped taking');
  if (!!before.isAsNeeded !== !!after.isAsNeeded) out.push(after.isAsNeeded ? 'Now only when needed' : 'Now on a daily schedule');
  (['morning', 'noon', 'evening'] as const).forEach((slot) => {
    const a = before.scheduleConfig?.[slot] ?? 0;
    const b = after.scheduleConfig?.[slot] ?? 0;
    if (a !== b && !after.isAsNeeded) {
      const label = slot[0].toUpperCase() + slot.slice(1);
      out.push(`${label} dose: ${amountText(a)} → ${amountText(b)} ${after.unit}`);
    }
  });
  if (!same(before.category, after.category)) out.push(`For: ${before.category} → ${after.category}`);
  if (!same(before.unit, after.unit)) out.push(`Comes as: ${before.unit} → ${after.unit}`);
  if (!same(before.schedule, after.schedule) && !after.schedule.includes('/day')) out.push(`Instructions: ${after.schedule || '—'}`);
  if (!same(before.photo, after.photo)) out.push(after.photo ? (before.photo ? 'Photo changed' : 'Photo added') : 'Photo removed');
  return out;
}

const STOCK_FIELDS = ['current', 'max', 'baselineStock', 'baselineDate', 'lastPurchaseDate', 'lastPurchaseQty'];

/** Which InventoryItem fields differ (used so uploads only send what changed). */
function changedFields(before: InventoryItem, after: InventoryItem): string[] {
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  return [...keys].filter(
    (k) => k !== 'pbId' && JSON.stringify((before as unknown as Record<string, unknown>)[k]) !== JSON.stringify((after as unknown as Record<string, unknown>)[k])
  );
}

/**
 * Lays this phone's not-yet-uploaded changes over a fresh server copy, so pulling
 * while entries are waiting (offline, no permission yet) never hides or undoes them.
 */
function overlayPending(
  remote: { inventory: InventoryItem[]; readings: HealthReading[]; purchases: PurchaseRecord[]; medChanges: MedicationChange[] },
  local: CareCompanionState,
  queue: PendingSyncOperation[]
): { inventory: InventoryItem[]; readings: HealthReading[]; purchases: PurchaseRecord[]; medChanges: MedicationChange[] } {
  if (queue.length === 0) return remote;
  let { inventory, readings, purchases, medChanges } = remote;
  for (const op of queue) {
    if (op.type === 'create_reading') {
      const r = op.payload as HealthReading;
      if (!readings.some((x) => x.id === r.id)) readings = [r, ...readings];
    } else if (op.type === 'delete_reading') {
      const { pbId, recordKey } = op.payload as { pbId?: string; recordKey?: string };
      readings = readings.filter((x) => !(pbId && x.pbId === pbId) && x.id !== recordKey);
    } else if (op.type === 'create_purchase') {
      const p = op.payload as PurchaseRecord;
      if (!purchases.some((x) => x.id === p.id)) purchases = [p, ...purchases];
    } else if (op.type === 'create_med_change') {
      const c = op.payload as MedicationChange;
      if (!medChanges.some((x) => x.id === c.id)) medChanges = [c, ...medChanges];
    } else if (op.type === 'upsert_medication') {
      const queued = op.payload as InventoryItem;
      const mine = local.inventory.find((x) => x.id === queued.id) ?? queued;
      const idx = inventory.findIndex((x) => x.id === queued.id);
      if (idx === -1) {
        inventory = [...inventory, mine];
      } else {
        const server = inventory[idx];
        const merged: InventoryItem = op.fields
          ? { ...server, ...Object.fromEntries(op.fields.map((f) => [f, (mine as unknown as Record<string, unknown>)[f]])) }
          : { ...mine, pbId: server.pbId ?? mine.pbId };
        inventory = inventory.map((x, i) => (i === idx ? merged : x));
      }
    }
  }
  return {
    inventory,
    readings: [...readings].sort((a, b) => b.timestamp.localeCompare(a.timestamp)),
    purchases: [...purchases].sort((a, b) => b.date.localeCompare(a.date)),
    medChanges,
  };
}

export function useCareData() {
  const [state, setState] = useState<CareCompanionState>(loadInitialState);
  // Latest state, also updated immediately by our own changes (see applyChange).
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);
  const [syncQueue, setSyncQueue] = useState<PendingSyncOperation[]>(loadSyncQueue);
  const [chatArchives, setChatArchives] = useState<ChatSessionArchive[]>(loadChatArchives);
  const [activeChat, setActiveChat] = useState<ChatMessage[]>(loadActiveChat);
  const [theme, setTheme] = useState<AppThemeId>(loadTheme);
  // Sample data (from the original tracker) shown as a read-only overlay; never synced.
  const [demoDataEnabled, setDemoDataEnabled] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem(DEMO_DATA_KEY);
      return saved === null ? !POCKETBASE_URL : saved === 'on';
    } catch {
      return false;
    }
  });
  const [session, setSession] = useState(getCareSession);
  const isAuthenticated = session !== null;
  const userRole = session?.role ?? null;
  // Sample data is for admins (and the no-server demo) only; patients always see real data.
  const sampleAllowed = userRole === 'admin' || !POCKETBASE_URL;
  const demoData = useMemo(() => (demoDataEnabled && sampleAllowed ? buildDemoData() : null), [demoDataEnabled, sampleAllowed]);
  // Temporary edit access for viewers, granted by an admin (app_settings.viewer_edit_until).
  const [viewerEditUntil, setViewerEditUntil] = useState<string | null>(null);
  const retryAfterRef = useRef(0);
  const [retryTick, setRetryTick] = useState(0);
  const [, setClockTick] = useState(0);
  useEffect(() => {
    if (!viewerEditUntil) return;
    const ms = Date.parse(viewerEditUntil.replace(' ', 'T')) - Date.now();
    if (ms <= 0) return;
    // Re-render when the window closes so the shortcuts disappear on time.
    const t = window.setTimeout(() => setClockTick((n) => n + 1), Math.min(ms + 500, 2_147_000_000));
    return () => window.clearTimeout(t);
  }, [viewerEditUntil]);
  const canLog = userRole === 'admin' || userRole === 'editor' || (userRole === 'viewer' && viewerCanEditNow()) || !POCKETBASE_URL;
  const userDisplayName = session?.name ?? '';
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [collectionsMissing, setCollectionsMissing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const isFlushingRef = useRef(false);
  // Once the server is known to be missing its collections, stop retrying on every
  // focus/online tick so we don't flood the console or spin silently.
  const schemaMissingRef = useRef(false);
  const pendingRef = useRef(syncQueue.length);
  const syncQueueRef = useRef(syncQueue);
  const writeRevision = useRef(0);
  const refreshId = useRef(0);

  // Persist local state
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      setSyncError('This phone is out of storage space, so new entries may not be kept if the app closes. Tap Refresh while online to upload them, or free up space on the phone.');
    }
  }, [state]);

  useEffect(() => {
    pendingRef.current = syncQueue.length;
    syncQueueRef.current = syncQueue;
    try {
      window.localStorage.setItem(SYNC_QUEUE_KEY, JSON.stringify(syncQueue));
    } catch {
      setSyncError('This phone is out of storage space, so new entries may not be kept if the app closes. Tap Refresh while online to upload them, or free up space on the phone.');
    }
  }, [syncQueue]);

  useEffect(() => {
    try {
      window.localStorage.setItem(CHAT_ARCHIVE_KEY, JSON.stringify(chatArchives));
    } catch {
      // ignore
    }
  }, [chatArchives]);

  useEffect(() => {
    try {
      window.localStorage.setItem(ACTIVE_CHAT_KEY, JSON.stringify(activeChat));
    } catch {
      // ignore
    }
  }, [activeChat]);

  useEffect(() => {
    try {
      window.localStorage.setItem(DEMO_DATA_KEY, demoDataEnabled ? 'on' : 'off');
    } catch {
      // ignore
    }
  }, [demoDataEnabled]);

  useEffect(() => {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore
    }
    document.documentElement.setAttribute('data-theme', theme);
    // Phone status bar / installed-app title bar follows the theme too.
    const primary = getComputedStyle(document.documentElement).getPropertyValue('--color-app-bar').trim();
    if (primary) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', primary);
  }, [theme]);

  const enqueueSync = useCallback((op: Omit<PendingSyncOperation, 'id' | 'createdAt'>) => {
    if (!POCKETBASE_URL) return; // offline demo: nothing to upload to
    if (op.type === 'upsert_medication' && op.fields && !op.fields.includes('photo')) {
      // Photos are large; keep them out of the stored queue unless the photo changed.
      op = { ...op, payload: { ...(op.payload as InventoryItem), photo: undefined } };
    }
    writeRevision.current += 1;
    pendingRef.current += 1;
    setSyncQueue((prev) => [
      ...prev,
      {
        ...op,
        id: `sync-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        owner: getCareSession()?.email,
        createdAt: getCatNowInfo().isoLocal,
      },
    ]);
  }, []);

  const logMedicationChange = useCallback(
    (item: Pick<InventoryItem, 'id' | 'name'>, details: string[]) => {
      if (details.length === 0) return;
      const change: MedicationChange = {
        id: `mc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        itemId: item.id,
        itemName: item.name,
        changedAt: getCatNowInfo().isoLocal,
        changedBy: getCareSession()?.name || 'This device',
        details,
      };
      setState((prev) => ({ ...prev, medChanges: [change, ...(prev.medChanges ?? [])] }));
      enqueueSync({ type: 'create_med_change', payload: change });
    },
    [enqueueSync]
  );

  const syncFromPocketBase = useCallback(async (force = false) => {
    const account = getCareSession();
    if (!account || !navigator.onLine || isFlushingRef.current) return;
    // Skip automatic retries once collections are known to be missing; a manual
    // "Sync now" passes force=true to try again (e.g. after importing the schema).
    if (schemaMissingRef.current && !force) return;
    if (force) schemaMissingRef.current = false;
    const id = ++refreshId.current;
    const revision = writeRevision.current;
    setIsSyncing(true);
    setSyncError(null);
    try {
      const [remote, medChanges, settings] = await Promise.all([
        fetchAllFromPocketBase(),
        fetchMedChangesFromPocketBase(),
        fetchAppSettings(),
      ]);
      if (id !== refreshId.current || getCareSession()?.email !== account.email) return;
      setViewerEditUntil(settings.viewerEditUntil);
      if (!remote.inventory || !remote.readings || !remote.purchases) return;
      // Checked after every request has finished, so an entry made meanwhile is never overwritten.
      if (!isFlushingRef.current && writeRevision.current === revision) {
        const inventory = normalizeInitialInventory(remote.inventory);
        const queue = syncQueueRef.current;
        // A settings change still waiting to upload wins over the server's older copy.
        const shared = queue.some((op) => op.type === 'save_settings') ? null : settings.shared;
        const currencySymbol = shared?.currencySymbol ? setCurrencySymbol(shared.currencySymbol) : undefined;
        setState((prev) => ({
          ...prev,
          // Server copy, with this phone's not-yet-uploaded changes kept on top.
          ...overlayPending(
            { inventory, readings: remote.readings!, purchases: remote.purchases!, medChanges: medChanges ?? prev.medChanges ?? [] },
            prev,
            queue
          ),
          // Targets and patient details come from the server, the same on every phone.
          ...(shared && shared.bpSystolic && shared.bpDiastolic && shared.fastingMax && shared.postMealMax
            ? {
                bpTarget: { systolic: shared.bpSystolic, diastolic: shared.bpDiastolic },
                glucoseTargets: { ...prev.glucoseTargets, fastingMax: shared.fastingMax, postMealMax: shared.postMealMax },
                weightTargetKg: shared.weightGoal,
              }
            : {}),
          ...(shared?.patientName ? { patientName: shared.patientName } : {}),
          ...(shared?.clinicInfo !== undefined ? { clinicInfo: shared.clinicInfo } : {}),
          ...(currencySymbol ? { currencySymbol } : {}),
        }));
        setLastSyncedAt(new Date().toISOString());
        setCollectionsMissing(false);
        schemaMissingRef.current = false;
      }
    } catch (err) {
      if (id === refreshId.current) {
        if (err instanceof PocketBaseSchemaError) {
          schemaMissingRef.current = true;
          setCollectionsMissing(true);
        }
        setSyncError(err instanceof Error ? err.message : 'Unable to reach PocketBase right now.');
      }
    } finally {
      if (id === refreshId.current && !isFlushingRef.current) setIsSyncing(false);
    }
  }, []);

  const flushSyncQueue = useCallback(async (manual = false) => {
    const role = getCareSession()?.role;
    // After a failure, wait before retrying automatically (no tight retry loop).
    if (!manual && Date.now() < retryAfterRef.current) return;
    if (isFlushingRef.current || !role || !navigator.onLine) return;
    if (syncQueue.length === 0) return;
    if (role === 'viewer' && !viewerCanEditNow()) {
      // The access window lives on the server: read it again before giving up.
      const settings = await fetchAppSettings();
      setViewerEditUntil(settings.viewerEditUntil);
      if (!viewerCanEditNow()) {
        setSyncError('Some entries are waiting to upload. A caregiver needs to turn on “Let viewers log entries” for them to be saved.');
        return;
      }
    }

    isFlushingRef.current = true;
    setIsSyncing(true);
    setSyncError(null);

    const remaining: PendingSyncOperation[] = [];
    let failed = false;
    let refused = 0;

    for (const op of syncQueue) {
      // Another person's waiting change (shared phone): keep it for when they sign in again.
      if (failed || getCareSession()?.role !== role || (op.owner && op.owner !== getCareSession()?.email)) {
        remaining.push(op);
        continue;
      }
      if ((op.type === 'delete_reading' || op.type === 'save_settings') && role !== 'admin') {
        refused += 1; // only admins may do this; the server would refuse it forever
        continue;
      }
      try {
        if (op.type === 'create_reading') {
          const r = op.payload as HealthReading;
          const pbId = await pushReadingToPocketBase(r);
          if (pbId) {
            setState((prev) => ({
              ...prev,
              readings: prev.readings.map((x) => (x.id === r.id ? { ...x, pbId } : x)),
            }));
          }
        } else if (op.type === 'delete_reading') {
          const { pbId, recordKey } = op.payload as { pbId?: string; recordKey?: string };
          await deleteReadingFromPocketBase(pbId, recordKey);
        } else if (op.type === 'create_purchase') {
          const p = op.payload as PurchaseRecord;
          const pbId = await pushPurchaseToPocketBase(p);
          if (pbId) {
            setState((prev) => ({
              ...prev,
              purchases: prev.purchases.map((x) => (x.id === p.id ? { ...x, pbId } : x)),
            }));
          }
        } else if (op.type === 'create_med_change') {
          const c = op.payload as MedicationChange;
          const pbId = await pushMedChangeToPocketBase(c);
          if (pbId) {
            setState((prev) => ({
              ...prev,
              medChanges: (prev.medChanges ?? []).map((x) => (x.id === c.id ? { ...x, pbId } : x)),
            }));
          }
        } else if (op.type === 'save_settings') {
          await saveSharedSettings(op.payload as SharedSettings);
        } else if (op.type === 'upsert_medication') {
          const item = op.payload as InventoryItem;
          const pbId = await upsertMedicationInPocketBase(item, op.fields);
          if (pbId) {
            setState((prev) => ({
              ...prev,
              inventory: prev.inventory.map((x) => (x.id === item.id ? { ...x, pbId } : x)),
            }));
          }
        }
      } catch (err) {
        if (isRejectedError(err) && !isCollectionMissingError(err)) {
          // No permission or invalid data: retrying won't help, and it would block everything after it.
          refused += 1;
          continue;
        }
        failed = true;
        remaining.push(op);
        retryAfterRef.current = Date.now() + 30_000;
        window.setTimeout(() => setRetryTick((n) => n + 1), 30_500);
        if (err instanceof PocketBaseSchemaError || isCollectionMissingError(err)) {
          schemaMissingRef.current = true;
          setCollectionsMissing(true);
          setSyncError(
            "MedPal's data collections aren't set up on the server yet. Import pb_schema.json in the PocketBase admin to turn on sync. Your entries are saved on this device in the meantime."
          );
        } else {
          setSyncError(err instanceof Error ? err.message : 'Offline sync paused.');
        }
      }
    }

    const processed = new Set(syncQueue.map((op) => op.id));
    setSyncQueue((current) => [...remaining, ...current.filter((op) => !processed.has(op.id))]);
    pendingRef.current += remaining.length - syncQueue.length;
    if (!failed) retryAfterRef.current = 0;
    if (refused > 0) {
      setSyncError(
        refused === 1
          ? 'One change could not be saved because the server refused it (no permission). It has been removed from this device.'
          : `${refused} changes could not be saved because the server refused them (no permission). They have been removed from this device.`
      );
    }
    setIsSyncing(false);
    isFlushingRef.current = false;
    if (pendingRef.current === 0) void syncFromPocketBase(true);
  }, [syncQueue, syncFromPocketBase]);

  // Auto-flush queue when online or authenticated
  useEffect(() => {
    const handleOnline = () => {
      if (pendingRef.current > 0) void flushSyncQueue();
      void syncFromPocketBase();
    };
    window.addEventListener('online', handleOnline);
    if (navigator.onLine && isAuthenticated && syncQueue.length > 0) {
      void flushSyncQueue();
    }
    return () => {
      window.removeEventListener('online', handleOnline);
    };
  }, [isAuthenticated, syncQueue.length, flushSyncQueue, syncFromPocketBase, retryTick]);

  useEffect(() => {
    const pb = getPocketBase();
    const updateSession = () => {
      // A fresh session should retry the server even if a previous one found no collections.
      schemaMissingRef.current = false;
      setCollectionsMissing(false);
      setSession(getCareSession());
    };
    const unsubscribe = pb.authStore.onChange(updateSession, true);
    window.addEventListener('focus', updateSession);
    let lastAuthRefresh = 0;
    const keepSignedIn = () => {
      if (document.visibilityState !== 'visible' || Date.now() - lastAuthRefresh < 3_600_000) return;
      lastAuthRefresh = Date.now();
      void refreshAuthIfNeeded();
    };
    keepSignedIn();
    document.addEventListener('visibilitychange', keepSignedIn);
    if (getCareSession() && navigator.onLine) void syncFromPocketBase();
    return () => {
      unsubscribe();
      window.removeEventListener('focus', updateSession);
      document.removeEventListener('visibilitychange', keepSignedIn);
    };
  }, [syncFromPocketBase]);

  // Keep every device up to date: realtime events from PocketBase (including
  // edits/deletes made directly in the dashboard), plus a refresh whenever the
  // app comes back to the screen and a gentle 2-minute fallback while it is open.
  useEffect(() => {
    if (!isAuthenticated) return;
    let timer: number | undefined;
    const refreshSoon = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (navigator.onLine) void syncFromPocketBase();
      }, 600);
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') refreshSoon();
    };
    const stopLive = subscribeToCareChanges(refreshSoon);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', refreshSoon);
    const poll = window.setInterval(() => {
      if (document.visibilityState === 'visible') refreshSoon();
    }, 120_000);
    return () => {
      stopLive();
      window.clearTimeout(timer);
      window.clearInterval(poll);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', refreshSoon);
    };
  }, [isAuthenticated, syncFromPocketBase]);

  const login = useCallback(async () => {
    setSyncError(null);
    schemaMissingRef.current = false;
    setCollectionsMissing(false);
    await loginWithPocketId();
    await flushSyncQueue();
    await syncFromPocketBase(true);
  }, [flushSyncQueue, syncFromPocketBase]);

  const logout = useCallback(logoutPocketBase, []);

  // Greeting name is per person: each signed-in account has its own (default: their
  // first name from sign-in), kept on the device. The offline demo uses the shared one.
  const greetingKey = session ? `medpal-greeting:${session.email || session.name}` : null;
  const [greetingOverride, setGreetingOverride] = useState<string | null>(null);
  useEffect(() => {
    try {
      setGreetingOverride(greetingKey ? window.localStorage.getItem(greetingKey) : null);
    } catch {
      setGreetingOverride(null);
    }
  }, [greetingKey]);
  const signInFirstName = (session?.name ?? '').trim().split(/\s+/)[0] ?? '';
  const greetingName = session ? (greetingOverride ?? signInFirstName) : state.preferredName;

  const setPreferredName = useCallback(
    (name: string) => {
      const clean = name.trim();
      if (greetingKey) {
        try {
          window.localStorage.setItem(greetingKey, clean);
        } catch {
          // ignore
        }
        setGreetingOverride(clean);
        return;
      }
      setState((prev) => ({ ...prev, preferredName: clean }));
    },
    [greetingKey]
  );

  const setHealthTargets = useCallback(
    (targets: {
      bpSystolic: number;
      bpDiastolic: number;
      fastingMax: number;
      postMealMax: number;
      weightTargetKg?: number;
      spo2Min?: number;
    }) => {
      setState((prev) => ({
        ...prev,
        bpTarget: { systolic: targets.bpSystolic, diastolic: targets.bpDiastolic },
        glucoseTargets: {
          ...prev.glucoseTargets,
          fastingMax: targets.fastingMax,
          postMealMax: targets.postMealMax,
        },
        weightTargetKg: targets.weightTargetKg,
        spo2Min: targets.spo2Min,
      }));
      // Saved on the server so every phone uses the same targets (queued if offline).
      enqueueSync({
        type: 'save_settings',
        payload: {
          bpSystolic: targets.bpSystolic,
          bpDiastolic: targets.bpDiastolic,
          fastingMax: targets.fastingMax,
          postMealMax: targets.postMealMax,
          weightGoal: targets.weightTargetKg,
        } satisfies SharedSettings,
      });
    },
    [enqueueSync]
  );

  /** Admin: currency symbol shared by every phone (saved on the server, queued if offline). */
  const setSharedCurrency = useCallback(
    (symbol: string) => {
      const clean = setCurrencySymbol(symbol);
      setState((prev) => ({ ...prev, currencySymbol: clean }));
      enqueueSync({ type: 'save_settings', payload: { currencySymbol: clean } satisfies SharedSettings });
    },
    [enqueueSync]
  );

  const seedPocketBase = useCallback(async () => {
    setIsSyncing(true);
    setSyncError(null);
    try {
      const result = await seedInitialDataToPocketBase(state);
      await syncFromPocketBase();
      return result;
    } finally {
      setIsSyncing(false);
    }
  }, [state, syncFromPocketBase]);

  /*
   * Changes are computed from the latest known state FIRST, then applied with
   * setState and queued for upload together. (Computing them inside a setState
   * updater is unreliable: React may run the updater later, after the upload
   * step has already looked for the result and found nothing.)
   */
  const applyChange = useCallback(<R,>(compute: (prev: CareCompanionState) => { next: CareCompanionState; result: R }): R => {
    const { next, result } = compute(stateRef.current);
    stateRef.current = next;
    setState((prev) => (prev === next ? prev : compute(prev).next));
    return result;
  }, []);

  const addHealthReading = useCallback(
    (input: NewReadingInput) => {
      const newReading: HealthReading = {
        id: `r-${Date.now()}`,
        timestamp: input.timestamp,
        systolic: input.systolic,
        diastolic: input.diastolic,
        glucoseMmol: input.glucoseMmol,
        glucoseContext: input.glucoseContext,
        contextLabel: input.contextLabel,
        weightKg: input.weightKg,
        notes: input.notes,
      };
      const today = getTodayDateKey();

      const updatedSupplyItems = applyChange((prev) => {
        const supplies: InventoryItem[] = [];
        let nextInventory = prev.inventory;
        if (input.deductSupplies && input.glucoseMmol !== undefined) {
          nextInventory = prev.inventory.map((item) => {
            if (!isGlucoseSupply(item)) return item;
            const nextCount = Math.max(0, item.current - 1);
            const updated: InventoryItem = { ...item, current: nextCount, baselineStock: nextCount, baselineDate: today };
            supplies.push(updated);
            return updated;
          });
        }
        const readings = prev.readings.some((r) => r.id === newReading.id)
          ? prev.readings
          : [newReading, ...prev.readings].sort((x, y) => y.timestamp.localeCompare(x.timestamp));
        return { next: { ...prev, inventory: nextInventory, readings }, result: supplies };
      });

      enqueueSync({ type: 'create_reading', payload: newReading });
      for (const item of updatedSupplyItems) {
        enqueueSync({ type: 'upsert_medication', payload: item, fields: ['current', 'baselineStock', 'baselineDate'] });
      }
      return newReading;
    },
    [applyChange, enqueueSync]
  );

  const deleteReading = useCallback(
    (readingId: string) => {
      const pbIdToDelete = applyChange((prev) => ({
        next: { ...prev, readings: prev.readings.filter((r) => r.id !== readingId) },
        result: prev.readings.find((r) => r.id === readingId)?.pbId,
      }));
      enqueueSync({ type: 'delete_reading', payload: { pbId: pbIdToDelete, recordKey: readingId } });
    },
    [applyChange, enqueueSync]
  );

  const logPurchase = useCallback(
    (input: NewPurchaseInput) => {
      const today = getTodayDateKey();
      const purchaseId = `p-${Date.now()}`;

      const { createdPurchase, updatedItem } = applyChange((prev) => {
        const target = prev.inventory.find((i) => i.id === input.itemId);
        if (!target || input.quantity <= 0) return { next: prev, result: { createdPurchase: null, updatedItem: null } };

        const purchaseDate = input.date || today;
        let nextStock: number;
        if (isGlucoseSupply(target) || target.isAsNeeded || !target.active || target.dailyUsage <= 0 || !target.baselineDate) {
          // Count already reflects every use (strips/lancets go down with each sugar reading).
          nextStock = getEffectiveRemainingStock(target) + input.quantity;
        } else {
          // Daily medicine: what was left on the purchase day, plus the pack, minus the
          // doses taken since then. Days with nothing left before the purchase aren't counted.
          const base = target.baselineStock ?? target.current;
          const from = purchaseDate > target.baselineDate ? purchaseDate : target.baselineDate;
          const leftOnPurchaseDay = Math.max(0, base - daysBetweenDates(target.baselineDate, from) * target.dailyUsage);
          nextStock = Math.max(0, leftOnPurchaseDay + input.quantity - daysBetweenDates(from, today) * target.dailyUsage);
        }
        nextStock = Math.round(nextStock * 10) / 10;

        const purchase: PurchaseRecord = {
          id: purchaseId,
          date: purchaseDate,
          itemId: target.id,
          itemName: `${target.name} (${target.dose})`,
          quantityAdded: input.quantity,
          unit: target.unit,
          costZmw: input.costZmw,
          source: input.source,
        };
        const item: InventoryItem = {
          ...target,
          current: nextStock,
          max: Math.max(target.max, nextStock),
          baselineStock: nextStock,
          baselineDate: today,
          lastPurchaseDate: purchaseDate,
          lastPurchaseQty: input.quantity,
        };
        return {
          next: {
            ...prev,
            inventory: prev.inventory.map((i) => (i.id === target.id ? item : i)),
            purchases: prev.purchases.some((p) => p.id === purchaseId)
              ? prev.purchases
              : [purchase, ...prev.purchases].sort((x, y) => y.date.localeCompare(x.date)),
          },
          result: { createdPurchase: purchase as PurchaseRecord | null, updatedItem: item as InventoryItem | null },
        };
      });

      if (createdPurchase) enqueueSync({ type: 'create_purchase', payload: createdPurchase });
      if (updatedItem) enqueueSync({ type: 'upsert_medication', payload: updatedItem, fields: STOCK_FIELDS });
    },
    [applyChange, enqueueSync]
  );

  const updateStockCount = useCallback(
    (itemId: string, newCount: number) => {
      const today = getTodayDateKey();
      const change = applyChange((prev) => {
        const before = prev.inventory.find((i) => i.id === itemId);
        if (!before) return { next: prev, result: null };
        const cleanVal = Math.max(0, Math.round(newCount * 10) / 10);
        const after: InventoryItem = { ...before, current: cleanVal, max: Math.max(before.max, cleanVal), baselineStock: cleanVal, baselineDate: today };
        return { next: { ...prev, inventory: prev.inventory.map((i) => (i.id === itemId ? after : i)) }, result: { before, after } };
      });
      if (!change) return;
      enqueueSync({ type: 'upsert_medication', payload: change.after, fields: STOCK_FIELDS });
      const was = Math.round(getEffectiveRemainingStock(change.before) * 10) / 10;
      if (was !== change.after.current) logMedicationChange(change.after, [`Count corrected: ${was} → ${change.after.current} ${change.after.unit}`]);
    },
    [applyChange, enqueueSync, logMedicationChange]
  );

  const updateMedicationSchedule = useCallback(
    (update: MedicationScheduleUpdate) => {
      const today = getTodayDateKey();
      const change = applyChange((prev) => {
        const before = prev.inventory.find((i) => i.id === update.itemId);
        if (!before) return { next: prev, result: null };
        const currentEffective = getEffectiveRemainingStock(before);
        const dailyUsage = update.isAsNeeded
          ? 0
          : Math.round((update.scheduleConfig.morning + update.scheduleConfig.noon + update.scheduleConfig.evening) * 10) / 10;
        const scheduleDesc = update.scheduleText?.trim() || `${formatScheduleSummary(update.scheduleConfig, update.isAsNeeded)} • ${dailyUsage}/day`;
        const after: InventoryItem = {
          ...before,
          active: update.active,
          name: update.name.trim() || before.name,
          dose: update.dose.trim() || before.dose,
          category: update.category,
          isAsNeeded: update.isAsNeeded,
          scheduleConfig: update.scheduleConfig,
          dailyUsage,
          schedule: scheduleDesc,
          unit: update.unit?.trim() || before.unit,
          purposeLabel: update.purposeLabel?.trim() || before.purposeLabel || update.category,
          photo: update.photo === undefined ? before.photo : update.photo || undefined,
          current: currentEffective,
          baselineStock: currentEffective,
          baselineDate: today,
        };
        return { next: { ...prev, inventory: prev.inventory.map((i) => (i.id === update.itemId ? after : i)) }, result: { before, after } };
      });
      if (!change) return;
      enqueueSync({ type: 'upsert_medication', payload: change.after, fields: changedFields(change.before, change.after) });
      logMedicationChange(change.after, describeMedicationChanges(change.before, change.after));
    },
    [applyChange, enqueueSync, logMedicationChange]
  );

  const addMedication = useCallback(
    (input: NewMedicationInput) => {
      const today = getTodayDateKey();
      const dailyUsage = input.isAsNeeded
        ? 0
        : Math.round(
            (input.scheduleConfig.morning +
              input.scheduleConfig.noon +
              input.scheduleConfig.evening) *
              10
          ) / 10;
      const id = `${input.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')}-${Date.now().toString().slice(-4)}`;

      const newItem: InventoryItem = {
        id,
        name: input.name.trim(),
        dose: input.dose.trim(),
        category: input.category,
        purposeLabel: input.purposeLabel?.trim() || input.category,
        active: input.active ?? true,
        photo: input.photo || undefined,
        current: input.initialStock,
        max: Math.max(30, input.initialStock),
        unit: input.unit.trim() || 'tablets',
        dailyUsage,
        scheduleConfig: input.scheduleConfig,
        isAsNeeded: input.isAsNeeded,
        schedule: input.scheduleText?.trim() || formatScheduleSummary(input.scheduleConfig, input.isAsNeeded),
        baselineStock: input.initialStock,
        baselineDate: today,
      };

      setState((prev) => ({
        ...prev,
        inventory: [...prev.inventory, newItem],
      }));

      enqueueSync({ type: 'upsert_medication', payload: newItem });
      logMedicationChange(newItem, [
        `Added: ${[newItem.dose !== '—' && newItem.dose, newItem.isAsNeeded ? 'only when needed' : `${amountText(newItem.dailyUsage)} ${newItem.unit} a day`].filter(Boolean).join(', ')}`,
      ]);
    },
    [enqueueSync, logMedicationChange]
  );

  /**
   * Adds medicines that are not already in the list (matched by id) as real,
   * synced records. Photo paths are turned into small data URLs so they are
   * stored in PocketBase with the medicine.
   */
  const importMedicines = useCallback(
    async (items: InventoryItem[]) => {
      const today = getTodayDateKey();
      const existing = new Set(state.inventory.map((i) => i.id));
      const toAdd = items.filter((i) => !existing.has(i.id));
      const prepared = await Promise.all(
        toAdd.map(async (item) => {
          let photo = item.photo;
          if (photo && !photo.startsWith('data:')) {
            try {
              const blob = await (await fetch(photo)).blob();
              photo = await new Promise<string>((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(String(reader.result));
                reader.onerror = () => reject(reader.error);
                reader.readAsDataURL(blob);
              });
            } catch {
              photo = undefined;
            }
          }
          return { ...item, photo, baselineStock: item.current, baselineDate: today };
        })
      );
      if (prepared.length === 0) return 0;
      setState((prev) => {
        const ids = new Set(prev.inventory.map((i) => i.id));
        return { ...prev, inventory: [...prev.inventory, ...prepared.filter((i) => !ids.has(i.id))] };
      });
      prepared.forEach((item) => {
        enqueueSync({ type: 'upsert_medication', payload: item });
        logMedicationChange(item, ['Added from the original medicine list']);
      });
      return prepared.length;
    },
    [enqueueSync, logMedicationChange, state.inventory]
  );

  const archiveAndClearChat = useCallback((messagesToArchive: ChatMessage[]) => {
    const hasUserActivity = messagesToArchive.some((m) => m.sender === 'user');
    if (hasUserActivity) {
      const cat = getCatNowInfo();
      const firstUserMsg = messagesToArchive.find((m) => m.sender === 'user')?.text ?? 'Health check-in';
      const newArchive: ChatSessionArchive = {
        id: `chat-${Date.now()}`,
        archivedAtCat: `${cat.displayDateCat} · ${cat.displayTimeCat}`,
        title: firstUserMsg,
        messageCount: messagesToArchive.length,
        messages: messagesToArchive,
      };
      setChatArchives((prev) => [newArchive, ...prev]);
    }
    setActiveChat([]);
  }, []);

  // A fresh chat every day: when the app is opened or comes back to the screen on a
  // new day (Zambia time), yesterday's chat moves to Past chats. Not on a timer, so
  // nobody is interrupted mid-entry at midnight.
  const activeChatRef = useRef(activeChat);
  activeChatRef.current = activeChat;
  useEffect(() => {
    const startDayIfNeeded = () => {
      if (document.visibilityState !== 'visible') return;
      const first = activeChatRef.current[0];
      const millis = Number(first?.id.match(/\d{13}/)?.[0]);
      if (!first || !Number.isFinite(millis)) return;
      if (getCatNowInfo('', new Date(millis)).ymd < getCatNowInfo().ymd) archiveAndClearChat(activeChatRef.current);
    };
    startDayIfNeeded();
    document.addEventListener('visibilitychange', startDayIfNeeded);
    window.addEventListener('focus', startDayIfNeeded);
    return () => {
      document.removeEventListener('visibilitychange', startDayIfNeeded);
      window.removeEventListener('focus', startDayIfNeeded);
    };
  }, [archiveAndClearChat]);

  const deleteChatArchive = useCallback((archiveId: string) => {
    setChatArchives((prev) => prev.filter((a) => a.id !== archiveId));
  }, []);


  const resetToDefaultRegimen = useCallback(() => {
    setState({
      ...INITIAL_CARE_DATA,
      inventory: normalizeInitialInventory(INITIAL_CARE_DATA.inventory),
    });
  }, []);

  // What the screens show: real data plus the sample overlay when it is switched on.
  const viewState = useMemo<CareCompanionState>(
    () =>
      demoData
        ? {
            ...state,
            inventory: [...state.inventory, ...demoData.inventory],
            readings: [...state.readings, ...demoData.readings],
            purchases: [...state.purchases, ...demoData.purchases],
          }
        : state,
    [state, demoData]
  );

  return {
    state: viewState,
    realState: state,
    demoDataEnabled: demoDataEnabled && sampleAllowed,
    setDemoDataEnabled,
    canLog,
    viewerEditUntil,
    setViewerEditUntil,
    theme,
    setTheme,
    isAuthenticated,
    userRole,
    userDisplayName,
    greetingName,
    isSyncing,
    pendingSyncCount: syncQueue.length,
    syncError,
    collectionsMissing,
    lastSyncedAt,
    activeChat,
    setActiveChat,
    chatArchives,
    archiveAndClearChat,
    deleteChatArchive,
    login,
    logout,
    setPreferredName,
    setHealthTargets,
    setSharedCurrency,
    currencySymbol: state.currencySymbol ?? getCurrencySymbol(),
    syncFromPocketBase,
    flushSyncQueue,
    seedPocketBase,
    addHealthReading,
    deleteReading,
    logPurchase,
    updateStockCount,
    updateMedicationSchedule,
    addMedication,
    importMedicines,
    resetToDefaultRegimen,
  };
}
