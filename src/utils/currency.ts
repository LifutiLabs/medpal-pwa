const STORAGE_KEY = 'medpal-currency-symbol';
export const DEFAULT_CURRENCY_SYMBOL = 'K';

function load(): string {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    return saved === null ? DEFAULT_CURRENCY_SYMBOL : saved;
  } catch {
    return DEFAULT_CURRENCY_SYMBOL;
  }
}

let symbol = typeof window !== 'undefined' ? load() : DEFAULT_CURRENCY_SYMBOL;

/** Current currency symbol (Settings → Currency). Defaults to K (Zambian kwacha). */
export function getCurrencySymbol(): string {
  return symbol;
}

export function setCurrencySymbol(next: string): string {
  symbol = next.trim().slice(0, 4);
  try {
    window.localStorage.setItem(STORAGE_KEY, symbol);
  } catch {
    // ignore
  }
  return symbol;
}

export function formatCost(amount: number): string {
  return amount > 0 ? `${symbol}${amount.toFixed(2)}` : '—';
}
