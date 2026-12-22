// Synthesized WebAudio: engine hum tied to speed, pickup chime, boost
// whoosh, bump thud, countdown beeps and a little gamelan-ish finish riff.
// No audio files, no network. Starts on first user gesture.

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let muted = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 55;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();
    return true;
  }

  function tone(freq, dur, type = 'sine', vol = 0.16, when = 0, slideTo = null) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  return {
    unlock() { ensure(); },
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      return muted;
    },
    get muted() { return muted; },
    engine(speedFrac, burning) {
      if (!ctx || !engineOsc) return;
      const target = muted ? 0 : 0.028 + speedFrac * 0.05;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.09);
      engineOsc.frequency.setTargetAtTime(
        52 + speedFrac * 118 + (burning ? 34 : 0), ctx.currentTime, 0.07);
    },
    event(type) {
      if (!ctx || muted) return;
      if (type === 'pickup') { tone(880, 0.12, 'sine', 0.18); tone(1318, 0.16, 'sine', 0.16, 0.08); }
      else if (type === 'boost') tone(220, 0.55, 'sawtooth', 0.14, 0, 880);
      else if (type === 'cool') tone(1180, 0.3, 'sine', 0.14, 0, 620);
      else if (type === 'shield') tone(660, 0.2, 'triangle', 0.18);
      else if (type === 'block') { tone(440, 0.14, 'square', 0.12); tone(880, 0.18, 'sine', 0.14, 0.06); }
      else if (type === 'bump') tone(96, 0.22, 'sine', 0.3, 0, 52);
      else if (type === 'overheat') tone(392, 0.4, 'square', 0.1, 0, 196);
      else if (type === 'full') { tone(1046, 0.12, 'sine', 0.16); tone(1568, 0.2, 'sine', 0.16, 0.09); }
      else if (type === 'count') tone(440, 0.16, 'square', 0.12);
      else if (type === 'go') tone(880, 0.42, 'square', 0.16);
      else if (type === 'lap') { tone(784, 0.14, 'triangle', 0.16); tone(1046, 0.2, 'triangle', 0.16, 0.1); }
      else if (type === 'finish') {
        [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) =>
          tone(f, 0.3, 'triangle', 0.18, i * 0.14));
      }
    },
  };
}
