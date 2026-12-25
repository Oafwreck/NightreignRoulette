/* ==========================================================================
   Synthesized Web Audio Engine — Tarnished Astrolabe Detents & FromSoft Toll
   Zero external audio assets required; works completely offline.
   ========================================================================== */

(function () {
  class NightreignAudio {
    constructor() {
      this.ctx = null;
      this.enabled = true;
      this.lastTickTime = 0;
    }

    setEnabled(flag) {
      this.enabled = Boolean(flag);
    }

    ensureContext() {
      if (!this.enabled) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    /**
     * Subtle bronze detent click as a slice boundary passes the pointer.
     * Throttled to avoid audio pileup on dense 100-slice wheels.
     * @param {number} velocityRatio 0..1 normalized wheel speed
     */
    playTick(velocityRatio = 0.5) {
      const ctx = this.ensureContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      if (now - this.lastTickTime < 0.028) return;
      this.lastTickTime = now;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();

      const baseFreq = 460 + velocityRatio * 300;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(160, now + 0.032);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(980, now);
      filter.Q.setValueAtTime(2.6, now);

      const peakGain = 0.048 + (1 - velocityRatio) * 0.032;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peakGain, now + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.042);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.048);
    }

    /**
     * Solemn FromSoftware-inspired reveal: deep bronze sub-impact + ethereal
     * tarnished-gold fifth/octave resonance.
     */
    playReveal() {
      const ctx = this.ensureContext();
      if (!ctx) return;

      const now = ctx.currentTime;

      // 1. Deep ceremonial sub-impact (like a distant cathedral bell / boss banner drop)
      const subOsc = ctx.createOscillator();
      const subGain = ctx.createGain();
      subOsc.type = 'sine';
      subOsc.frequency.setValueAtTime(86, now);
      subOsc.frequency.exponentialRampToValueAtTime(44, now + 0.45);
      subGain.gain.setValueAtTime(0.0001, now);
      subGain.gain.linearRampToValueAtTime(0.16, now + 0.025);
      subGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.85);
      subOsc.connect(subGain);
      subGain.connect(ctx.destination);
      subOsc.start(now);
      subOsc.stop(now + 1.9);

      // 2. Ethereal dark-Dorian tarnished-brass swell (D2, A2, D3, A3, E4, F4 shimmer)
      const partials = [
        { freq: 110.0, gain: 0.065, attack: 0.08, decay: 2.35, type: 'triangle' },
        { freq: 146.83, gain: 0.072, attack: 0.06, decay: 2.55, type: 'sine' },
        { freq: 220.0, gain: 0.052, attack: 0.12, decay: 2.2, type: 'sine' },
        { freq: 293.66, gain: 0.042, attack: 0.16, decay: 1.95, type: 'triangle' },
        { freq: 440.0, gain: 0.024, attack: 0.22, decay: 1.65, type: 'sine' },
        { freq: 523.25, gain: 0.014, attack: 0.28, decay: 1.35, type: 'sine' }
      ];

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1650, now);
      lp.frequency.exponentialRampToValueAtTime(620, now + 2.4);
      lp.connect(ctx.destination);

      partials.forEach((p, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const t0 = now + idx * 0.028;
        osc.type = p.type;
        osc.frequency.setValueAtTime(p.freq, t0);
        // Subtle detuned choral warmth
        osc.detune.setValueAtTime((idx % 2 === 0 ? -1 : 1) * 3.5, t0);

        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.linearRampToValueAtTime(p.gain, t0 + p.attack);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + p.decay);

        osc.connect(gain);
        gain.connect(lp);

        osc.start(t0);
        osc.stop(t0 + p.decay + 0.08);
      });
    }

    /**
     * Heavy stone-mechanism release sound on spin launch.
     */
    playLaunch() {
      const ctx = this.ensureContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(145, now);
      osc.frequency.exponentialRampToValueAtTime(72, now + 0.18);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.095, now + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.22);
    }
  }

  window.NightreignAudio = NightreignAudio;
})();
