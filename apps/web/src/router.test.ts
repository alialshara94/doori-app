import { describe, expect, it } from 'vitest';
import { matchRoute } from './router';

describe('matchRoute', () => {
  it('matches the customer page with its token', () => {
    expect(matchRoute('/o/abcDEF234567')).toEqual({ name: 'customer', token: 'abcDEF234567' });
    expect(matchRoute('/o/abcDEF234567/')).toEqual({ name: 'customer', token: 'abcDEF234567' });
  });

  it('matches the venue pages by slug', () => {
    expect(matchRoute('/v/cafe-noor/staff')).toEqual({ name: 'venue', slug: 'cafe-noor', page: 'staff' });
    expect(matchRoute('/v/cafe-noor/stats')).toEqual({ name: 'venue', slug: 'cafe-noor', page: 'stats' });
    expect(matchRoute('/v/cafe-noor/settings/')).toEqual({ name: 'venue', slug: 'cafe-noor', page: 'settings' });
    expect(matchRoute('/v/Bad_Slug/staff')).toEqual({ name: 'not-found' });
    expect(matchRoute('/v/cafe/other')).toEqual({ name: 'not-found' });
  });

  it('matches login, request-access and admin', () => {
    expect(matchRoute('/login')).toEqual({ name: 'login' });
    expect(matchRoute('/request-access')).toEqual({ name: 'request-access' });
    expect(matchRoute('/admin')).toEqual({ name: 'admin' });
  });

  it('sends the old short links to the logged-in venue', () => {
    expect(matchRoute('/staff')).toEqual({ name: 'home', page: 'staff' });
    expect(matchRoute('/stats')).toEqual({ name: 'home', page: 'stats' });
    expect(matchRoute('/')).toEqual({ name: 'home', page: 'staff' });
  });

  it('rejects short or malformed tokens and unknown paths', () => {
    expect(matchRoute('/o/123')).toEqual({ name: 'not-found' });
    expect(matchRoute('/o/abc/../x')).toEqual({ name: 'not-found' });
    expect(matchRoute('/nope')).toEqual({ name: 'not-found' });
  });
});
