import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  CircleCheck,
  Clock,
  Droplets,
  HeartPulse,
  Pill,
  Scale,
  SquarePen,
  ShoppingBag,
  Moon,
  Sun,
  Sunrise,
} from 'lucide-react';
import { toast } from 'sonner';
import { NewPurchaseInput, NewReadingInput } from '../hooks/useCareData';
import { ChatMessage, GlucoseContext, HealthReading, InventoryItem } from '../types/health';
import {
  isGlucoseSupply,
  assessInventoryItem,
  evaluateBloodGlucose,
  evaluateBloodPressure,
  formatQuantity,
  getCatNowInfo,
} from '../utils/clinical';
import { formatCost, getCurrencySymbol } from '../utils/currency';
import { isDemoId } from '../data/demoData';
import { MedThumb } from './MedThumb';

/** When the sugar was checked. Lunch and dinner both count as "after a meal" for targets. */
type SugarMoment = 'breakfast' | 'lunch' | 'dinner';
const SUGAR_MOMENTS: { id: SugarMoment; label: string; context: GlucoseContext; contextLabel: string; icon: typeof Sunrise }[] = [
  { id: 'breakfast', label: 'Before breakfast', context: 'fasting', contextLabel: 'Morning before breakfast', icon: Sunrise },
  { id: 'lunch', label: 'After lunch', context: 'post-meal', contextLabel: 'Midday after lunch', icon: Sun },
  { id: 'dinner', label: 'After dinner', context: 'post-meal', contextLabel: 'Evening after dinner', icon: Moon },
];
/** The likely moment for the current time, so it can be offered first. */
function suggestedMoment(hm: string): SugarMoment {
  const h = Number(hm.slice(0, 2));
  return h < 11 ? 'breakfast' : h < 17 ? 'lunch' : 'dinner';
}

type ActiveFlow =
  | { type: 'idle' }
  | { type: 'sugar-context' }
  | { type: 'sugar-value'; context: GlucoseContext; moment: SugarMoment }
  | { type: 'bp-entry' }
  | { type: 'weight-entry' }
  | { type: 'med-select' }
  | { type: 'med-qty'; item: InventoryItem }
  | { type: 'med-qty-custom'; item: InventoryItem }
  | { type: 'med-cost'; item: InventoryItem; qty: number };

interface ChatAssistantViewProps {
  preferredName: string;
  inventory: InventoryItem[];
  readings: HealthReading[];
  bpTarget: { systolic: number; diastolic: number };
  glucoseTargets: { fastingMax: number; postMealMax: number };
  activeChat: ChatMessage[];
  setActiveChat: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  onAddReading: (input: NewReadingInput) => HealthReading;
  onLogPurchase: (input: NewPurchaseInput) => void;
  onNewChat: () => void;
  visible: boolean;
}

const QTY_PRESETS = [10, 14, 28, 30, 50, 60];

// Docked shortcut chips: large, labelled, one tap.
const chip =
  'flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl border border-primary/30 bg-surface px-3 py-2 text-center text-base font-semibold leading-tight text-primary shadow-xs transition-colors hover:bg-primary-container/40 focus-visible:outline-2 focus-visible:outline-primary active:scale-[0.98]';
const chipSolid =
  'flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-primary px-3 py-2 text-center text-lg font-semibold text-on-primary shadow-xs transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary active:scale-[0.98]';
// Cancel: a clearly tappable but quiet outlined button, the same everywhere.
const cancelChip =
  'flex min-h-[52px] w-full items-center justify-center rounded-2xl border border-outline-variant bg-surface px-4 text-base font-semibold text-on-surface-variant hover:bg-surface-container focus-visible:outline-2 focus-visible:outline-primary active:scale-[0.98]';
const fieldClass =
  'min-h-[60px] w-full min-w-0 rounded-2xl border-2 border-primary bg-surface px-4 text-center font-mono text-2xl text-on-surface tabular-nums focus:outline-none';
const saveBtn =
  'min-h-[60px] w-full rounded-2xl bg-primary px-6 text-lg font-bold text-on-primary hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

/** Keeps only digits and one dot (a comma typed by habit becomes a dot). */
function cleanDecimal(raw: string, maxDecimals: number): string {
  let v = raw.replace(/,/g, '.').replace(/[^0-9.]/g, '');
  const dot = v.indexOf('.');
  if (dot !== -1) v = v.slice(0, dot + 1) + v.slice(dot + 1).replace(/\./g, '').slice(0, maxDecimals);
  return v.slice(0, 7);
}

/**
 * The keyboard's Enter/✓ key saves, so nobody has to reach the Save button behind
 * the keyboard. (A disabled Save button would otherwise block Enter entirely.)
 */
function submitOnEnter(e: React.KeyboardEvent<HTMLInputElement>) {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  e.currentTarget.form?.requestSubmit();
}

/** Digits only. */
function cleanInt(raw: string, maxLength: number): string {
  return raw.replace(/[^0-9]/g, '').slice(0, maxLength);
}

/** Gentle line under an entry box: checks the number makes sense, never judges the reading. */
function LiveHint({ tone, children }: { tone: 'ok' | 'check' | 'idle'; children: React.ReactNode }) {
  return (
    <p
      aria-live="polite"
      className={`min-h-[28px] text-center text-base ${
        tone === 'check' ? 'font-semibold text-on-warning-container' : tone === 'ok' ? 'text-primary' : 'text-on-surface-variant'
      }`}
    >
      {children}
    </p>
  );
}

function messageDate(message: ChatMessage): string {
  const millis = Number(message.id.match(/\d{13}/)?.[0]);
  return Number.isFinite(millis) ? getCatNowInfo('', new Date(millis)).ymd : '';
}

function buildInitialGreeting(preferredName: string, inventory: InventoryItem[]): ChatMessage[] {
  const cat = getCatNowInfo(preferredName);
  const activeLowItems = inventory.filter((item) => item.active && assessInventoryItem(item).isLowStock);

  const initial: ChatMessage[] = [
    {
      id: `msg-greeting-${Date.now()}`,
      sender: 'assistant',
      text: `${cat.greeting} What would you like to log? Tap a button below to get started.`,
      timestampCat: cat.displayTimeCat,
    },
  ];

  if (activeLowItems.length > 0) {
    const summary = activeLowItems
      .map((item) => item.name)
      .join(', ');
    initial.push({
      id: `msg-low-${Date.now()}`,
      sender: 'assistant',
      tone: 'warning',
      text: `Just a gentle reminder: ${summary} will run out soon. Tap “Bought meds” when you pick up more.`,
      timestampCat: cat.displayTimeCat,
    });
  }

  return initial;
}

/** A chosen time later than now means last night (e.g. 22:30 entered at 00:20), never the future. */
function readingTimestamp(todayYmd: string, nowHm: string, chosenHm: string): string {
  if (chosenHm <= nowHm) return `${todayYmd}T${chosenHm}`;
  const d = new Date(`${todayYmd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return `${d.toISOString().slice(0, 10)}T${chosenHm}`;
}

export const ChatAssistantView: React.FC<ChatAssistantViewProps> = ({
  preferredName,
  inventory,
  readings,
  bpTarget,
  glucoseTargets,
  activeChat,
  setActiveChat,
  onAddReading,
  onLogPurchase,
  onNewChat,
  visible,
}) => {
  const [catClock, setCatClock] = useState(() => getCatNowInfo(preferredName));
  const [flow, setFlow] = useState<ActiveFlow>({ type: 'idle' });
  const [sugarInput, setSugarInput] = useState('');
  const [sysInput, setSysInput] = useState('');
  const [diaInput, setDiaInput] = useState('');
  const [weightInput, setWeightInput] = useState('');
  const [customQtyInput, setCustomQtyInput] = useState('');
  const [costInput, setCostInput] = useState('');
  const [readingTimeInput, setReadingTimeInput] = useState(() => getCatNowInfo(preferredName).hm);
  const [showTime, setShowTime] = useState(false);
  const conversationRef = useRef<HTMLDivElement | null>(null);
  const valueInputRef = useRef<HTMLInputElement>(null);
  const diaInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = setInterval(() => setCatClock(getCatNowInfo(preferredName)), 30000);
    setCatClock(getCatNowInfo(preferredName));
    return () => clearInterval(timer);
  }, [preferredName]);

  useEffect(() => {
    if (activeChat.length === 0) {
      // A new chat was started (from the chat header): drop any half-finished step.
      setFlow({ type: 'idle' });
      setActiveChat(buildInitialGreeting(preferredName, inventory));
    }
  }, [activeChat.length, inventory, preferredName, setActiveChat]);

  useEffect(() => {
    const conversation = conversationRef.current;
    if (visible && conversation) conversation.scrollTop = conversation.scrollHeight;
  }, [activeChat, flow.type, visible]);

  // Auto-focus the typing field whenever a value step opens.
  useEffect(() => {
    const typingSteps = ['sugar-value', 'bp-entry', 'weight-entry', 'med-qty-custom', 'med-cost'];
    if (visible && typingSteps.includes(flow.type)) {
      const id = window.setTimeout(() => valueInputRef.current?.focus(), 60);
      return () => window.clearTimeout(id);
    }
  }, [flow.type, visible]);

  const activeInventory = inventory.filter((item) => item.active);

  const [typing, setTyping] = useState(0);
  const pendingReply = useRef<{ timer: number; flush: () => void } | null>(null);
  const appendMessages = (...newMsgs: Omit<ChatMessage, 'id' | 'timestampCat'>[]) => {
    const stamp = (list: Omit<ChatMessage, 'id' | 'timestampCat'>[]) => {
      const nowCat = getCatNowInfo(preferredName).displayTimeCat;
      return list.map((m, i) => ({
        ...m,
        id: `msg-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        timestampCat: nowCat,
      }));
    };
    // A reply still "typing" is shown at once before anything new, so the order never changes.
    if (pendingReply.current) {
      window.clearTimeout(pendingReply.current.timer);
      pendingReply.current.flush();
    }
    const firstReply = newMsgs.findIndex((m) => m.sender === 'assistant');
    const now = firstReply === -1 ? newMsgs : newMsgs.slice(0, firstReply);
    const later = firstReply === -1 ? [] : newMsgs.slice(firstReply);
    if (now.length) setActiveChat((prev) => [...prev, ...stamp(now)]);
    if (!later.length) return;
    // A short "typing…" pause before MedPal answers, like a real conversation.
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion || now.length === 0) {
      setActiveChat((prev) => [...prev, ...stamp(later)]);
      return;
    }
    setTyping(1);
    const flush = () => {
      pendingReply.current = null;
      setActiveChat((prev) => [...prev, ...stamp(later)]);
      setTyping(0);
    };
    pendingReply.current = { timer: window.setTimeout(flush, 650), flush };
  };

  // What has been logged today (Zambia time): shown as a gentle checklist, never judged.
  const todayDone = (['bp', 'sugar', 'weight'] as const).map((kind) => {
    const r = readings.find(
      (x) =>
        x.timestamp.slice(0, 10) === catClock.ymd &&
        (kind === 'bp' ? x.systolic !== undefined : kind === 'sugar' ? x.glucoseMmol !== undefined : x.weightKg !== undefined)
    );
    return {
      kind,
      fullLabel: kind === 'bp' ? 'Blood pressure' : kind === 'sugar' ? 'Blood sugar' : 'Weight',
      icon: kind === 'bp' ? HeartPulse : kind === 'sugar' ? Droplets : Scale,
      time: r?.timestamp.slice(11, 16),
    };
  });

  const resetToIdle = (cancelled = false) => {
    if (cancelled) appendMessages({ sender: 'assistant', text: 'Okay, cancelled.' });
    setFlow({ type: 'idle' });
    setSugarInput('');
    setSysInput('');
    setDiaInput('');
    setWeightInput('');
    setCustomQtyInput('');
    setCostInput('');
    setShowTime(false);
  };

  const checkAndNotifyLowStock = (updatedInventory: InventoryItem[]) => {
    const lowItems = updatedInventory.filter((i) => i.active && assessInventoryItem(i).isLowStock);
    if (lowItems.length > 0) {
      const names = lowItems
        .map((i) => i.name)
        .join(' and ');
      appendMessages({ sender: 'assistant', tone: 'warning', text: `Just a gentle reminder: ${names} will run out soon. It might be a good time to pick up some more.` });
    }
  };

  // --- Flow openers ---
  const startBloodPressure = () => {
    const nowCat = getCatNowInfo(preferredName);
    setSysInput('');
    setDiaInput('');
    setReadingTimeInput(nowCat.hm);
    setShowTime(false);
    appendMessages({ sender: 'user', text: 'Blood pressure' }, { sender: 'assistant', text: 'Type the top and bottom numbers below.' });
    setFlow({ type: 'bp-entry' });
  };

  const startBloodSugar = () => {
    appendMessages({ sender: 'user', text: 'Blood sugar' }, { sender: 'assistant', text: 'When did you check your blood sugar?' });
    setFlow({ type: 'sugar-context' });
  };

  const chooseSugarMoment = (moment: SugarMoment) => {
    const m = SUGAR_MOMENTS.find((x) => x.id === moment)!;
    const context = m.context;
    const nowCat = getCatNowInfo(preferredName);
    setSugarInput('');
    setReadingTimeInput(nowCat.hm);
    setShowTime(false);
    appendMessages(
      { sender: 'user', text: m.label },
      { sender: 'assistant', text: 'Type the reading in mmol/L below.' }
    );
    setFlow({ type: 'sugar-value', context, moment });
  };

  const startWeight = () => {
    const nowCat = getCatNowInfo(preferredName);
    setWeightInput('');
    setReadingTimeInput(nowCat.hm);
    setShowTime(false);
    appendMessages({ sender: 'user', text: 'Weight' }, { sender: 'assistant', text: 'Type your weight in kilograms below.' });
    setFlow({ type: 'weight-entry' });
  };

  const startBoughtMeds = () => {
    appendMessages({ sender: 'user', text: 'Bought meds' }, { sender: 'assistant', text: 'Which medicine or supply did you buy?' });
    setFlow({ type: 'med-select' });
  };

  // --- Save handlers ---
  const handleSaveSugar = (e: React.FormEvent) => {
    e.preventDefault();
    if (flow.type !== 'sugar-value') return;
    const val = Number(sugarInput);
    if (!Number.isFinite(val) || val <= 0 || val > 40) {
      toast.error('Please enter a blood sugar number between 1.0 and 40.0 mmol/L.');
      return;
    }
    const nowCat = getCatNowInfo(preferredName);
    const chosenTime = readingTimeInput || nowCat.hm;
    const timestamp = readingTimestamp(nowCat.ymd, nowCat.hm, chosenTime);

    onAddReading({
      timestamp,
      glucoseMmol: val,
      glucoseContext: flow.context,
      contextLabel: SUGAR_MOMENTS.find((x) => x.id === flow.moment)!.contextLabel,
      deductSupplies: true,
    });

    const evaluation = evaluateBloodGlucose(val, flow.context, glucoseTargets.fastingMax, glucoseTargets.postMealMax);
    appendMessages(
      { sender: 'user', text: `Blood sugar: ${val.toFixed(1)} mmol/L · ${chosenTime} CAT` },
      { sender: 'assistant', tone: evaluation.tone === 'success' ? 'success' : 'default', text: evaluation.friendlyReply }
    );
    toast.success('Blood sugar saved');

    const updatedAfterSugar = inventory.map((item) =>
      isGlucoseSupply(item) ? { ...item, current: Math.max(0, item.current - 1) } : item
    );
    checkAndNotifyLowStock(updatedAfterSugar);
    resetToIdle();
  };

  const handleSaveBP = (e: React.FormEvent) => {
    e.preventDefault();
    const sys = Number(sysInput);
    const dia = Number(diaInput);
    if (!Number.isFinite(sys) || !Number.isFinite(dia) || sys < 50 || sys > 260 || dia < 30 || dia > 160) {
      toast.error('Please enter valid top and bottom blood pressure numbers.');
      return;
    }
    const nowCat = getCatNowInfo(preferredName);
    const chosenTime = readingTimeInput || nowCat.hm;
    const timestamp = readingTimestamp(nowCat.ymd, nowCat.hm, chosenTime);

    onAddReading({ timestamp, systolic: Math.round(sys), diastolic: Math.round(dia), contextLabel: 'Blood pressure check', deductSupplies: false });

    const evaluation = evaluateBloodPressure(Math.round(sys), Math.round(dia), bpTarget.systolic, bpTarget.diastolic);
    appendMessages(
      { sender: 'user', text: `BP: ${Math.round(sys)}/${Math.round(dia)} mmHg · ${chosenTime} CAT` },
      { sender: 'assistant', tone: evaluation.tone === 'success' ? 'success' : 'default', text: evaluation.friendlyReply }
    );
    toast.success('Blood pressure saved');
    resetToIdle();
  };

  const handleSaveWeight = (e: React.FormEvent) => {
    e.preventDefault();
    const wt = Number(weightInput);
    if (!Number.isFinite(wt) || wt < 25 || wt > 250) {
      toast.error('Please enter a valid weight in kg.');
      return;
    }
    const nowCat = getCatNowInfo(preferredName);
    const chosenTime = readingTimeInput || nowCat.hm;
    const timestamp = readingTimestamp(nowCat.ymd, nowCat.hm, chosenTime);

    onAddReading({ timestamp, weightKg: Math.round(wt * 10) / 10, contextLabel: 'Weight check', deductSupplies: false });

    appendMessages(
      { sender: 'user', text: `Weight: ${wt.toFixed(1)} kg · ${chosenTime} CAT` },
      {
        sender: 'assistant',
        tone: 'success',
        text: [
          'Thank you, your weight is saved. Well done for keeping track.',
          'All saved, thank you. Every check-in helps.',
        ][Math.floor(Math.random() * 2)],
      }
    );
    toast.success('Weight saved');
    resetToIdle();
  };

  const handleSelectMed = (item: InventoryItem) => {
    const unitWord = item.isAsNeeded ? 'tubes' : item.unit;
    appendMessages({ sender: 'user', text: item.dose && item.dose !== '—' ? `${item.name} (${item.dose})` : item.name }, { sender: 'assistant', text: `How many ${unitWord} were in the pack?` });
    setCustomQtyInput('');
    setFlow({ type: 'med-qty', item });
  };

  const handleSelectQty = (item: InventoryItem, qty: number) => {
    if (!Number.isFinite(qty) || qty <= 0) {
      toast.error('Please enter a pack quantity greater than 0.');
      return;
    }
    setCostInput('');
    appendMessages({ sender: 'user', text: `${qty} ${item.unit}` }, { sender: 'assistant', text: 'How much did it cost? You can skip this.' });
    setFlow({ type: 'med-cost', item, qty });
  };

  const handleFinishPurchase = (skipCost: boolean) => {
    if (flow.type !== 'med-cost') return;
    const cost = skipCost || !costInput.trim() ? 0 : Number(costInput);
    if (!skipCost && (!Number.isFinite(cost) || cost < 0)) {
      toast.error('Please enter a valid cost, or tap Skip.');
      return;
    }
    const { item, qty } = flow;
    if (isDemoId(item.id)) {
      appendMessages(
        { sender: 'user', text: skipCost || !cost ? 'Skipped cost' : formatCost(cost) },
        { sender: 'assistant', text: 'That one is a sample medicine, so nothing was saved. Your real medicines are saved as normal.' }
      );
      resetToIdle();
      return;
    }
    const currentAssessment = assessInventoryItem(item);
    const projectedTotal = Math.round((currentAssessment.effectiveStock + qty) * 10) / 10;
    const projectedDays = item.dailyUsage > 0 ? Math.floor(projectedTotal / item.dailyUsage) : null;

    onLogPurchase({ itemId: item.id, quantity: qty, costZmw: cost, date: getCatNowInfo(preferredName).ymd, source: 'Pharmacy Purchase' });

    const userMsg = skipCost || cost === 0 ? 'Skipped cost' : formatCost(cost);
    const supplyPhrase =
      projectedDays !== null
        ? ` That should last about ${projectedDays} days.`
        : '';

    appendMessages(
      { sender: 'user', text: userMsg },
      { sender: 'assistant', tone: 'success', text: `Thank you for picking that up, it’s saved.${supplyPhrase}` }
    );
    toast.success(`Restocked ${item.name}`, { description: `+${qty} ${item.unit}${cost > 0 ? ` · ${formatCost(cost)}` : ''}` });

    const nextInventory = inventory.map((inv) =>
      inv.id === item.id ? { ...inv, current: projectedTotal, baselineStock: projectedTotal, baselineDate: getCatNowInfo(preferredName).ymd } : inv
    );
    checkAndNotifyLowStock(nextInventory);
    resetToIdle();
  };

  const yesterday = getCatNowInfo('', new Date(Date.now() - 86_400_000)).ymd;

  const TimeRow = (
    <div className="flex flex-wrap items-center gap-2 text-base text-on-surface-variant">
      <Clock size={18} aria-hidden="true" />
      {showTime ? (
        <label className="flex items-center gap-2">
          <span>Time</span>
          <input
            type="time"
            value={readingTimeInput}
            onChange={(e) => setReadingTimeInput(e.target.value)}
            className="min-h-[48px] rounded-xl border border-outline bg-surface px-3 text-on-surface"
          />
        </label>
      ) : (
        <>
          <span>Taken now · {readingTimeInput || catClock.hm}</span>
          <button type="button" onClick={() => setShowTime(true)} className="min-h-[44px] rounded-lg px-2 font-semibold text-primary underline underline-offset-4">
            Change time
          </button>
        </>
      )}
    </div>
  );

  const StepHeader = ({ title }: { title: string }) => (
    <div className="flex items-center justify-between gap-3">
      <span className="text-lg font-bold text-on-surface">{title}</span>
      <button
        type="button"
        onClick={() => resetToIdle(true)}
        className="inline-flex min-h-[44px] shrink-0 items-center rounded-full border border-outline-variant bg-surface px-4 text-base font-semibold text-on-surface-variant hover:bg-surface-container focus-visible:outline-2 focus-visible:outline-primary active:scale-[0.98]"
      >
        Cancel
      </button>
    </div>
  );


  return (
    <div className="mx-auto flex h-full min-h-0 w-full max-w-3xl flex-col bg-chat-wallpaper">
      {/* Conversation */}
      <div className="no-print grid shrink-0 grid-cols-3 gap-2 border-b border-outline-variant/60 bg-surface-container-low px-3 py-2 sm:px-8" role="list" aria-label="Logged today">
        {todayDone.map(({ kind, fullLabel, icon: Icon, time }) => (
          <span
            key={kind}
            role="listitem"
            title={fullLabel}
            aria-label={time ? `${fullLabel}: logged today at ${time}` : `${fullLabel}: not yet today`}
            className={`flex min-h-[40px] min-w-0 items-center justify-center gap-1.5 rounded-full px-2 text-base ${
              time ? 'bg-primary-container font-semibold text-on-primary-container' : 'border border-outline-variant text-on-surface-variant'
            }`}
          >
            <Icon size={20} className="shrink-0" aria-hidden="true" />
            {time ? (
              <>
                <span className="font-semibold tabular-nums">{time}</span>
                <CircleCheck size={16} className="shrink-0" aria-hidden="true" />
              </>
            ) : (
              <span aria-hidden="true">–</span>
            )}
          </span>
        ))}
      </div>
      <div
        ref={conversationRef}
        tabIndex={0}
        role="log"
        aria-label="MedPal conversation"
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary sm:px-8"
      >
        {activeChat.map((msg, index) => {
          const isUser = msg.sender === 'user';
          const date = messageDate(msg);
          const prevMsg = index > 0 ? activeChat[index - 1] : undefined;
          const previousDate = prevMsg ? messageDate(prevMsg) : '';
          const newDay = Boolean(date && date !== previousDate);
          const firstInGroup = newDay || !prevMsg || prevMsg.sender !== msg.sender;
          const dateLabel = date === catClock.ymd ? 'Today' : date === yesterday ? 'Yesterday' : date;
          return (
            <React.Fragment key={msg.id}>
              {newDay && (
                <div className="flex justify-center py-2">
                  <span className="rounded-lg bg-bubble-in px-3 py-1 text-sm font-semibold text-bubble-meta shadow-xs">{dateLabel}</span>
                </div>
              )}
              <div className={`flex ${isUser ? 'justify-end' : 'justify-start'} ${firstInGroup ? 'mt-3' : 'mt-1'}`}>
                <div
                  data-tail={firstInGroup ? (isUser ? 'out' : 'in') : undefined}
                  className={`chat-bubble chat-enter max-w-[85%] rounded-xl px-3 pt-2 pb-1.5 text-lg leading-snug shadow-xs [overflow-wrap:anywhere] sm:max-w-[70%] ${
                    isUser
                      ? `bg-bubble-out text-on-bubble-out ${firstInGroup ? 'rounded-tr-none' : ''}`
                      : `bg-bubble-in text-on-bubble-in ${firstInGroup ? 'rounded-tl-none' : ''} ${msg.tone === 'warning' ? 'border-l-4 border-warning' : ''}`
                  }`}
                >
                  <p className={msg.tone === 'warning' ? 'font-semibold' : undefined}>{msg.text}</p>
                  <span className="mt-0.5 flex items-center justify-end gap-1 text-[0.75rem] leading-none tabular-nums text-bubble-meta">
                    {msg.timestampCat.replace(' CAT', '')}
                    {isUser && <CircleCheck size={14} className="text-primary" aria-label="Saved" />}
                  </span>
                </div>
              </div>
            </React.Fragment>
          );
        })}
        {typing > 0 && (
          <div className="mt-3 flex justify-start" aria-hidden="true">
            <div className="chat-bubble chat-enter flex items-center gap-1.5 rounded-xl rounded-tl-none bg-bubble-in px-4 py-3.5 shadow-xs" data-tail="in">
              <span className="typing-dot" />
              <span className="typing-dot [animation-delay:0.15s]" />
              <span className="typing-dot [animation-delay:0.3s]" />
            </div>
          </div>
        )}
      </div>

      {/* Docked reply area: quick replies for the current step, then the composer. */}
      <footer className="no-print shrink-0 border-t border-outline-variant/70 bg-surface-container-low px-3 pt-3 pb-3 sm:px-6">
        {flow.type === 'idle' && (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="What would you like to log?">
            <button type="button" className={chip} onClick={startBloodPressure}><HeartPulse size={22} className="shrink-0" aria-hidden="true" /> Blood pressure</button>
            <button type="button" className={chip} onClick={startBloodSugar}><Droplets size={22} className="shrink-0" aria-hidden="true" /> Blood sugar</button>
            <button type="button" className={chip} onClick={startWeight}><Scale size={22} className="shrink-0" aria-hidden="true" /> Weight</button>
            <button type="button" className={chip} onClick={startBoughtMeds}><ShoppingBag size={22} className="shrink-0" aria-hidden="true" /> Bought meds</button>
            <button type="button" className={`${chip} col-span-2 border-outline-variant text-on-surface-variant sm:col-span-4`} onClick={onNewChat}><SquarePen size={20} className="shrink-0" aria-hidden="true" /> New chat</button>
          </div>
        )}

        {flow.type === 'sugar-context' && (
          <div className="flex flex-col gap-2">
            <div className="grid grid-cols-3 gap-2" role="group" aria-label="When did you check?">
              {SUGAR_MOMENTS.map(({ id, label, icon: Icon }) => {
                const likely = id === suggestedMoment(catClock.hm);
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => chooseSugarMoment(id)}
                    className={`${likely ? chipSolid : chip} min-h-[84px] flex-col gap-1 px-1.5 text-base leading-tight`}
                  >
                    <Icon size={24} className="shrink-0" aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
            <button type="button" className={cancelChip} onClick={() => resetToIdle(true)}>Cancel</button>
          </div>
        )}

        {flow.type === 'med-select' && (
          <div className="flex flex-col gap-2">
            <div className="grid max-h-[40dvh] grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
              {activeInventory.length === 0 && <p className="p-2 text-base text-on-surface-variant">No medicines are set up yet. Ask your caregiver to add them in the admin console.</p>}
              {activeInventory.map((item) => (
                <button key={item.id} type="button" className={`${chip} min-h-[68px] justify-start gap-3 py-1.5 pl-1.5 text-left`} onClick={() => handleSelectMed(item)}>
                  <MedThumb item={item} size={52} />
                  <span className="min-w-0">
                    <span className="block">{item.name}</span>
                    {item.dose && item.dose !== '—' && <span className="block text-sm font-normal text-on-surface-variant">{item.dose}</span>}
                  </span>
                </button>
              ))}
            </div>
            <button type="button" className={cancelChip} onClick={() => resetToIdle(true)}>Cancel</button>
          </div>
        )}

        {flow.type === 'med-qty' && (
          <div className="flex flex-col gap-2">
            <div className="grid grid-cols-3 gap-2">
              {flow.item.isAsNeeded && (
                <button type="button" className={`${chipSolid} font-mono text-xl`} onClick={() => handleSelectQty(flow.item, 1)}>1</button>
              )}
              {QTY_PRESETS.map((n) => (
                <button key={n} type="button" className={`${chipSolid} font-mono text-xl`} onClick={() => handleSelectQty(flow.item, n)}>{n}</button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className={chip} onClick={() => setFlow({ type: 'med-qty-custom', item: flow.item })}>Other number</button>
              <button type="button" className={cancelChip} onClick={() => resetToIdle(true)}>Cancel</button>
            </div>
          </div>
        )}

        {(flow.type === 'sugar-value' || flow.type === 'weight-entry') && (
          <form onSubmit={flow.type === 'sugar-value' ? handleSaveSugar : handleSaveWeight} className="flex flex-col gap-3">
            <StepHeader title={flow.type === 'sugar-value' ? 'Blood sugar (mmol/L)' : 'Weight (kg)'} />
            {(() => {
              const isSugar = flow.type === 'sugar-value';
              const raw = isSugar ? sugarInput : weightInput;
              const val = Number(raw);
              const [lo, hi] = isSugar ? [1, 40] : [25, 250];
              const unit = isSugar ? 'mmol/L' : 'kg';
              const ready = raw !== '' && Number.isFinite(val) && val >= lo && val <= hi;
              return (
                <>
                  <div className="flex items-center gap-3 rounded-2xl border-2 border-primary bg-surface px-4">
                    <input
                      ref={valueInputRef}
                      type="text"
                      inputMode="decimal"
                      enterKeyHint="done"
                      autoComplete="off"
                      required
                      aria-label={isSugar ? 'Blood sugar in mmol/L' : 'Weight in kilograms'}
                      value={raw}
                      onChange={(e) => (isSugar ? setSugarInput(cleanDecimal(e.target.value, 1)) : setWeightInput(cleanDecimal(e.target.value, 1)))}
                      onKeyDown={submitOnEnter}
                      placeholder={isSugar ? '6.0' : '72.0'}
                      className="min-h-[60px] w-full min-w-0 bg-transparent text-center font-mono text-3xl font-bold text-on-surface tabular-nums focus:outline-none"
                    />
                    <span className="shrink-0 text-lg font-semibold text-on-surface-variant" aria-hidden="true">{unit}</span>
                  </div>
                  {raw === '' ? (
                    <LiveHint tone="idle">{isSugar ? 'Type the number shown on your meter.' : 'Type the number shown on the scale.'}</LiveHint>
                  ) : ready ? (
                    <LiveHint tone="ok">Ready to save: {val.toFixed(1)} {unit}</LiveHint>
                  ) : (
                    <LiveHint tone="check">
                      {isSugar ? 'Blood sugar is usually between 1 and 40. Please check the number.' : 'Please check the number: weight should be between 25 and 250 kg.'}
                    </LiveHint>
                  )}
                  {TimeRow}
                  <button type="submit" disabled={!ready} className={`${saveBtn} disabled:opacity-40`}>
                    {ready ? `Save ${val.toFixed(1)} ${unit}` : 'Save'}
                  </button>
                </>
              );
            })()}
          </form>
        )}

        {flow.type === 'bp-entry' && (
          <form onSubmit={handleSaveBP} className="flex flex-col gap-3">
            <StepHeader title="Blood pressure (mmHg)" />
            <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
              <label className="flex min-w-0 flex-col gap-1 text-base font-semibold text-on-surface-variant">
                Top number
                <input
                  ref={valueInputRef}
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  enterKeyHint="next"
                  autoComplete="off"
                  required
                  placeholder="120"
                  value={sysInput}
                  onChange={(e) => {
                    const v = cleanInt(e.target.value, 3);
                    setSysInput(v);
                    // Top numbers have 3 digits (or 2 when low): move on by itself after 3.
                    if (v.length === 3) diaInputRef.current?.focus();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      diaInputRef.current?.focus();
                    }
                  }}
                  className={fieldClass}
                />
              </label>
              <span className="pb-3 font-mono text-3xl text-on-surface-variant" aria-hidden="true">/</span>
              <label className="flex min-w-0 flex-col gap-1 text-base font-semibold text-on-surface-variant">
                Bottom number
                <input
                  ref={diaInputRef}
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  enterKeyHint="done"
                  autoComplete="off"
                  required
                  placeholder="80"
                  value={diaInput}
                  onChange={(e) => setDiaInput(cleanInt(e.target.value, 3))}
                  onKeyDown={submitOnEnter}
                  className={fieldClass}
                />
              </label>
            </div>
            {(() => {
              const sys = Number(sysInput);
              const dia = Number(diaInput);
              const sysOk = sysInput !== '' && sys >= 50 && sys <= 260;
              const diaOk = diaInput !== '' && dia >= 30 && dia <= 160;
              const ready = sysOk && diaOk && sys > dia;
              let hint: React.ReactNode;
              if (!sysInput && !diaInput) hint = <LiveHint tone="idle">Type the two big numbers from your monitor.</LiveHint>;
              else if (sysInput && !sysOk && sysInput.length >= 2) hint = <LiveHint tone="check">The top number is usually between 50 and 260. Please check it.</LiveHint>;
              else if (diaInput && !diaOk && diaInput.length >= 2) hint = <LiveHint tone="check">The bottom number is usually between 30 and 160. Please check it.</LiveHint>;
              else if (sysOk && diaOk && sys <= dia) hint = <LiveHint tone="check">The top number is usually the bigger one. Please check they’re the right way round.</LiveHint>;
              else if (ready) hint = <LiveHint tone="ok">Ready to save: {sys}/{dia} mmHg</LiveHint>;
              else hint = <LiveHint tone="idle">{sysOk ? 'Now the bottom number.' : 'Top number first.'}</LiveHint>;
              return (
                <>
                  {hint}
                  {TimeRow}
                  <button type="submit" disabled={!ready} className={`${saveBtn} disabled:opacity-40`}>
                    {ready ? `Save ${sys}/${dia}` : 'Save'}
                  </button>
                </>
              );
            })()}
          </form>
        )}

        {flow.type === 'med-qty-custom' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSelectQty(flow.item, Number(customQtyInput));
            }}
            className="flex flex-col gap-3"
          >
            <StepHeader title="How many in the pack?" />
            <input ref={valueInputRef} type="text" inputMode="numeric" pattern="[0-9]*" enterKeyHint="next" autoComplete="off" required placeholder="0" aria-label="Pack quantity" value={customQtyInput} onChange={(e) => setCustomQtyInput(cleanInt(e.target.value, 4))} onKeyDown={submitOnEnter} className={fieldClass} />
            <button type="submit" disabled={!(Number(customQtyInput) > 0)} className={`${saveBtn} disabled:opacity-40`}>
              {Number(customQtyInput) > 0 ? `Next · ${Number(customQtyInput)} in the pack` : 'Next'}
            </button>
          </form>
        )}

        {flow.type === 'med-cost' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleFinishPurchase(false);
            }}
            className="flex flex-col gap-3"
          >
            <StepHeader title="How much did it cost?" />
            <div className="flex items-center gap-3 rounded-2xl border-2 border-primary bg-surface px-4">
              {getCurrencySymbol() && <span className="text-xl font-semibold text-primary" aria-hidden="true">{getCurrencySymbol()}</span>}
              <input ref={valueInputRef} id="purchase-cost" aria-label="Cost" type="text" inputMode="decimal" enterKeyHint="done" autoComplete="off" placeholder="0.00" value={costInput} onChange={(e) => setCostInput(cleanDecimal(e.target.value, 2))} onKeyDown={submitOnEnter} className="min-h-[56px] w-full bg-transparent font-mono text-2xl font-bold text-on-surface tabular-nums focus:outline-none" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => handleFinishPurchase(true)} className={chip}>Skip</button>
              <button type="submit" className={saveBtn}>Save</button>
            </div>
          </form>
        )}

      </footer>
    </div>
  );
};
