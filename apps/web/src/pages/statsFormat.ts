import type { DeviceKey } from '../api';

export type Verdict = 'go' | 'tweak' | 'stop' | 'none';

/** "Percent" text, or a dash while there is no data. */
export function pct(rate: number | null): string {
  return rate === null ? '—' : `${Math.round(rate * 100)}%`;
}

/** Latency in seconds, one decimal. */
export function seconds(ms: number | null): string {
  return ms === null ? '—' : `${(ms / 1000).toFixed(1)} ث`;
}

/**
 * Decision zones from the pilot plan (docs/02-pilot-plan.md, section 1):
 * green = keep building, middle = adjust and repeat, red = rethink the idea.
 */
export function verdict(rate: number | null, goodFrom: number, okFrom: number): Verdict {
  if (rate === null) return 'none';
  if (rate >= goodFrom) return 'go';
  if (rate >= okFrom) return 'tweak';
  return 'stop';
}

export const REACH_VERDICT = (rate: number | null) => verdict(rate, 0.95, 0.85);
export const SCAN_VERDICT = (rate: number | null) => verdict(rate, 0.6, 0.4);

export const VERDICT_TEXT: Record<Verdict, string> = {
  go: 'ممتاز، نكمل',
  tweak: 'نعدّل ونعيد',
  stop: 'نراجع الفكرة',
  none: 'بانتظار الأرقام',
};

export const DEVICE_LABEL: Record<DeviceKey, string> = {
  ios: 'آيفون',
  android: 'أندرويد',
  huawei: 'هواوي',
  other: 'أخرى',
};
