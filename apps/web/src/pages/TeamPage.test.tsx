import { withMe } from './testUtils';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import TeamPage from './TeamPage';

const cashier = { id: 'c1', name: 'سارة', username: 'sara', active: true, branchId: 'b1', created: 3, collected: 2 };
const subscription = {
  prices: { baseMonthly: 24750, extraBranchMonthly: 14750, yearlyMonths: 10 },
  branches: [{ id: 'b1', name: 'الفرع الرئيسي', isMain: true, paidUntil: '2027-01-01T00:00:00Z', status: 'active', monthly: 24750 }],
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('TeamPage', () => {
  it('keeps the add form closed until asked, and changes a PIN inside the card', async () => {
    const fetchMock = vi.fn((url: string, init?: RequestInit) =>
      Promise.resolve(
        init?.method === 'PATCH'
          ? new Response(null, { status: 204 })
          : new Response(JSON.stringify(url.endsWith('/cashiers') ? [cashier] : subscription), { status: 200 }),
      ),
    );
    vi.stubGlobal('fetch', fetchMock);
    render(withMe(<TeamPage />));

    expect(await screen.findByText('سارة')).toBeTruthy();
    expect(screen.queryByRole('form', { name: 'إضافة كاشير' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '+ كاشير جديد' }));
    expect(screen.getByRole('form', { name: 'إضافة كاشير' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'رمز جديد' }));
    fireEvent.change(screen.getByLabelText('الرمز الجديد (6 إلى 8 أرقام)'), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: 'احفظ الرمز' }));

    expect((await screen.findByRole('status')).textContent).toContain('تم تغيير الرمز');
    const patch = fetchMock.mock.calls.find(([, init]) => init?.method === 'PATCH')!;
    expect(patch[0]).toBe('/api/cashiers/c1');
    expect(JSON.parse(patch[1]!.body as string)).toEqual({ pin: '123456' });
  });
});
