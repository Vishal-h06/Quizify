let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function playTone(
  type: 'correct' | 'wrong' | 'click' | 'finish' | 'tick',
  soundEnabled: boolean,
  vibrationEnabled: boolean,
): void {
  if (vibrationEnabled && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      if (type === 'correct') navigator.vibrate(25);
      else if (type === 'wrong') navigator.vibrate([40, 30, 40]);
      else if (type === 'finish') navigator.vibrate([30, 40, 60]);
      else if (type === 'click') navigator.vibrate(10);
    } catch {
      // Ignore vibration failures on unsupported platforms
    }
  }

  if (!soundEnabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const playNote = (freq: number, start: number, dur: number, wave: OscillatorType = 'sine', vol = 0.08) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(vol, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  };

  if (type === 'click') {
    playNote(520, now, 0.06, 'triangle', 0.05);
  } else if (type === 'tick') {
    playNote(820, now, 0.05, 'sine', 0.04);
  } else if (type === 'correct') {
    playNote(523.25, now, 0.12, 'triangle', 0.09);
    playNote(659.25, now + 0.08, 0.16, 'triangle', 0.09);
  } else if (type === 'wrong') {
    playNote(240, now, 0.14, 'sawtooth', 0.05);
    playNote(185, now + 0.1, 0.18, 'sawtooth', 0.05);
  } else if (type === 'finish') {
    playNote(523.25, now, 0.12, 'triangle', 0.09);
    playNote(659.25, now + 0.1, 0.12, 'triangle', 0.09);
    playNote(783.99, now + 0.2, 0.14, 'triangle', 0.09);
    playNote(1046.5, now + 0.32, 0.28, 'triangle', 0.1);
  }
}
