import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { lazy, Suspense, type ComponentType } from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { ErrorBoundary } from './ErrorBoundary';

/** A page whose file is gone from the server, as after a new deployment. */
const missingPage = () =>
  lazy((): Promise<{ default: ComponentType }> => Promise.reject(new TypeError('Failed to fetch dynamically imported module')));

function open(reload: () => void) {
  const Page = missingPage();
  render(
    <ErrorBoundary reload={reload}>
      <Suspense fallback={null}>
        <Page />
      </Suspense>
    </ErrorBoundary>,
  );
}

beforeEach(() => {
  sessionStorage.clear();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

test('reloads by itself instead of staying white', async () => {
  const reload = vi.fn();
  open(reload);
  await screen.findByRole('alert');
  expect(reload).toHaveBeenCalledTimes(1);
});

test('does not loop: a second failure waits for the button', async () => {
  const reload = vi.fn();
  open(reload);
  await screen.findByRole('alert');
  cleanup();

  open(reload);
  await screen.findByRole('alert');
  expect(reload).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button', { name: 'حدّث الصفحة' }));
  expect(reload).toHaveBeenCalledTimes(2);
});
