// All tones use one gain node so mute also silences notes already scheduled.
export function spinSound() {
  const key = 'wheel.sound.muted';
  let muted = false, context, output;
  try { muted = localStorage.getItem(key) === '1'; } catch {}
  function unlock() {
    if (muted) return;
    try {
      if (!context) {
        context = new (window.AudioContext || window.webkitAudioContext)();
        output = context.createGain();
        output.connect(context.destination);
      }
      if (context.state === 'suspended') context.resume().catch(() => {});
    } catch {} // Sound is optional when browser audio is unavailable.
  }
  function tone(hz, duration, level, delay = 0, type = 'sine') {
    if (muted || context?.state !== 'running') return;
    const t = context.currentTime + delay;
    const osc = context.createOscillator(), env = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(hz, t);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(level, t + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(env); env.connect(output);
    osc.onended = () => { osc.disconnect(); env.disconnect(); };
    osc.start(t); osc.stop(t + duration);
  }
  return {
    get muted() { return muted; }, unlock,
    toggle() {
      muted = !muted;
      if (output) output.gain.value = muted ? 0 : 1;
      try { localStorage.setItem(key, muted ? '1' : '0'); } catch {}
      if (!muted) unlock();
    },
    tick() { tone(820, 0.035, 0.045, 0, 'triangle'); },
    land(won) {
      tone(won ? 440 : 294, 0.18, 0.07);
      if (won) tone(659, 0.28, 0.06, 0.10);
    },
  };
}
