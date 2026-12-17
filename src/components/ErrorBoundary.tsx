import { Component, type ErrorInfo, type ReactNode } from 'react';
import { forceRefreshApp } from '../utils/appRefresh';

interface State {
  error: Error | null;
}

/** Shows a calm recovery screen instead of a blank page if something in the app crashes. */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('MedPal crashed', error, info.componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <main className="fixed inset-0 flex justify-center overflow-y-auto bg-background px-5 py-10 text-on-background">
        <div className="my-auto w-full max-w-sm text-center">
          <img src="/medpal-icon.png" alt="" width={80} height={80} className="mx-auto rounded-[20px]" />
          <h1 className="mt-4 font-headline text-2xl font-bold">Something went wrong</h1>
          <p className="mt-2 text-lg text-on-surface-variant">Your entries are safe on this device. Refreshing usually fixes this.</p>
          <button
            type="button"
            onClick={() => void forceRefreshApp()}
            className="mt-6 min-h-[56px] w-full rounded-2xl bg-primary px-5 text-lg font-semibold text-on-primary"
          >
            Refresh the app
          </button>
          <p className="mt-4 break-words text-sm text-on-surface-variant">Details: {error.message || String(error)}</p>
        </div>
      </main>
    );
  }
}
