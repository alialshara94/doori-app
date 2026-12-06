import { describe, expect, it } from 'vitest';
import { pct, REACH_VERDICT, SCAN_VERDICT, seconds, verdict } from './statsFormat';

describe('statsFormat', () => {
  it('formats percentages and shows a dash without data', () => {
    expect(pct(0.9567)).toBe('96%');
    expect(pct(0)).toBe('0%');
    expect(pct(1)).toBe('100%');
    expect(pct(null)).toBe('—');
  });

  it('formats latency in seconds', () => {
    expect(seconds(1234)).toBe('1.2 ث');
    expect(seconds(null)).toBe('—');
  });

  it('applies the pilot decision zones for alert reach (95 / 85)', () => {
    expect(REACH_VERDICT(0.95)).toBe('go');
    expect(REACH_VERDICT(0.949)).toBe('tweak');
    expect(REACH_VERDICT(0.85)).toBe('tweak');
    expect(REACH_VERDICT(0.849)).toBe('stop');
    expect(REACH_VERDICT(null)).toBe('none');
  });

  it('applies the pilot decision zones for scanning (60 / 40)', () => {
    expect(SCAN_VERDICT(0.6)).toBe('go');
    expect(SCAN_VERDICT(0.5)).toBe('tweak');
    expect(SCAN_VERDICT(0.39)).toBe('stop');
  });

  it('verdict handles any thresholds', () => {
    expect(verdict(0.5, 0.9, 0.5)).toBe('tweak');
  });
});
