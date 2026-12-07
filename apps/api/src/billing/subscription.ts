export const MAIN_BRANCH_NAME = 'الفرع الرئيسي';
export const TRIAL_DAYS = 14;
export const GRACE_DAYS = 7;
export const EXPIRING_DAYS = 7;
const DAY = 86_400_000;

export type SubscriptionStatus = 'trial' | 'active' | 'expiring' | 'grace' | 'expired';

export interface Prices {
  baseMonthly: number;
  extraBranchMonthly: number;
  yearlyMonths: number;
}

export const DEFAULT_PRICES: Prices = { baseMonthly: 24_750, extraBranchMonthly: 14_750, yearlyMonths: 10 };

/** grace = overdue but still working; expired = new orders are blocked. */
export function statusOf(paidUntil: Date, hasPayments: boolean, now = Date.now()): SubscriptionStatus {
  const left = paidUntil.getTime() - now;
  if (left < -GRACE_DAYS * DAY) return 'expired';
  if (left < 0) return 'grace';
  if (!hasPayments) return 'trial';
  return left < EXPIRING_DAYS * DAY ? 'expiring' : 'active';
}

export const canCreateOrders = (paidUntil: Date, now = Date.now()): boolean => statusOf(paidUntil, true, now) !== 'expired';

export const monthlyPrice = (isMain: boolean, prices: Prices): number => (isMain ? prices.baseMonthly : prices.extraBranchMonthly);

/** Each full year in `months` is charged as `yearlyMonths`; the rest month by month. */
export function priceFor(isMain: boolean, months: number, prices: Prices): number {
  const billed = Math.floor(months / 12) * prices.yearlyMonths + (months % 12);
  return billed * monthlyPrice(isMain, prices);
}

/** A payment extends from the current end if still running, otherwise from today. */
export function nextPeriod(paidUntil: Date, months: number, now = new Date()): { start: Date; end: Date } {
  const start = paidUntil > now ? paidUntil : now;
  const end = new Date(start);
  const day = end.getUTCDate();
  end.setUTCMonth(end.getUTCMonth() + months);
  // 31 Jan + 1 month must be the end of February, not early March.
  if (end.getUTCDate() !== day) end.setUTCDate(0);
  return { start, end };
}

export const trialEnd = (now = Date.now()): Date => new Date(now + TRIAL_DAYS * DAY);
