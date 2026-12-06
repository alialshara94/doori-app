import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRinger } from './ringer';

function fakeAudio() {
  const created = { oscillators: 0, buffers: 0, resumed: 0 };
  const node = () => ({ connect: (n: unknown) => n, gain: { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), value: 0 } });
  class FakeContext {
    state = 'suspended';
    currentTime = 0;
    destination = {};
    resume = vi.fn(async () => {
      created.resumed++;
      this.state = 'running';
    });
    createOscillator() {
      created.oscillators++;
      return { ...node(), frequency: { value: 0 }, type: '', start: vi.fn(), stop: vi.fn() };
    }
    createGain() {
      return node();
    }
    createBuffer() {
      created.buffers++;
      return {};
    }
    createBufferSource() {
      return { ...node(), start: vi.fn(), buffer: null };
    }
  }
  vi.stubGlobal('AudioContext', FakeContext);
  return created;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('navigator', { ...navigator, vibrate: vi.fn() });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('createRinger', () => {
  it('unlock resumes audio and plays a silent buffer', async () => {
    const audio = fakeAudio();
    const ringer = createRinger();
    await expect(ringer.unlock()).resolves.toBe(true);
    expect(audio.resumed).toBe(1);
    expect(audio.buffers).toBe(1);
  });

  it('unlock reports false when audio is unavailable', async () => {
    vi.stubGlobal('AudioContext', undefined);
    await expect(createRinger().unlock()).resolves.toBe(false);
  });

  it('rings repeatedly with vibration until stopped', async () => {
    const audio = fakeAudio();
    const ringer = createRinger();
    await ringer.unlock();

    ringer.start();
    expect(ringer.ringing).toBe(true);
    expect(audio.oscillators).toBe(4); // first cycle plays immediately
    expect(navigator.vibrate).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(3200);
    expect(audio.oscillators).toBe(12); // two more cycles

    ringer.stop();
    expect(ringer.ringing).toBe(false);
    vi.advanceTimersByTime(5000);
    expect(audio.oscillators).toBe(12); // silent after stop
    expect(navigator.vibrate).toHaveBeenLastCalledWith(0); // cancels vibration
  });

  it('stop before ringing does nothing (no vibrate call)', () => {
    createRinger().stop();
    expect(navigator.vibrate).not.toHaveBeenCalled();
  });

  it('start is idempotent', async () => {
    const audio = fakeAudio();
    const ringer = createRinger();
    await ringer.unlock();
    ringer.start();
    ringer.start();
    expect(audio.oscillators).toBe(4);
    ringer.stop();
  });
});
