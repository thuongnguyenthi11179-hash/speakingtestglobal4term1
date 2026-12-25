// Lightweight Web Audio API sound effect synthesizer (follows game-audio mix hierarchy)
let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

function playTone(
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  volume: number,
  type: OscillatorType = 'sine'
): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0008, now);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.001, volume), now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0008, now + durationSec);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

export function playClickSfx(enabled: boolean): void {
  if (!enabled) return;
  playTone(580, 0, 0.055, 0.045, 'triangle');
}

export function playTickSfx(enabled: boolean): void {
  if (!enabled) return;
  playTone(880, 0, 0.05, 0.05, 'sine');
}

export function playTimeUpChime(enabled = true): void {
  if (!enabled) return;
  playTone(659.25, 0, 0.22, 0.12, 'sine');
  playTone(523.25, 0.14, 0.28, 0.12, 'sine');
}

export function playCorrectSfx(enabled: boolean, streak = 1): void {
  if (!enabled) return;
  // Slightly pitch-shift upward for exciting streaks (capped at +4 semitones)
  const boost = Math.pow(1.045, Math.min(streak - 1, 5));
  playTone(523.25 * boost, 0, 0.14, 0.1, 'triangle');
  playTone(659.25 * boost, 0.09, 0.16, 0.11, 'triangle');
  playTone(783.99 * boost, 0.18, 0.28, 0.12, 'sine');
  if (streak >= 3) {
    playTone(1046.5 * boost, 0.27, 0.32, 0.1, 'sine');
  }
}

export function playIncorrectSfx(enabled: boolean): void {
  if (!enabled) return;
  // Soft, gentle cue (encouraging, never harsh for Grade 4 kids)
  playTone(392.0, 0, 0.16, 0.08, 'sine');
  playTone(329.63, 0.13, 0.24, 0.08, 'sine');
}

export function playCelebrationSfx(enabled: boolean): void {
  if (!enabled) return;
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((n, idx) => {
    playTone(n, idx * 0.11, 0.34, 0.11, 'triangle');
  });
}
