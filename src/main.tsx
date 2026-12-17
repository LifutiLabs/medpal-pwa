import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import { forceRefreshApp, isInReloadLoop, refreshRequestedInUrl } from './utils/appRefresh';

if (refreshRequestedInUrl()) {
  // Escape hatch: open the app with ?refresh to clear the offline copy and load the latest version.
  void forceRefreshApp();
} else {
  // The automatic updater reloads the page when a new version arrives. If the page keeps
  // reloading, skip it for this tab so the app stays usable (Settings → Refresh the app fixes it).
  if (!isInReloadLoop()) registerSW({ immediate: true });
  createRoot(document.getElementById('root')!).render(<App />);
}
