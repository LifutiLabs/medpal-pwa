import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, HeartPulse, History, MessageCircle, Settings as SettingsIcon, SquarePen } from 'lucide-react';
import { useConfirm } from './components/ConfirmSheet';
import { summarisePeriod } from './utils/reports';
import { refreshEverything } from './utils/appRefresh';
import { getCurrencySymbol, setCurrencySymbol } from './utils/currency';
import { Toaster, toast } from 'sonner';
import { AdminConsoleView } from './components/AdminConsoleView';
import { ChatAssistantView } from './components/ChatAssistantView';
import { HistoryView } from './components/HistoryView';
import { MyStatsView } from './components/MyStatsView';
import { SettingsView, type TextSize } from './components/SettingsView';
import { WelcomeScreen } from './components/WelcomeScreen';
import { useCareData } from './hooks/useCareData';
import { useOnlineStatus } from './hooks/usePWAInstall';
import { POCKETBASE_URL } from './lib/pocketbase';
import { formatReadableDateTime } from './utils/clinical';
import type { HealthReading } from './types/health';

type ScreenView = 'chat' | 'stats' | 'history' | 'settings' | 'admin';

interface NavItem {
  id: ScreenView;
  label: string;
  icon: typeof MessageCircle;
}

export default function App() {
  const [screen, setScreen] = useState<ScreenView>('chat');
  const [demoOpen, setDemoOpen] = useState(false);
  const isOnline = useOnlineStatus();
  const mainRef = useRef<HTMLElement>(null);
  const [lastMain, setLastMain] = useState<'chat' | 'stats'>('chat');
  const [confirm, confirmSheet] = useConfirm();
  // Kept in App state so every screen re-renders with the new symbol.
  const [currency, setCurrency] = useState(getCurrencySymbol);
  const [textSize, setTextSize] = useState<TextSize>(() => {
    const saved = typeof window !== 'undefined' ? window.localStorage.getItem('medpal-text-size') : null;
    return saved === 'large' || saved === 'xlarge' ? saved : 'normal';
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-text-size', textSize);
    try {
      window.localStorage.setItem('medpal-text-size', textSize);
    } catch {
      // ignore
    }
  }, [textSize]);

  const {
    state, realState, demoDataEnabled, setDemoDataEnabled, canLog, viewerEditUntil, setViewerEditUntil, theme, setTheme, isAuthenticated, userRole, userDisplayName, greetingName, isSyncing, lastSyncedAt, syncError,
    collectionsMissing, pendingSyncCount, activeChat, setActiveChat, chatArchives, archiveAndClearChat, deleteChatArchive,
    login, logout, setPreferredName, setHealthTargets, syncFromPocketBase, flushSyncQueue, addHealthReading, deleteReading,
    logPurchase, updateStockCount, updateMedicationSchedule, addMedication,
  } = useCareData();

  const isDemo = !POCKETBASE_URL && demoOpen;
  if (!isAuthenticated && !isDemo) {
    return <WelcomeScreen onLogin={login} onOpenDemo={!POCKETBASE_URL ? () => setDemoOpen(true) : undefined} />;
  }

  const isAdmin = userRole === 'admin';
  const canChat = isDemo || canLog;
  const requested = screen === 'admin' && !isAdmin ? 'settings' : screen;
  const activeScreen: ScreenView = !canChat && requested === 'chat' ? 'stats' : requested;
  const syncStatus = isDemo
    ? 'Demo mode'
    : !isOnline
      ? 'Offline · will sync later'
      : collectionsMissing
        ? 'Not synced yet'
        : isSyncing
          ? 'Syncing…'
          : pendingSyncCount > 0
            ? 'Waiting to sync'
            : 'Synced';
  const chatStatus = demoDataEnabled ? `${syncStatus} · Sample data on` : syncStatus;

  const navItems: NavItem[] = [
    ...(canChat ? [{ id: 'chat' as const, label: 'Chat', icon: MessageCircle }] : []),
    { id: 'stats', label: 'My health', icon: HeartPulse },
  ];
  // Sub-screens keep their parent tab lit: Past chats → Chat, Admin → Settings.
  // Settings and Admin are reached from the header and return to the last main tab.
  const navHighlight: ScreenView = activeScreen === 'history' ? 'chat' : activeScreen === 'settings' || activeScreen === 'admin' ? lastMain : activeScreen;
  const screenTitle: Record<ScreenView, string> = {
    chat: 'MedPal',
    stats: 'My health',
    history: 'Past chats',
    settings: 'Settings',
    admin: 'Caregiver admin',
  };

  const startNewChat = async () => {
    const hasActivity = activeChat.some((m) => m.sender === 'user');
    if (!hasActivity) {
      toast('You’re already in a fresh chat.');
      return;
    }
    const ok = await confirm({
      icon: <SquarePen size={30} aria-hidden="true" />,
      title: 'Start a fresh chat?',
      message: 'This conversation will be kept safely in Past chats, and all your readings stay just as they are.',
      confirmLabel: 'Yes, start fresh',
      cancelLabel: 'Keep this chat',
    });
    if (ok) {
      archiveAndClearChat(activeChat);
      toast.success('New chat started');
    }
  };

  const navigate = (target: ScreenView) => {
    if (target === 'chat' || target === 'stats') setLastMain(target);
    setScreen(target);
    mainRef.current?.scrollTo({ top: 0 });
  };

  const share = async () => {
    // Last 7 days, real data only (sample data is never shared).
    const sum = summarisePeriod(realState, 7);
    const latestOf = (pick: (r: HealthReading) => boolean) =>
      [...realState.readings].sort((x, y) => y.timestamp.localeCompare(x.timestamp)).find(pick);
    const lastBp = latestOf((r) => r.systolic !== undefined && r.diastolic !== undefined);
    const lastSugar = latestOf((r) => r.glucoseMmol !== undefined);
    const text = [
      'MedPal summary: last 7 days',
      sum.bp && `Blood pressure: average ${sum.bp.avgSys}/${sum.bp.avgDia} mmHg (${sum.bp.count} readings, ${sum.bp.inTarget} in target). Latest ${lastBp!.systolic}/${lastBp!.diastolic}, ${formatReadableDateTime(lastBp!.timestamp)}`,
      sum.sugar &&
        `Blood sugar: ${[
          sum.sugar.fastingAvg !== null && `before breakfast avg ${sum.sugar.fastingAvg.toFixed(1)}`,
          sum.sugar.postMealAvg !== null && `after meals avg ${sum.sugar.postMealAvg.toFixed(1)}`,
        ].filter(Boolean).join(', ')} mmol/L (${sum.sugar.count} readings, ${sum.sugar.inTarget} in target). Latest ${lastSugar!.glucoseMmol!.toFixed(1)}, ${formatReadableDateTime(lastSugar!.timestamp)}`,
      sum.weight && `Weight: ${sum.weight.latest.toFixed(1)} kg${sum.weight.change !== null && Math.abs(sum.weight.change) >= 0.1 ? ` (${sum.weight.change > 0 ? '+' : ''}${sum.weight.change.toFixed(1)} kg this week)` : ''}`,
      !sum.bp && !sum.sugar && !sum.weight && 'No readings in the last 7 days.',
    ].filter(Boolean).join('\n');
    try {
      if (navigator.share) await navigator.share({ title: 'MedPal Logger Summary', text });
      else {
        await navigator.clipboard.writeText(text);
        toast.success('Summary copied');
      }
    } catch (error) {
      if (!(error instanceof Error && error.name === 'AbortError')) toast.error('Could not share the summary.');
    }
  };

  const headerBtn =
    'flex min-h-[52px] min-w-[60px] flex-col items-center justify-center rounded-xl px-2 text-[0.7rem] font-semibold hover:bg-on-primary/10';

  const chartTargets = {
    bpSystolic: state.bpTarget.systolic,
    bpDiastolic: state.bpTarget.diastolic,
    fastingMax: state.glucoseTargets.fastingMax,
    postMealMax: state.glucoseTargets.postMealMax,
    weightGoal: state.weightTargetKg,
  };

  return (
    <div className="fixed inset-0 flex flex-col overflow-hidden bg-background text-on-background print:static print:h-auto print:overflow-visible">
      <Toaster
        position="top-center"
        theme={theme === 'dark' ? 'dark' : 'light'}
        toastOptions={{
          style: {
            background: 'var(--color-surface)',
            color: 'var(--color-on-surface)',
            border: '1px solid var(--color-outline-variant)',
            fontSize: '1rem',
          },
        }}
      />
      {confirmSheet}
      <header className="no-print relative z-20 shrink-0 bg-primary text-on-primary pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex min-h-[64px] max-w-3xl items-center gap-3 px-3 sm:px-5">
          {activeScreen === 'history' || activeScreen === 'admin' || activeScreen === 'settings' ? (
            <button
              type="button"
              aria-label="Back"
              onClick={() => navigate(activeScreen === 'history' ? 'chat' : activeScreen === 'admin' ? 'settings' : canChat ? lastMain : 'stats')}
              className="grid size-[48px] shrink-0 place-items-center rounded-full hover:bg-on-primary/10"
            >
              <ArrowLeft size={24} aria-hidden="true" />
            </button>
          ) : (
            <img src="/medpal-icon.png" alt="" width={44} height={44} className="size-[44px] shrink-0 rounded-full bg-surface object-cover" />
          )}
          <div className="min-w-0 flex-1 leading-tight">
            <h1 className="truncate font-headline text-xl font-bold">{screenTitle[activeScreen]}</h1>
            {activeScreen === 'chat' && <p className="truncate text-sm opacity-90">{chatStatus}</p>}
          </div>
          {(activeScreen === 'chat' || activeScreen === 'stats') && (
            <div className="flex shrink-0 items-center gap-1">
              {activeScreen === 'chat' && (
                <button type="button" onClick={() => navigate('history')} className={headerBtn}>
                  <History size={22} aria-hidden="true" /> Past chats
                </button>
              )}
              <button type="button" onClick={() => navigate('settings')} className={headerBtn}>
                <SettingsIcon size={22} aria-hidden="true" /> Settings
              </button>
            </div>
          )}
        </div>
      </header>

      <main
        ref={mainRef}
        aria-label={navItems.find((n) => n.id === navHighlight)?.label ?? 'MedPal Logger'}
        className={`min-h-0 min-w-0 flex-1 ${activeScreen === 'chat' ? 'overflow-hidden' : 'overflow-y-auto overflow-x-hidden'}`}
      >
        {canChat && (
          <div className="h-full" hidden={activeScreen !== 'chat'}>
            <ChatAssistantView
              preferredName={greetingName}
              inventory={state.inventory}
              readings={state.readings}
              bpTarget={state.bpTarget}
              glucoseTargets={state.glucoseTargets}
              activeChat={activeChat}
              setActiveChat={setActiveChat}
              onAddReading={addHealthReading}
              onLogPurchase={logPurchase}
              onNewChat={startNewChat}
              visible={activeScreen === 'chat'}
            />
          </div>
        )}
        {activeScreen === 'stats' && <MyStatsView state={state} reportState={realState} onShare={share} sampleDataOn={demoDataEnabled} />}
        {activeScreen === 'history' && (
          <HistoryView chatArchives={chatArchives} onDeleteArchive={deleteChatArchive} />
        )}
        {activeScreen === 'settings' && (
          <SettingsView
            theme={theme}
            onSelectTheme={setTheme}
            textSize={textSize}
            onSelectTextSize={setTextSize}
            greetingName={greetingName}
            onSetGreetingName={(name) => {
              setPreferredName(name);
              toast.success(name.trim() ? `I’ll greet you as ${name.trim()}` : 'Greeting name removed');
            }}
            currencySymbol={currency}
            onSetCurrencySymbol={(next) => {
              setCurrency(setCurrencySymbol(next));
              toast.success('Currency updated');
            }}
            userDisplayName={userDisplayName}
            isAuthenticated={isAuthenticated}
            isDemo={isDemo}
            isOnline={isOnline}
            isSyncing={isSyncing}
            syncError={syncError}
            collectionsMissing={collectionsMissing}
            pendingSyncCount={pendingSyncCount}
            lastSyncedAt={lastSyncedAt}
            isAdmin={isAdmin}
            onRefresh={() =>
              void refreshEverything({
                upload: isAuthenticated ? () => flushSyncQueue(true) : undefined,
                download: isAuthenticated ? () => syncFromPocketBase(true) : undefined,
              })
            }
            onOpenAdmin={() => navigate('admin')}
            onLogout={() => { navigate(canChat ? 'chat' : 'stats'); logout(); }}
            onExitDemo={isDemo ? () => { setDemoOpen(false); setScreen('chat'); } : undefined}
          />
        )}
        {activeScreen === 'admin' && (
          <AdminConsoleView
            state={state} realState={realState} demoDataEnabled={demoDataEnabled} onToggleDemoData={setDemoDataEnabled}
            viewerEditUntil={viewerEditUntil} onViewerEditUntilChange={setViewerEditUntil}
            isAuthenticated={isAuthenticated}
            onUpdateStock={updateStockCount} onUpdateMedicationSchedule={updateMedicationSchedule}
            onAddMedication={addMedication} onDeleteReading={deleteReading}
            chartTargets={chartTargets}
            onSetHealthTargets={setHealthTargets}
          />
        )}
      </main>

      {navItems.length > 1 && (
      <nav
        aria-label="Primary"
        className="no-print z-20 shrink-0 border-t border-outline-variant bg-surface pb-[env(safe-area-inset-bottom)]"
      >
        <div className="mx-auto flex max-w-3xl items-stretch gap-1 px-2 py-1.5">
          {navItems.map(({ id, label, icon: Icon }) => {
            const active = navHighlight === id;
            return (
              <button
                key={id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => navigate(id)}
                className={`flex flex-1 cursor-pointer flex-col items-center justify-center min-h-[60px] gap-0.5 rounded-2xl py-1.5 text-[0.8rem] font-bold transition-colors focus-visible:outline-2 focus-visible:outline-primary ${
                  active ? 'bg-primary-container text-on-primary-container' : 'text-on-surface-variant hover:bg-surface-container'
                }`}
              >
                <Icon size={26} aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
      )}
    </div>
  );
}
