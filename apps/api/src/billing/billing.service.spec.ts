import type { PrismaService } from '../prisma/prisma.service.js';
import { BillingService } from './billing.service.js';

function setup(isMain = true) {
  const paidUntil = new Date(Date.now() + 5 * 86_400_000);
  const branch = {
    findUnique: vi.fn().mockResolvedValue({ id: 'b1', isMain, paidUntil }),
    updateMany: vi.fn().mockResolvedValue({ count: 1 }),
  };
  const payment = { create: vi.fn() };
  const pricing = { findUnique: vi.fn().mockResolvedValue(null), upsert: vi.fn() };
  const prisma = { branch, payment, pricing, $transaction: (fn: (tx: unknown) => unknown) => fn({ branch, payment }) };
  return { service: new BillingService(prisma as unknown as PrismaService), branch, payment, pricing, paidUntil };
}

describe('BillingService', () => {
  it('records a payment at the list price and extends from the current end', async () => {
    const { service, payment, branch, paidUntil } = setup(false);
    const result = await service.recordPayment('b1', { months: 1 });
    expect(result.amount).toBe(14_750);
    expect(payment.create.mock.calls[0][0].data.periodStart).toEqual(paidUntil);
    expect(branch.updateMany.mock.calls[0][0].data.paidUntil).toEqual(result.paidUntil);
  });

  it('accepts an agreed amount, and rejects nonsense months', async () => {
    const { service, payment } = setup();
    expect((await service.recordPayment('b1', { months: 2, amount: 40_000 })).amount).toBe(40_000);
    await expect(service.recordPayment('b1', { months: 0 })).rejects.toThrow();
    expect(payment.create).toHaveBeenCalledTimes(1);
  });

  it('does not record twice when the subscription moved underneath', async () => {
    const { service, branch, payment } = setup();
    branch.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.recordPayment('b1', { months: 1 })).rejects.toThrow('reload');
    expect(payment.create).not.toHaveBeenCalled();
  });

  it('validates new prices', async () => {
    const { service, pricing } = setup();
    await expect(service.setPrices({ baseMonthly: -1, extraBranchMonthly: 1, yearlyMonths: 10 })).rejects.toThrow();
    await service.setPrices({ baseMonthly: 30_000, extraBranchMonthly: 15_000, yearlyMonths: 11 });
    expect(pricing.upsert).toHaveBeenCalledTimes(1);
  });
});
