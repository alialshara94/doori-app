import { canCreateOrders, DEFAULT_PRICES, nextPeriod, priceFor, statusOf } from './subscription.js';

const NOW = Date.parse('2026-12-07T12:00:00Z');
const inDays = (d: number) => new Date(NOW + d * 86_400_000);

describe('subscription', () => {
  it('goes trial/active, expiring, grace, expired', () => {
    expect(statusOf(inDays(10), false, NOW)).toBe('trial');
    expect(statusOf(inDays(20), true, NOW)).toBe('active');
    expect(statusOf(inDays(3), true, NOW)).toBe('expiring');
    expect(statusOf(inDays(-2), true, NOW)).toBe('grace');
    expect(statusOf(inDays(-8), true, NOW)).toBe('expired');
  });

  it('only blocks new orders after the grace period', () => {
    expect(canCreateOrders(inDays(-6), NOW)).toBe(true);
    expect(canCreateOrders(inDays(-8), NOW)).toBe(false);
  });

  it('prices the main branch and extra branches, with the yearly discount', () => {
    expect(priceFor(true, 1, DEFAULT_PRICES)).toBe(24_750);
    expect(priceFor(false, 3, DEFAULT_PRICES)).toBe(44_250);
    expect(priceFor(true, 12, DEFAULT_PRICES)).toBe(247_500);
    expect(priceFor(false, 14, DEFAULT_PRICES)).toBe(177_000);
  });

  it('extends from the current end, or from today when lapsed, clamping month ends', () => {
    const now = new Date(NOW);
    expect(nextPeriod(inDays(5), 1, now).start).toEqual(inDays(5));
    expect(nextPeriod(inDays(-30), 1, now).start).toEqual(now);
    expect(nextPeriod(new Date('2027-01-31T00:00:00Z'), 1, now).end.toISOString()).toBe('2027-02-28T00:00:00.000Z');
  });
});
