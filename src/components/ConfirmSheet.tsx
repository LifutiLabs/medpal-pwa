import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

export interface ConfirmOptions {
  title: string;
  message?: ReactNode;
  icon?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'primary' | 'danger';
}

/**
 * A calm, in-app confirmation (bottom sheet on phones) instead of the browser's
 * alarming confirm() box. Usage: const [confirm, sheet] = useConfirm(); render {sheet}.
 */
export function useConfirm(): [(opts: ConfirmOptions) => Promise<boolean>, ReactNode] {
  const [opts, setOpts] = useState<ConfirmOptions | null>(null);
  const resolver = useRef<((ok: boolean) => void) | null>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);

  const confirm = useCallback((next: ConfirmOptions) => {
    setOpts(next);
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const close = (ok: boolean) => {
    resolver.current?.(ok);
    resolver.current = null;
    setOpts(null);
  };

  useEffect(() => {
    if (!opts) return;
    confirmRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [opts]);

  const sheet = opts ? (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-on-surface/40 sm:items-center sm:p-4" onClick={() => close(false)}>
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        onClick={(e) => e.stopPropagation()}
        className="flex w-full max-w-md flex-col items-center gap-3 rounded-t-3xl bg-surface px-6 pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center shadow-xl sm:rounded-3xl"
      >
        {opts.icon && <div className="grid size-16 place-items-center rounded-full bg-primary-container text-on-primary-container">{opts.icon}</div>}
        <h2 id="confirm-title" className="font-headline text-2xl font-bold text-on-surface">{opts.title}</h2>
        {opts.message && <div className="text-lg leading-snug text-on-surface-variant">{opts.message}</div>}
        <div className="mt-2 grid w-full gap-2">
          <button
            ref={confirmRef}
            type="button"
            onClick={() => close(true)}
            className={`min-h-[58px] rounded-2xl px-5 text-lg font-bold ${opts.tone === 'danger' ? 'bg-error text-on-error' : 'bg-primary text-on-primary'}`}
          >
            {opts.confirmLabel}
          </button>
          <button type="button" onClick={() => close(false)} className="min-h-[54px] rounded-2xl px-5 text-lg font-semibold text-on-surface-variant hover:bg-surface-container">
            {opts.cancelLabel ?? 'Not now'}
          </button>
        </div>
      </div>
    </div>
  ) : null;

  return [confirm, sheet];
}
