import { describe, expect, it } from 'vitest';
import { matchRoute } from './router';

describe('matchRoute', () => {
  it('matches the customer page with its token', () => {
    expect(matchRoute('/o/abcDEF234567')).toEqual({ name: 'customer', token: 'abcDEF234567' });
    expect(matchRoute('/o/abcDEF234567/')).toEqual({ name: 'customer', token: 'abcDEF234567' });
  });

  it('matches the staff page', () => {
    expect(matchRoute('/staff')).toEqual({ name: 'staff' });
  });

  it('matches the stats page', () => {
    expect(matchRoute('/stats')).toEqual({ name: 'stats' });
  });

  it('rejects short or malformed tokens and unknown paths', () => {
    expect(matchRoute('/o/123')).toEqual({ name: 'not-found' });
    expect(matchRoute('/o/abc/../x')).toEqual({ name: 'not-found' });
    expect(matchRoute('/')).toEqual({ name: 'not-found' });
  });
});
