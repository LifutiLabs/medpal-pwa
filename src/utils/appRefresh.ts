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
