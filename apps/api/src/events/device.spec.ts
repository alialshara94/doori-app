import { detectDevice } from './device.js';

describe('detectDevice', () => {
  it.each([
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari', 'ios'],
    ['Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)', 'ios'],
    ['Mozilla/5.0 (Linux; Android 15; SM-S928B) Chrome/130', 'android'],
    ['Mozilla/5.0 (Linux; Android 12; Redmi Note 11) Chrome/120', 'android'],
    ['Mozilla/5.0 (Linux; Android 10; HUAWEI P40) HuaweiBrowser/14', 'huawei'],
    ['Mozilla/5.0 (Linux; Android 12; HMSCore 6.0) Chrome', 'huawei'],
    ['Mozilla/5.0 (Windows NT 10.0; Win64) Chrome/130', 'other'],
    ['', 'other'],
    [null, 'other'],
    [undefined, 'other'],
  ])('%s -> %s', (ua, expected) => {
    expect(detectDevice(ua)).toBe(expected);
  });
});
