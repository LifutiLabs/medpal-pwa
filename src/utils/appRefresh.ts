/**
 * Force-refresh helpers for when the installed app gets stuck (old version,
 * blank screen, or a reload loop).
 *
 * - forceRefreshApp(): removes the offline copy of the app (service worker +
 *   caches) and reloads the latest version from the server. Entries saved on this
 *   device, including ones still waiting to sync, are kept: they live in
 *   localStorage, which is not touched.
 * - Visiting the app with ?refresh in the address does the same before the app
 *   even starts, so it works when the app can't reach Settings.
 */

export async function forceRefreshApp(): Promise<void> {
  try {
    const regs = (await navigator.serviceWorker?.getRegistrations?.()) ?? [];
    await Promise.all(regs.map((r) => r.unregister()));
  } catch {
    // ignore
  }
  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
  } catch {
    // ignore
  }
  try {
    sessionStorage.removeItem(LOOP_KEY);
  } catch {
    // ignore
  }
  // Same page without ?refresh, with a cache-busting stamp the server ignores.
  const url = new URL(window.location.href);
  url.searchParams.delete('refresh');
  url.searchParams.set('v', Date.now().toString(36));
  window.location.replace(url.toString());
}

const LOOP_KEY = 'medpal-load-times';

/**
 * Detects a reload loop: 4 or more page loads within 20 seconds.
 * When that happens the app skips the automatic updater for this tab, which is
 * what normally triggers repeated reloads.
 */
export function isInReloadLoop(): boolean {
  try {
    const now = Date.now();
    const times: number[] = JSON.parse(sessionStorage.getItem(LOOP_KEY) || '[]').filter((t: number) => now - t < 20_000);
    times.push(now);
    sessionStorage.setItem(LOOP_KEY, JSON.stringify(times));
    return times.length >= 4;
  } catch {
    return false;
  }
}

export function refreshRequestedInUrl(): boolean {
  return new URLSearchParams(window.location.search).has('refresh');
}

// --- Self-updating: no one needs to know how to refresh ---------------------

export const APP_VERSION: string = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';
const ATTEMPT_KEY = 'medpal-update-attempted-for';

async function fetchLiveVersion(): Promise<string | null> {
  try {
    const res = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const data = (await res.json()) as { version?: string };
    return typeof data.version === 'string' ? data.version : null;
  } catch {
    return null; // offline: try again later
  }
}

function showUpdatingScreen(): void {
  const el = document.createElement('div');
  el.setAttribute('role', 'status');
  el.style.cssText =
    'position:fixed;inset:0;z-index:9999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;background:var(--color-background,#F8FAFC);color:var(--color-primary,#0F766E);font:600 22px system-ui,sans-serif;text-align:center;padding:24px';
  el.innerHTML = '<div style="font-size:44px">💊</div><div>Updating MedPal…</div><div style="font:400 17px system-ui,sans-serif;color:var(--color-on-surface-variant,#475569)">This takes a few seconds. Your entries are safe.</div>';
  document.body.appendChild(el);
}

/**
 * Keeps installed apps up to date without anyone doing anything.
 *
 * Each build publishes /version.json. When the app is opened or brought back to
 * the screen, it compares that with its own build id. If a newer version is live,
 * it shows "Updating MedPal…", clears the offline copy and reloads: saved entries
 * (including ones waiting to sync) stay in localStorage and are untouched.
 *
 * - Only at open/resume, never in the middle of someone entering a reading.
 * - Tries once per version, so a broken deploy can't cause a reload loop.
 * - Also asks the service worker to check for updates at the same moments.
 */
export function startUpdateWatcher(getRegistration: () => ServiceWorkerRegistration | undefined): void {
  if (APP_VERSION === 'dev') return;
  let checking = false;

  const check = async () => {
    if (checking || !navigator.onLine) return;
    checking = true;
    try {
      void getRegistration()?.update().catch(() => {});
      const live = await fetchLiveVersion();
      if (!live || live === APP_VERSION) return;
      let attempted = '';
      try {
        attempted = localStorage.getItem(ATTEMPT_KEY) || '';
      } catch {
        // ignore
      }
      if (attempted === live) return; // already tried for this version: don't loop
      try {
        localStorage.setItem(ATTEMPT_KEY, live);
      } catch {
        // ignore
      }
      showUpdatingScreen();
      await forceRefreshApp();
    } finally {
      checking = false;
    }
  };

  // On open (shortly after start so the first screen appears quickly)...
  window.setTimeout(check, 1500);
  // ...and whenever the app comes back to the screen or the phone reconnects.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void check();
  });
  window.addEventListener('online', () => void check());
  // Long sessions: look every 30 minutes, but only act when the app isn't being used.
  window.setInterval(() => {
    if (document.visibilityState === 'hidden') void check();
  }, 30 * 60_000);
}
