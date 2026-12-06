export type Device = 'ios' | 'android' | 'huawei' | 'other';

/**
 * Coarse device family from the User-Agent, the way the pilot plan groups
 * phones. Huawei is checked first: its browser also says "Android".
 */
export function detectDevice(userAgent: string | null | undefined): Device {
  if (!userAgent) return 'other';
  if (/huawei|hmscore|honor/i.test(userAgent)) return 'huawei';
  if (/iphone|ipad|ipod/i.test(userAgent)) return 'ios';
  if (/android/i.test(userAgent)) return 'android';
  return 'other';
}
