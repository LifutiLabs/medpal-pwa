import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary';
import './index.css';
import { forceRefreshApp, isInReloadLoop, refreshRequestedInUrl, startUpdateWatcher } from './utils/appRefresh';

if (refreshRequestedInUrl()) {
  // Manual escape hatch (browser only): open the app with ?refresh.
  void forceRefreshApp();
} else {
  let registration: ServiceWorkerRegistration | undefined;
  // The service worker reloads the page when a new version is installed. If the page keeps
  // reloading, skip it for this tab so the app stays usable.
  if (!isInReloadLoop()) {
    registerSW({
      immediate: true,
      onRegisteredSW(_url, reg) {
        registration = reg;
      },
    });
  }
  // Self-updating: compares this build with /version.json on open/resume.
  startUpdateWatcher(() => registration);
  createRoot(document.getElementById('root')!).render(
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  );
}
