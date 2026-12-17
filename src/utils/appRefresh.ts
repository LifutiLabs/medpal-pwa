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
  const splash = activeSplash ?? showRefreshSplash('Refreshing MedPal', ['Loading the newest version']);
  splash.step(99); // the last step (loading the newest version) is now in progress
  // Remove the offline copy, but never wait more than 3 seconds for it (some phones stall here).
  const cleanup = (async () => {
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
  })();
  await Promise.race([cleanup, new Promise((resolve) => window.setTimeout(resolve, 3000))]);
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

export interface SplashController {
  /** Marks step `index` as in progress (earlier steps show as done). */
  step: (index: number) => void;
}

let activeSplash: SplashController | null = null;

/**
 * Full-screen, theme-coloured splash shown while MedPal refreshes or updates.
 * Built with plain DOM so it also works before/without React. Shows the app icon,
 * a calm message and a checklist of steps; respects reduced-motion settings.
 */
export function showRefreshSplash(title: string, steps: string[]): SplashController {
  if (activeSplash) return activeSplash;
  const root = document.createElement('div');
  root.setAttribute('role', 'status');
  root.setAttribute('aria-live', 'polite');
  root.className = 'medpal-splash';
  root.innerHTML = `
    <style>
      .medpal-splash{position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;padding:24px;
        background:radial-gradient(120% 80% at 50% 0%,var(--color-primary-container,#CCFBF1) 0%,var(--color-background,#F8FAFC) 60%);
        color:var(--color-on-background,#0F172A);font-family:system-ui,-apple-system,sans-serif;animation:mps-in .25s ease-out}
      .medpal-splash .card{width:100%;max-width:360px;text-align:center}
      .medpal-splash .logo{position:relative;width:104px;height:104px;margin:0 auto 20px}
      .medpal-splash .logo img{position:absolute;inset:12px;width:80px;height:80px;border-radius:22px;box-shadow:0 8px 24px rgba(0,0,0,.12)}
      .medpal-splash .ring{position:absolute;inset:0;border-radius:50%;border:4px solid color-mix(in srgb,var(--color-primary,#0F766E) 18%,transparent);
        border-top-color:var(--color-primary,#0F766E);animation:mps-spin 1s linear infinite}
      .medpal-splash h2{margin:0 0 6px;font-size:1.5rem;font-weight:700;color:var(--color-primary,#0F766E)}
      .medpal-splash .sub{margin:0 0 20px;font-size:1.05rem;color:var(--color-on-surface-variant,#475569)}
      .medpal-splash ol{list-style:none;margin:0;padding:16px;border-radius:20px;background:var(--color-surface,#fff);
        border:1px solid var(--color-outline-variant,#E2E8F0);text-align:left;display:grid;gap:12px}
      .medpal-splash li{display:flex;align-items:center;gap:12px;font-size:1.05rem;color:var(--color-on-surface-variant,#475569);transition:color .2s}
      .medpal-splash .dot{flex:none;width:26px;height:26px;border-radius:50%;display:grid;place-items:center;font-size:15px;font-weight:700;
        border:2px solid var(--color-outline-variant,#E2E8F0);color:transparent;transition:all .2s}
      .medpal-splash li[data-s="active"]{color:var(--color-on-surface,#0F172A);font-weight:600}
      .medpal-splash li[data-s="active"] .dot{border-color:var(--color-primary,#0F766E);border-top-color:transparent;animation:mps-spin .9s linear infinite}
      .medpal-splash li[data-s="done"] .dot{background:var(--color-primary,#0F766E);border-color:var(--color-primary,#0F766E);color:var(--color-on-primary,#fff)}
      @keyframes mps-spin{to{transform:rotate(360deg)}}
      @keyframes mps-in{from{opacity:0}to{opacity:1}}
      @media (prefers-reduced-motion:reduce){.medpal-splash,.medpal-splash *{animation:none!important}}
    </style>
    <div class="card">
      <div class="logo"><div class="ring"></div><img src="/medpal-icon.png" alt=""></div>
      <h2></h2>
      <p class="sub">Your entries are safe. This only takes a moment.</p>
      <ol></ol>
    </div>`;
  (root.querySelector('h2') as HTMLElement).textContent = title;
  const list = root.querySelector('ol') as HTMLOListElement;
  const items = steps.map((label) => {
    const li = document.createElement('li');
    li.dataset.s = 'todo';
    li.innerHTML = '<span class="dot" aria-hidden="true">✓</span><span></span>';
    (li.lastElementChild as HTMLElement).textContent = label;
    list.appendChild(li);
    return li;
  });
  if (!steps.length) list.remove();
  document.body.appendChild(root);
  const controller: SplashController = {
    step(index) {
      const at = Math.min(index, items.length - 1);
      items.forEach((li, i) => (li.dataset.s = i < at ? 'done' : i === at ? 'active' : 'todo'));
    },
  };
  controller.step(0);
  activeSplash = controller;
  return controller;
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
      showRefreshSplash('Updating MedPal', ['Getting the newest version', 'Starting up']);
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

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Resolves when `p` settles or after `ms`, whichever comes first (never rejects). */
const settleWithin = (p: Promise<unknown>, ms: number) => Promise.race([p.catch(() => {}), wait(ms)]);

/**
 * The one "Refresh" action: upload anything waiting, pull the latest data, then
 * load the newest version of the app, all behind the splash screen.
 */
export async function refreshEverything(opts: { upload?: () => Promise<unknown>; download?: () => Promise<unknown> }): Promise<void> {
  const online = navigator.onLine;
  const steps = online && opts.upload ? ['Saving your entries', 'Getting the latest data', 'Loading the newest version'] : ['Loading the newest version'];
  const splash = showRefreshSplash('Refreshing MedPal', steps);
  if (steps.length > 1) {
    splash.step(0);
    await Promise.all([settleWithin(opts.upload!(), 12_000), wait(500)]);
    splash.step(1);
    await Promise.all([settleWithin(opts.download?.() ?? Promise.resolve(), 12_000), wait(500)]);
    splash.step(2);
    await wait(300);
  }
  await forceRefreshApp();
}
