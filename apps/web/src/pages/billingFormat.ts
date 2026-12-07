import type { Prices, SubscriptionStatus } from '../api';

export const money = (amount: number): string => `${amount.toLocaleString('en-US')} د.ع`;
export const day = (iso: string): string => new Date(iso).toLocaleDateString('ar-IQ-u-nu-latn');

export const STATUS_LABEL: Record<SubscriptionStatus, string> = {
  trial: 'تجربة مجانية',
  active: 'فعّال',
  expiring: 'قرب ينتهي',
  grace: 'متأخر (مهلة)',
  expired: 'منتهي',
};

/** Same rule as the server: each full year is charged as `yearlyMonths`. */
export function priceFor(isMain: boolean, months: number, prices: Prices): number {
  const billed = Math.floor(months / 12) * prices.yearlyMonths + (months % 12);
  return billed * (isMain ? prices.baseMonthly : prices.extraBranchMonthly);
}
