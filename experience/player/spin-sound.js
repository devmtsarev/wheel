// Synthesised spin sound: no audio files. Everything goes through one output gain, so mute also
// silences notes that are already scheduled. Sound is optional: any audio failure is ignored.
const note = semis => 440 * 2 ** (semis / 12); // semitones from A4

// Each skin has its own voice. `blip` replaces the filtered-noise click with a short sine.
export const PROFILES = {
  velvet: {
    clickHz: 1250, clickQ: 7, clickLen: 0.032, clickGain: 3.2, bodyHz: 430, bodyLen: 0.045, bodyMix: 0.26,
    whoosh: 0.035, thunkHz: 110, thunkGain: 0.55, bounce: true, timbre: 'bell', arp: 0.11,
    // E major: E5 G#5 B5; jackpot adds E6 on top; no prize is one quiet B4.
    prize: [note(7), note(11), note(14)], jackpot: [note(7), note(11), note(14), note(19)], none: [note(2)],
  },
  neon: {
    blip: 1900, clickLen: 0.02, clickGain: 0.5, whoosh: 0.03, thunkHz: 80, thunkGain: 0.6, timbre: 'synth', arp: 0.07,
    // Emaj7 (E4 G#4 B4 D#5); jackpot adds F#5; no prize is one quiet E4.
    prize: [note(-5), note(-1), note(2), note(6)], jackpot: [note(-5), note(-1), note(2), note(6), note(9)], none: [note(-5)],
  },
};

export function spinSound({profile = 'velvet', storage = globalThis.localStorage} = {}) {
  const key = 'wheel.sound.muted';
  let muted = false, ctx, output, noise, voice = PROFILES[profile] || PROFILES.velvet, current = null;
  try { muted = storage?.getItem(key) === '1'; } catch {}

  function unlock() {
    if (muted) return;
    try {
      if (!ctx) {
        const AC = globalThis.window?.AudioContext || globalThis.window?.webkitAudioContext;
        if (!AC) return;
        // Safari: mix with the stream's own audio and respect the iPhone silent switch.
        try { if (globalThis.navigator?.audioSession) globalThis.navigator.audioSession.type = 'ambient'; } catch {}
        ctx = new AC();
        output = ctx.createGain();
        output.gain.value = muted ? 0 : 0.5; // sits under the stream audio
        const limiter = ctx.createDynamicsCompressor?.();
        if (limiter) { limiter.threshold.value = -16; limiter.ratio.value = 4; output.connect(limiter); limiter.connect(ctx.destination); }
        else output.connect(ctx.destination);
        noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    } catch {}
  }
  const ready = () => !muted && ctx?.state === 'running';
  function env(g, t, peak, attack, len) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  }
  function osc(bus, type, f, t, len) { const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.start(t); o.stop(t + len + 0.05); return o; }

  function click(bus, t, gain, p) {
    if (p.blip) {
      const f = p.blip * (1 + (Math.random() - 0.5) * 0.06), o = osc(bus, 'sine', f, t, p.clickLen), g = ctx.createGain();
      o.frequency.exponentialRampToValueAtTime(f * 0.55, t + p.clickLen);
      env(g, t, gain * p.clickGain, 0.001, p.clickLen); o.connect(g); g.connect(bus); return;
    }
    const src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noise; bp.type = 'bandpass'; bp.Q.value = p.clickQ;
    bp.frequency.value = p.clickHz * (1 + (Math.random() - 0.5) * 0.14);
    env(g, t, gain * p.clickGain * (0.85 + Math.random() * 0.3), 0.0012, p.clickLen);
    src.connect(bp); bp.connect(g); g.connect(bus); src.start(t, Math.random() * 0.8, p.clickLen + 0.02);
    if (p.bodyHz) {
      const f = p.bodyHz * (1 + (Math.random() - 0.5) * 0.08), o = osc(bus, 'sine', f, t, p.bodyLen), og = ctx.createGain();
      o.frequency.exponentialRampToValueAtTime(f * 0.7, t + p.bodyLen);
      env(og, t, gain * p.bodyMix, 0.002, p.bodyLen); o.connect(og); og.connect(bus);
    }
  }
  function whoosh(bus, t, duration, curve, p) {
    if (!p.whoosh || !curve?.length) return;
    const src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noise; src.loop = true; bp.type = 'bandpass'; bp.Q.value = 0.9; g.gain.value = 0.0001;
    g.gain.setValueCurveAtTime(Float32Array.from(curve, v => Math.max(0.0001, p.whoosh * v ** 1.6)), t, duration);
    bp.frequency.setValueCurveAtTime(Float32Array.from(curve, v => 220 + 1100 * v), t, duration);
    src.connect(bp); bp.connect(g); g.connect(bus); src.start(t); src.stop(t + duration + 0.05);
  }
  function thunk(bus, t, p, level) {
    const o = osc(bus, 'sine', p.thunkHz, t, 0.18), g = ctx.createGain();
    o.frequency.exponentialRampToValueAtTime(p.thunkHz * 0.55, t + 0.12);
    env(g, t, p.thunkGain * level, 0.004, 0.18); o.connect(g); g.connect(bus);
    const n = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), ng = ctx.createGain();
    n.buffer = noise; lp.type = 'lowpass'; lp.frequency.value = 700;
    env(ng, t, 0.35 * p.thunkGain * level, 0.002, 0.06); n.connect(lp); lp.connect(ng); ng.connect(bus); n.start(t, Math.random() * 0.5, 0.08);
  }
  function tone(bus, t, f, gain, timbre) {
    if (timbre === 'synth') {
      const lp = ctx.createBiquadFilter(), g = ctx.createGain();
      lp.type = 'lowpass'; lp.Q.value = 2;
      lp.frequency.setValueAtTime(900, t); lp.frequency.exponentialRampToValueAtTime(2600, t + 0.15); lp.frequency.exponentialRampToValueAtTime(700, t + 1.6);
      env(g, t, gain * 0.45, 0.04, 1.8);
      for (const d of [-7, 7]) { const o = osc(bus, 'sawtooth', f, t, 1.85); o.detune.value = d; o.connect(lp); }
      lp.connect(g); g.connect(bus); return;
    }
    // Bell: inharmonic partials decay faster than the fundamental.
    for (const [mul, amp, len] of [[1, 1, 1.5], [2.76, 0.14, 0.45], [5.4, 0.05, 0.18]]) {
      const o = osc(bus, 'sine', f * mul, t, len), g = ctx.createGain();
      env(g, t, gain * amp, 0.004, len); o.connect(g); g.connect(bus);
    }
  }
  // Visual time 0 is "now"; nudge audio earlier by the output latency so clicks meet the picture.
  function clock() {
    const lat = Math.min(0.025, (ctx.outputLatency || 0) + (ctx.baseLatency || 0));
    return ctx.currentTime + 0.03 - lat;
  }
  function bus() { const b = ctx.createGain(); b.connect(output); return b; }

  return {
    get muted() { return muted; },
    get profile() { return voice; },
    unlock,
    setProfile(name) { voice = PROFILES[name] || voice; },
    toggle() {
      muted = !muted;
      if (output) output.gain.value = muted ? 0 : 0.5;
      try { storage?.setItem(key, muted ? '1' : '0'); } catch {}
      if (!muted) unlock();
    },
    /** Schedule the whole spin (wind, clicks) from a spinPlan(). Returns false when silent. */
    spin(plan) {
      this.stop();
      if (!ready()) return false;
      try {
        const b = bus(), t0 = clock();
        whoosh(b, Math.max(ctx.currentTime, t0), plan.duration, plan.velocity, voice);
        for (const c of plan.clicks) if (t0 + c.t >= ctx.currentTime) click(b, t0 + c.t, c.gain, voice);
        current = b;
        return true;
      } catch { return false; }
    },
    /** Stop scheduled spin sounds (tab hidden, widget closed). */
    stop() {
      if (!current) return;
      const b = current; current = null;
      try { b.gain.setValueAtTime(0, ctx.currentTime); setTimeout(() => b.disconnect(), 60); } catch {}
    },
    /** The wheel has stopped: a soft thud, then a chord for the outcome. */
    land(kind) {
      if (!ready()) return;
      try {
        const outcome = kind === 'jackpot' ? 'jackpot' : kind === 'none' || kind === false ? 'none' : 'prize';
        const b = bus(), t = ctx.currentTime + 0.01;
        thunk(b, t, voice, 1);
        if (voice.bounce) thunk(b, t + 0.11, voice, 0.45);
        voice[outcome].forEach((f, i) => tone(b, t + 0.1 + i * voice.arp, f,
          outcome === 'none' ? 0.07 : outcome === 'jackpot' ? 0.2 : 0.17, voice.timbre));
      } catch {}
    },
  };
}
