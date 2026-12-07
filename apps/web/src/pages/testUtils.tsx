import type { ReactElement } from 'react';
import type { Me } from '../api';
import { MeContext } from './auth';

export const TEST_ME: Me = {
  id: 'u1',
  email: 'owner@example.com',
  name: 'owner@example.com',
  role: 'owner',
  branch: null,
  venue: { id: 'v1', slug: 'cafe-noor', name: 'مقهى النور' },
};

/** Venue pages read the logged-in user from context. */
export const withMe = (ui: ReactElement): ReactElement => <MeContext.Provider value={TEST_ME}>{ui}</MeContext.Provider>;
