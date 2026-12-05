// Astra Surveyor — sounds, synthesized live with WebAudio. No audio files,
// no network: a few oscillators, started on the first user gesture.
export function createAudio() {
  let ctx = null;
  let muted = false;

  function ensure() {
    if (!ctx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      ctx = new AudioContext();
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  }

  function tone(freq, dur, type, gainValue, slideTo) {
    if (muted) return;
    const ac = ensure();
    if (!ac) return;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ac.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
    gain.gain.setValueAtTime(gainValue, ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
    osc.connect(gain).connect(ac.destination);
    osc.start();
    osc.stop(ac.currentTime + dur + 0.02);
  }

  return {
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    get muted() {
      return muted;
    },
    scanTick() {
      tone(880, 0.09, 'sine', 0.08);
    },
    scanDone() {
      tone(523, 0.14, 'sine', 0.12);
      setTimeout(() => tone(784, 0.22, 'sine', 0.12), 110);
      setTimeout(() => tone(1047, 0.3, 'sine', 0.1), 230);
    },
    bump() {
      tone(140, 0.16, 'sawtooth', 0.1, 70);
    },
    warning() {
      tone(220, 0.2, 'square', 0.06, 180);
    },
    refuel() {
      tone(392, 0.12, 'sine', 0.07, 523);
    },
    click() {
      tone(660, 0.05, 'sine', 0.06);
    },
    complete() {
      [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'sine', 0.11), i * 140));
    },
  };
}
