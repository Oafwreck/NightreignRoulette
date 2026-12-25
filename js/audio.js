/* ==========================================================================
   Synthesized Web Audio Engine — Tarnished Astrolabe Detents & Grace Chime
   Zero external audio assets required; works completely offline.
   ========================================================================== */

(function () {
  class NightreignAudio {
    constructor() {
      this.ctx = null;
      this.enabled = true;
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
     * Subtle metallic detent tick as a slice boundary passes the pointer.
     * @param {number} velocityRatio 0..1 normalized wheel speed
     */
    playTick(velocityRatio = 0.5) {
      const ctx = this.ensureContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();

      // Higher subtle pitch when spinning faster, deeper heavy click as it slows
      const baseFreq = 520 + velocityRatio * 340;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(190, now + 0.032);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1100, now);
      filter.Q.setValueAtTime(2.4, now);

      const peakGain = 0.055 + (1 - velocityRatio) * 0.035;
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
     * Deep resonant chime inspired by a Site of Grace activation on final selection.
     */
    playReveal() {
      const ctx = this.ensureContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      // D minor / Dorian solemn fifth + shimmer (D3, A3, D4, F4, A4)
      const partials = [
        { freq: 146.83, gain: 0.075, decay: 1.65, type: 'sine' },
        { freq: 220.0, gain: 0.06, decay: 1.45, type: 'triangle' },
        { freq: 293.66, gain: 0.055, decay: 1.35, type: 'sine' },
        { freq: 440.0, gain: 0.03, decay: 1.1, type: 'sine' },
        { freq: 587.33, gain: 0.018, decay: 0.85, type: 'sine' }
      ];

      partials.forEach((p, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = p.type;
        osc.frequency.setValueAtTime(p.freq, now + idx * 0.025);

        gain.gain.setValueAtTime(0.0001, now + idx * 0.025);
        gain.gain.linearRampToValueAtTime(p.gain, now + idx * 0.025 + 0.035);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.025 + p.decay);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now + idx * 0.025);
        osc.stop(now + idx * 0.025 + p.decay + 0.05);
      });
    }

    /**
     * Soft stone-latch sound for starting a spin.
     */
    playLaunch() {
      const ctx = this.ensureContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(92, now + 0.14);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.08, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.18);
    }
  }

  window.NightreignAudio = NightreignAudio;
})();
