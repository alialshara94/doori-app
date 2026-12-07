import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import LoginPage from './LoginPage';

afterEach(cleanup);

describe('LoginPage', () => {
  it('has labelled email and password fields', () => {
    render(<LoginPage />);
    expect(screen.getByLabelText('الإيميل أو اسم المستخدم')).toBeTruthy();
    expect((screen.getByLabelText('كلمة السر', { selector: 'input' }) as HTMLInputElement).type).toBe('password');
  });

  it('can show and hide the password', () => {
    render(<LoginPage />);
    const input = screen.getByLabelText('كلمة السر', { selector: 'input' }) as HTMLInputElement;
    fireEvent.click(screen.getByRole('button', { name: 'إظهار كلمة السر' }));
    expect(input.type).toBe('text');
    fireEvent.click(screen.getByRole('button', { name: 'إخفاء كلمة السر' }));
    expect(input.type).toBe('password');
  });
});
