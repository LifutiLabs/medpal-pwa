import { useState } from 'react';
import { KeyRound, LoaderCircle } from 'lucide-react';

interface WelcomeScreenProps {
  onLogin: () => Promise<void>;
  onOpenDemo?: () => void;
}

export function WelcomeScreen({ onLogin, onOpenDemo }: WelcomeScreenProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const signIn = async () => {
    setError('');
    setBusy(true);
    try {
      await onLogin();
    } catch (err) {
      setError(onOpenDemo
        ? 'Pocket ID sign-in is not configured for this copy. You can explore the local demo below.'
        : err instanceof Error && err.message.startsWith('Use a verified')
          ? err.message
          : 'Could not sign in with Pocket ID. Check that the sign-in window opened, then try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main aria-labelledby="welcome-title" className="fixed inset-0 flex items-center justify-center overflow-y-auto bg-background px-5 py-10 text-on-background">
      <div className="w-full max-w-sm text-center">
        <img src="/medpal-icon.png" alt="" width={88} height={88} className="mx-auto size-[88px] rounded-[22px] object-cover shadow-md" />
        <h1 id="welcome-title" className="mt-5 font-headline text-[clamp(2rem,8vw,2.5rem)] font-bold leading-tight tracking-tight">MedPal Logger</h1>
        <p className="mx-auto mt-5 max-w-[28ch] text-base leading-relaxed text-on-surface-variant">Daily vitals, medications, and caregiver reports in one place.</p>
        <button type="button" onClick={signIn} disabled={busy} aria-busy={busy} className="mt-8 flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-full bg-primary px-5 py-3 font-semibold leading-snug text-on-primary shadow-sm transition-opacity hover:opacity-95 active:opacity-90 focus-visible:outline-primary disabled:cursor-wait disabled:opacity-75">
          {busy ? <LoaderCircle className="size-5 shrink-0 animate-spin" aria-hidden="true" /> : <KeyRound className="size-5 shrink-0" aria-hidden="true" />}
          {busy ? 'Waiting for Pocket ID…' : 'Sign in with Pocket ID'}
        </button>
        <p className="mt-4 text-[13px] leading-relaxed text-on-surface-variant">Private access for authorized family &amp; caregivers.</p>
        {error && <p role="alert" className="mt-4 rounded-xl bg-error-container p-3 text-sm text-on-error-container">{error}</p>}
        {onOpenDemo && <button type="button" onClick={onOpenDemo} className="mt-3 inline-flex min-h-[44px] items-center px-3 text-sm font-semibold text-on-surface-variant underline underline-offset-4 hover:text-primary">Explore local demo</button>}
      </div>
    </main>
  );
}
