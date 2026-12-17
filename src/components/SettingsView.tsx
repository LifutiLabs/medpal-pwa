import { useState } from 'react';
import { Check, LogOut, RefreshCw, RotateCcw, ShieldAlert, SlidersHorizontal } from 'lucide-react';
import { useConfirm } from './ConfirmSheet';
import { forceRefreshApp } from '../utils/appRefresh';
import type { AppThemeId } from '../types/health';
import { PWAInstallButton } from './PWAControls';

const THEME_OPTIONS = [
  { id: 'teal', name: 'Teal', swatch: '#0F766E' },
  { id: 'blue', name: 'Blue', swatch: '#1D4ED8' },
  { id: 'plum', name: 'Plum', swatch: '#6D28D9' },
  { id: 'dark', name: 'Dark', swatch: '#0F172A' },
] as const;

export type TextSize = 'normal' | 'large' | 'xlarge';

const TEXT_SIZES: { id: TextSize; label: string; sample: string }[] = [
  { id: 'normal', label: 'Normal', sample: 'text-[18px]' },
  { id: 'large', label: 'Large', sample: 'text-[21px]' },
  { id: 'xlarge', label: 'Extra large', sample: 'text-[24px]' },
];

interface SettingsViewProps {
  theme: AppThemeId;
  onSelectTheme: (theme: AppThemeId) => void;
  textSize: TextSize;
  onSelectTextSize: (size: TextSize) => void;
  greetingName: string;
  onSetGreetingName: (name: string) => void;
  currencySymbol: string;
  onSetCurrencySymbol: (symbol: string) => void;
  userDisplayName: string;
  isAuthenticated: boolean;
  isDemo: boolean;
  isOnline: boolean;
  isSyncing: boolean;
  syncError: string | null;
  collectionsMissing: boolean;
  pendingSyncCount: number;
  lastSyncedAt: string | null;
  isAdmin: boolean;
  onSyncNow: () => void;
  onOpenAdmin: () => void;
  onLogout: () => void;
  onExitDemo?: () => void;
}

const sectionClass = 'flex flex-col gap-3 rounded-2xl border border-outline-variant bg-surface p-5';
const rowButton =
  'inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-xl border border-outline-variant bg-surface px-5 text-base font-semibold text-on-surface hover:bg-surface-container disabled:opacity-50';
const SCHEMA_MISSING_TEXT =
  "The server isn't set up for MedPal yet, so your entries are being kept on this phone. Ask your caregiver to finish the server setup.";

function choiceClass(selected: boolean) {
  return `flex min-h-[60px] w-full cursor-pointer items-center gap-3 rounded-xl border-2 px-4 py-2 text-left font-semibold transition-colors ${
    selected ? 'border-primary bg-primary-container text-on-primary-container' : 'border-outline-variant bg-surface text-on-surface hover:bg-surface-container'
  }`;
}

export function SettingsView({
  theme,
  onSelectTheme,
  textSize,
  onSelectTextSize,
  greetingName,
  onSetGreetingName,
  currencySymbol,
  onSetCurrencySymbol,
  userDisplayName,
  isAuthenticated,
  isDemo,
  isOnline,
  isSyncing,
  syncError,
  collectionsMissing,
  pendingSyncCount,
  lastSyncedAt,
  isAdmin,
  onSyncNow,
  onOpenAdmin,
  onLogout,
  onExitDemo,
}: SettingsViewProps) {
  const [currencyInput, setCurrencyInput] = useState(currencySymbol);
  const [nameInput, setNameInput] = useState(greetingName);
  const [confirm, confirmSheet] = useConfirm();
  const problem = collectionsMissing ? syncError || SCHEMA_MISSING_TEXT : !isOnline ? null : syncError;
  const allSaved = !isDemo && isOnline && !problem && pendingSyncCount === 0;
  const syncLine = isDemo
    ? 'Demo mode: entries stay on this device.'
    : !isOnline
      ? `You're offline. ${pendingSyncCount > 0 ? `${pendingSyncCount} entries will sync when you're back online.` : 'New entries will sync when you’re back online.'}`
      : isSyncing
        ? 'Syncing…'
        : allSaved
          ? 'Synced. Everything is up to date.'
          : `${pendingSyncCount} entries waiting to sync.`;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-4 py-5 sm:px-6">
      {/* Text size: the most important comfort setting for older readers */}
      <section className={sectionClass} aria-labelledby="text-size-title">
        <h2 id="text-size-title" className="font-headline text-xl font-bold text-on-surface">Text size</h2>
        <div className="grid grid-cols-1 gap-2">
          {TEXT_SIZES.map(({ id, label, sample }) => (
            <button key={id} type="button" aria-pressed={textSize === id} onClick={() => onSelectTextSize(id)} className={choiceClass(textSize === id)}>
              <span className={`flex-1 ${sample}`}>{label}</span>
              {textSize === id && <Check className="size-5 shrink-0" aria-hidden="true" />}
            </button>
          ))}
        </div>
      </section>

      <section className={sectionClass} aria-labelledby="appearance-title">
        <h2 id="appearance-title" className="font-headline text-xl font-bold text-on-surface">Colours</h2>
        <div className="grid grid-cols-2 gap-2">
          {THEME_OPTIONS.map(({ id, name, swatch }) => (
            <button key={id} type="button" onClick={() => onSelectTheme(id)} aria-pressed={theme === id} className={choiceClass(theme === id)}>
              <span className="size-6 shrink-0 rounded-full border border-outline" style={{ backgroundColor: swatch }} aria-hidden="true" />
              <span className="flex-1">{name}</span>
              {theme === id && <Check className="size-5 shrink-0" aria-hidden="true" />}
            </button>
          ))}
        </div>
      </section>

      <section className={sectionClass} aria-labelledby="name-title">
        <h2 id="name-title" className="font-headline text-xl font-bold text-on-surface">Your name</h2>
        <p className="text-base text-on-surface-variant">What MedPal calls you, like “Good morning, {nameInput.trim() || 'friend'}!”. Just for you on this phone.</p>
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            onSetGreetingName(nameInput);
          }}
        >
          <input
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            maxLength={40}
            aria-label="Your name"
            autoComplete="given-name"
            className="min-h-[56px] min-w-0 flex-1 rounded-xl border border-outline bg-surface px-3 text-lg text-on-surface"
          />
          <button type="submit" disabled={nameInput.trim() === greetingName} className="min-h-[56px] rounded-xl bg-primary px-5 text-base font-semibold text-on-primary disabled:opacity-40">Save</button>
        </form>
      </section>

      <section className={sectionClass} aria-labelledby="currency-title">
        <h2 id="currency-title" className="font-headline text-xl font-bold text-on-surface">Currency</h2>
        <p className="text-base text-on-surface-variant">The symbol shown on medicine prices, like K for kwacha.</p>
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            onSetCurrencySymbol(currencyInput);
          }}
        >
          <input
            value={currencyInput}
            onChange={(e) => setCurrencyInput(e.target.value)}
            maxLength={4}
            aria-label="Currency symbol"
            className="min-h-[56px] w-24 rounded-xl border border-outline bg-surface px-3 text-center text-xl font-bold text-on-surface"
          />
          <span className="flex-1 font-mono text-lg text-on-surface-variant" aria-hidden="true">{currencyInput.trim()}240.00</span>
          <button type="submit" disabled={currencyInput.trim() === currencySymbol} className="min-h-[56px] rounded-xl bg-primary px-5 text-base font-semibold text-on-primary disabled:opacity-40">Save</button>
        </form>
      </section>

      <section className={sectionClass} aria-labelledby="sync-title">
        <h2 id="sync-title" className="font-headline text-xl font-bold text-on-surface">Sync</h2>
        <p role="status" className="flex items-start gap-2 text-base text-on-surface">
          <span className={`mt-2 size-3 shrink-0 rounded-full ${allSaved ? 'bg-success' : 'bg-warning'}`} aria-hidden="true" />
          <span>{syncLine}</span>
        </p>
        {!isDemo && lastSyncedAt && (
          <p className="text-base text-on-surface-variant">Last synced {new Date(lastSyncedAt).toLocaleString()}</p>
        )}
        {problem && (
          <p className="flex items-start gap-2 rounded-xl border border-warning-border bg-warning-container p-3 text-base text-on-warning-container">
            <ShieldAlert className="mt-1 size-5 shrink-0" aria-hidden="true" />
            <span>{problem}</span>
          </p>
        )}
        {!isDemo && (
          <button type="button" disabled={!isAuthenticated || isSyncing || !isOnline} onClick={onSyncNow} className={rowButton}>
            <RefreshCw className={`size-5 ${isSyncing ? 'animate-spin' : ''}`} aria-hidden="true" /> Sync now
          </button>
        )}
      </section>

      <section className={sectionClass} aria-labelledby="refresh-title">
        {confirmSheet}
        <h2 id="refresh-title" className="font-headline text-xl font-bold text-on-surface">App not working right?</h2>
        <p className="text-base text-on-surface-variant">
          If the app looks old, stays blank or keeps reloading, refresh it. This loads the newest version. Your entries stay safe, including any still waiting to sync.
        </p>
        <button
          type="button"
          className={rowButton}
          onClick={async () => {
            const ok = await confirm({
              icon: <RotateCcw size={28} aria-hidden="true" />,
              title: 'Refresh the app?',
              message: 'MedPal will reload with the newest version. Nothing you entered is lost.',
              confirmLabel: 'Refresh now',
              cancelLabel: 'Not now',
            });
            if (ok) await forceRefreshApp();
          }}
        >
          <RotateCcw className="size-5" aria-hidden="true" /> Refresh the app
        </button>
        <p className="text-sm text-on-surface-variant">
          Can’t reach this screen? Open the app’s web address with <span className="font-mono">?refresh</span> on the end.
        </p>
      </section>

      <section className={sectionClass} aria-labelledby="account-title">
        <h2 id="account-title" className="font-headline text-xl font-bold text-on-surface">Account</h2>
        {isAuthenticated && userDisplayName && <p className="wrap-anywhere text-base text-on-surface-variant">Signed in as {userDisplayName}</p>}
        {isDemo && <p className="text-base text-on-surface-variant">Local demo, no account connected.</p>}
        <div className="flex flex-col gap-2">
          {isAdmin && (
            <button type="button" onClick={onOpenAdmin} className={rowButton}>
              <SlidersHorizontal className="size-5" aria-hidden="true" /> Caregiver admin
            </button>
          )}
          <PWAInstallButton />
          {isAuthenticated && (
            <button type="button" onClick={onLogout} className={rowButton}>
              <LogOut className="size-5" aria-hidden="true" /> Sign out
            </button>
          )}
          {isDemo && onExitDemo && (
            <button type="button" onClick={onExitDemo} className={rowButton}>
              Exit demo
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
