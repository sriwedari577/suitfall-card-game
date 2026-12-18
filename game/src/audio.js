// Tiny WebAudio synth: no audio files, everything is oscillators. Created on
// first user gesture; M toggles mute. Each suit has its own pitch so a chain
// literally climbs the scale as you alternate suits.
const SUIT_NOTES = { ember: 392, tide: 440, thorn: 494, star: 587 };

export function createAudio() {
  let ctx = null;
  let muted = false;
  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) ctx = new AC();
    }
    if (ctx && ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function tone(freq, { type = 'triangle', dur = 0.18, gain = 0.12, delay = 0, slide = 0 } = {}) {
    if (muted || !ensure()) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t0 + dur);
    amp.gain.setValueAtTime(gain, t0);
    amp.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(amp).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }
  return {
    unlock() { ensure(); },
    toggleMute() { muted = !muted; return muted; },
    cardPlayed(suit, chain) {
      const base = SUIT_NOTES[suit] ?? 440;
      tone(base * (1 + chain * 0.12), { dur: 0.22 });
      tone(base * 2, { dur: 0.12, gain: 0.05, delay: 0.03 });
    },
    keeperHit() { tone(160, { type: 'sawtooth', dur: 0.16, gain: 0.08, slide: -70 }); },
    playerHit() { tone(110, { type: 'square', dur: 0.22, gain: 0.09, slide: -50 }); },
    nova() { [523, 659, 784, 1047].forEach((f, i) => tone(f, { dur: 0.4, delay: i * 0.09, gain: 0.13 })); },
    gateBroken() { [392, 523, 659, 784].forEach((f, i) => tone(f, { dur: 0.35, delay: i * 0.11 })); },
    defeat() { [330, 262, 196, 131].forEach((f, i) => tone(f, { type: 'sawtooth', dur: 0.4, delay: i * 0.16, gain: 0.07 })); },
  };
}
