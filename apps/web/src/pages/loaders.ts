// Everything except the customer page is split out so the customer page stays light.
export const loadStaff = () => import('./StaffPage');
export const loadStats = () => import('./StatsPage');
export const loadSettings = () => import('./SettingsPage');
export const loadLogin = () => import('./LoginPage');
export const loadRequestAccess = () => import('./RequestAccessPage');
export const loadAdmin = () => import('./AdminPage');
export const loadTeam = () => import('./TeamPage');
export const loadSubscriptions = () => import('./SubscriptionsPage');
