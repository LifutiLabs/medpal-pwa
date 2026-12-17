import { Activity, Pill } from 'lucide-react';
import type { InventoryItem } from '../types/health';

/** The medicine's photo for visual recognition, or a calm icon when there is none. */
export function MedThumb({ item, size = 56 }: { item: Pick<InventoryItem, 'photo' | 'name' | 'category'>; size?: number }) {
  if (item.photo) {
    return (
      <img
        src={item.photo}
        alt={`Photo of ${item.name}`}
        width={size}
        height={size}
        style={{ width: size, height: size }}
        className="shrink-0 rounded-xl border border-outline-variant bg-surface object-cover"
      />
    );
  }
  const Icon = item.category === 'Supplies & Devices' ? Activity : Pill;
  return (
    <span
      style={{ width: size, height: size }}
      className="grid shrink-0 place-items-center rounded-xl bg-primary-container text-on-primary-container"
      aria-hidden="true"
    >
      <Icon size={Math.round(size * 0.45)} />
    </span>
  );
}

/** 0.5 → "½", 1.5 → "1½" — easier to read than decimals. */
export function formatAmount(n: number): string {
  const whole = Math.floor(n);
  const half = Math.abs(n - whole - 0.5) < 0.01;
  if (half) return whole === 0 ? '½' : `${whole}½`;
  return String(Math.round(n * 100) / 100);
}

export function describeDoses(item: Pick<InventoryItem, 'isAsNeeded' | 'scheduleConfig'>): string {
  if (item.isAsNeeded) return 'When needed';
  const cfg = item.scheduleConfig;
  if (!cfg) return '';
  const parts = [
    cfg.morning > 0 && `Morning ${formatAmount(cfg.morning)}`,
    cfg.noon > 0 && `Noon ${formatAmount(cfg.noon)}`,
    cfg.evening > 0 && `Evening ${formatAmount(cfg.evening)}`,
  ].filter(Boolean);
  return parts.join(' · ');
}
