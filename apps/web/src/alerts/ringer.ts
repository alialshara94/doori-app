/**
 * The "ring": repeating two-tone beep + vibration, until stopped.
 * Browsers only allow sound after a user gesture, so `unlock()` must be called
 * from the "enable alert" tap. It plays one silent frame to open the audio.
 */
export interface Ringer {
  /** Call inside a click handler. Resolves true if audio is available. */
  unlock(): Promise<boolean>;
  start(): void;
  stop(): void;
  readonly ringing: boolean;
}

const CYCLE_MS = 1600;
const VIBRATION = [400, 150, 400, 150, 400];

type AudioContextCtor = typeof AudioContext;

function audioContextCtor(): AudioContextCtor | undefined {
  const w = window as unknown as { AudioContext?: AudioContextCtor; webkitAudioContext?: AudioContextCtor };
  return w.AudioContext ?? w.webkitAudioContext;
}

export function createRinger(): Ringer {
  let ctx: AudioContext | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;

  function beep(frequency: number, at: number, duration: number): void {
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = frequency;
    // Short fade in/out so it does not click.
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(0.4, at + 0.02);
    gain.gain.linearRampToValueAtTime(0, at + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + duration + 0.02);
  }

  function cycle(): void {
    if (ctx) {
      if (ctx.state === 'suspended') void ctx.resume();
      const t = ctx.currentTime;
      beep(880, t, 0.25);
      beep(1175, t + 0.35, 0.25);
      beep(880, t + 0.7, 0.25);
      beep(1175, t + 1.05, 0.25);
    }
    if (typeof navigator.vibrate === 'function') navigator.vibrate(VIBRATION);
  }

  return {
    async unlock() {
      const Ctor = audioContextCtor();
      if (!Ctor) return false;
      try {
        ctx ??= new Ctor();
        await ctx.resume();
        // One silent sample: this is what actually opens audio on iOS Safari.
        const source = ctx.createBufferSource();
        source.buffer = ctx.createBuffer(1, 1, 22050);
        source.connect(ctx.destination);
        source.start(0);
        return true;
      } catch {
        return false;
      }
    },

    start() {
      if (timer) return;
      cycle();
      timer = setInterval(cycle, CYCLE_MS);
    },

    stop() {
      if (!timer) return; // never rang: nothing to cancel (and vibrate() before a tap is blocked)
      clearInterval(timer);
      timer = null;
      if (typeof navigator.vibrate === 'function') navigator.vibrate(0);
    },

    get ringing() {
      return timer !== null;
    },
  };
}
