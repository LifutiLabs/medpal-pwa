import React, { useState } from 'react';
import { Download, Share, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-2 rounded-full bg-primary-container text-on-primary-container font-label font-semibold text-base hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
      >
        <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-2 rounded-full border border-outline-variant bg-surface text-on-surface font-label font-semibold text-base hover:bg-surface-container transition-colors whitespace-nowrap shrink-0"
        >
          <Share className="w-4 h-4 shrink-0 text-primary" aria-hidden="true" />
          <span>Install App</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/40 p-4">
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="ios-install-title"
              className="w-full max-w-sm rounded-3xl bg-surface border border-outline-variant p-6 shadow-xl flex flex-col gap-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 id="ios-install-title" className="font-headline text-xl font-bold text-on-surface">
                  Install MedPal Logger
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="min-h-[48px] px-4 rounded-full border border-outline-variant text-on-surface font-semibold text-base inline-flex items-center gap-1.5 hover:bg-surface-container"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                  <span>Close</span>
                </button>
              </div>
              <ol className="flex flex-col gap-2 text-[18px] text-on-surface-variant list-decimal pl-5">
                <li>
                  Tap the <strong className="text-on-surface">Share</strong> button in your Safari toolbar.
                </li>
                <li>
                  Scroll down and tap <strong className="text-on-surface">Add to Home Screen</strong>.
                </li>
                <li>
                  Tap <strong className="text-on-surface">Add</strong> to save MedPal Logger on your home screen.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="min-h-[56px] w-full rounded-full bg-primary text-on-primary font-semibold text-[18px] hover:bg-on-primary-container transition-colors"
              >
                Got It
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed top-20 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 rounded-full bg-warning-container border border-warning-border px-5 py-2.5 text-base font-semibold text-on-warning-container shadow-md"
    >
      <WifiOff className="w-5 h-5 shrink-0" aria-hidden="true" />
      <span>Offline Mode — Saved on this device</span>
    </div>
  );
};
