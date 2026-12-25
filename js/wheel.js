/* ==========================================================================
   Nightfarer Astrolabe Roulette Wheel (Canvas 2D, High-DPI)
   ========================================================================== */

(function () {
  const TWO_PI = Math.PI * 2;
  const POINTER_ANGLE = -Math.PI / 2; // 12 o'clock

  function normalizeAngle(rad) {
    return ((rad % TWO_PI) + TWO_PI) % TWO_PI;
  }

  /**
   * Cryptographically fair uniform float in [0, 1).
   */
  function cryptoRandomFloat() {
    if (window.crypto && window.crypto.getRandomValues) {
      const buf = new Uint32Array(1);
      window.crypto.getRandomValues(buf);
      return buf[0] / 4294967296;
    }
    return Math.random();
  }

  /**
   * Cryptographically fair uniform integer in [0, maxExclusive).
   */
  function cryptoRandomInt(maxExclusive) {
    if (maxExclusive <= 1) return 0;
    if (window.crypto && window.crypto.getRandomValues) {
      const maxUint = 4294967296;
      const limit = maxUint - (maxUint % maxExclusive);
      const buf = new Uint32Array(1);
      let val;
      do {
        window.crypto.getRandomValues(buf);
        val = buf[0];
      } while (val >= limit);
      return val % maxExclusive;
    }
    return Math.floor(Math.random() * maxExclusive);
  }

  // Smooth heavy-brass deceleration curve (quintic ease-out blended with quartic)
  function easeOutAstrolabe(t) {
    const inv = 1 - t;
    return 1 - inv * inv * inv * inv * (0.65 + 0.35 * inv);
  }

  class AstrolabeWheel {
    /**
     * @param {HTMLCanvasElement} canvas
     * @param {{ audio?: any, onSliceTick?: (char: any) => void }} options
     */
    constructor(canvas, options = {}) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.audio = options.audio || null;
      this.onSliceTick = options.onSliceTick || null;

      this.items = [];
      this.rotation = -Math.PI / 2;
      this.highlightedId = null;
      this.isSpinning = false;
      this.rafId = null;

      // Pointer physical recoil animation state
      this.pointerAngleOffset = 0;
      this.pointerVelocity = 0;

      // Ambient idle subtle breathing glow
      this.revealFlash = 0;

      this.resizeObserver = null;
      this.setupResize();
    }

    setupResize() {
      const handleResize = () => {
        const parent = this.canvas.parentElement;
        if (!parent) return;
        const rect = parent.getBoundingClientRect();
        const size = Math.max(260, Math.min(rect.width, 540));
        const dpr = Math.min(window.devicePixelRatio || 1, 2.5);

        this.logicalSize = size;
        this.canvas.width = Math.round(size * dpr);
        this.canvas.height = Math.round(size * dpr);
        this.canvas.style.width = `${size}px`;
        this.canvas.style.height = `${size}px`;

        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        this.draw();
      };

      handleResize();
      if (window.ResizeObserver) {
        this.resizeObserver = new ResizeObserver(handleResize);
        this.resizeObserver.observe(this.canvas.parentElement);
      } else {
        window.addEventListener('resize', handleResize);
      }
    }

    setItems(items, preserveHighlight = false) {
      this.items = Array.isArray(items) ? items.slice() : [];
      if (!preserveHighlight) {
        this.highlightedId = null;
      }
      this.draw();
    }

    getCurrentIndex() {
      const n = this.items.length;
      if (n === 0) return -1;
      const sliceAngle = TWO_PI / n;
      const rel = normalizeAngle(POINTER_ANGLE - this.rotation);
      return Math.floor(rel / sliceAngle) % n;
    }

    /**
     * Spin the wheel and resolve with the chosen Nightfarer object.
     * @param {{ eligibleIds?: Set<string> | null, fast?: boolean, reducedMotion?: boolean }} opts
     * @returns {Promise<any>}
     */
    spin(opts = {}) {
      if (this.isSpinning || this.items.length === 0) {
        return Promise.resolve(null);
      }

      const n = this.items.length;
      const eligibleIndices = [];
      for (let i = 0; i < n; i++) {
        if (!opts.eligibleIds || opts.eligibleIds.has(this.items[i].id)) {
          eligibleIndices.push(i);
        }
      }

      const pool = eligibleIndices.length > 0 ? eligibleIndices : this.items.map((_, idx) => idx);
      const targetIndex = pool[cryptoRandomInt(pool.length)];
      const winner = this.items[targetIndex];

      const sliceAngle = TWO_PI / n;
      // Land safely inside the slice (18%..82%) so pointer never looks ambiguous on a border
      const offsetInSlice = (0.18 + cryptoRandomFloat() * 0.64) * sliceAngle;
      const desiredMod = normalizeAngle(POINTER_ANGLE - (targetIndex * sliceAngle + offsetInSlice));

      const startRotation = this.rotation;
      const currentMod = normalizeAngle(startRotation);
      const deltaMod = normalizeAngle(desiredMod - currentMod);

      if (opts.reducedMotion) {
        this.rotation = startRotation + deltaMod;
        this.highlightedId = winner.id;
        this.revealFlash = 1;
        this.draw();
        if (this.audio) this.audio.playReveal();
        return Promise.resolve(winner);
      }

      const extraTurns = opts.fast ? 3 + cryptoRandomInt(2) : 6 + cryptoRandomInt(3);
      const totalDelta = extraTurns * TWO_PI + deltaMod;
      const durationMs = opts.fast ? 1750 : 4100 + cryptoRandomInt(550);

      this.isSpinning = true;
      this.highlightedId = null;
      this.revealFlash = 0;

      if (this.audio) this.audio.playLaunch();

      return new Promise((resolve) => {
        const startTime = performance.now();
        let lastSliceIdx = this.getCurrentIndex();
        let lastFrameTime = startTime;

        const step = (now) => {
          const dt = Math.min((now - lastFrameTime) / 1000, 0.05);
          lastFrameTime = now;

          const elapsed = now - startTime;
          const t = Math.min(elapsed / durationMs, 1);
          const eased = easeOutAstrolabe(t);
          this.rotation = startRotation + totalDelta * eased;

          // Approximate normalized speed for audio & pointer kick
          const speedRatio = Math.max(0, 1 - t);
          const currentIdx = this.getCurrentIndex();

          if (currentIdx !== lastSliceIdx && currentIdx !== -1) {
            lastSliceIdx = currentIdx;
            // Kick the hinged pointer backward as a brass pin strikes it
            this.pointerAngleOffset = Math.max(-0.42, this.pointerAngleOffset - (0.16 + speedRatio * 0.22));
            if (this.audio) this.audio.playTick(speedRatio);
            if (this.onSliceTick && this.items[currentIdx]) {
              this.onSliceTick(this.items[currentIdx]);
            }
          }

          // Spring-back physics for top pointer
          const springK = 220;
          const damping = 18;
          const acc = -springK * this.pointerAngleOffset - damping * this.pointerVelocity;
          this.pointerVelocity += acc * dt;
          this.pointerAngleOffset += this.pointerVelocity * dt;

          this.draw();

          if (t < 1) {
            this.rafId = requestAnimationFrame(step);
          } else {
            this.rotation = startRotation + totalDelta;
            this.pointerAngleOffset = 0;
            this.pointerVelocity = 0;
            this.isSpinning = false;
            this.highlightedId = winner.id;
            this.animateRevealFlash();
            if (this.audio) this.audio.playReveal();
            resolve(winner);
          }
        };

        this.rafId = requestAnimationFrame(step);
      });
    }

    animateRevealFlash() {
      const start = performance.now();
      const duration = 850;
      const tick = (now) => {
        const p = Math.min((now - start) / duration, 1);
        this.revealFlash = 1 - p;
        this.draw();
        if (p < 1 && !this.isSpinning) {
          requestAnimationFrame(tick);
        }
      };
      requestAnimationFrame(tick);
    }

    draw() {
      const ctx = this.ctx;
      const size = this.logicalSize || 460;
      const cx = size / 2;
      const cy = size / 2;
      const outerBezelR = size * 0.468;
      const wheelR = size * 0.428;
      const innerHubR = size * 0.135;

      ctx.clearRect(0, 0, size, size);

      // 1. Subtle Night's Tide atmospheric halo behind the astrolabe
      const halo = ctx.createRadialGradient(cx, cy, wheelR * 0.72, cx, cy, size * 0.5);
      halo.addColorStop(0, 'rgba(38, 66, 94, 0.24)');
      halo.addColorStop(0.7, 'rgba(200, 165, 96, 0.06)');
      halo.addColorStop(1, 'rgba(9, 13, 20, 0)');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, size, size);

      // 2. Outer engraved bronze/slate astrolabe bezel
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, outerBezelR, 0, TWO_PI);
      const bezelGrad = ctx.createRadialGradient(cx, cy, wheelR, cx, cy, outerBezelR);
      bezelGrad.addColorStop(0, '#161f2b');
      bezelGrad.addColorStop(0.65, '#0e141d');
      bezelGrad.addColorStop(1, '#1c242e');
      ctx.fillStyle = bezelGrad;
      ctx.fill();

      // Tarnished gold hairline rings
      ctx.strokeStyle = 'rgba(200, 165, 96, 0.48)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, outerBezelR - 4.5, 0, TWO_PI);
      ctx.strokeStyle = 'rgba(200, 165, 96, 0.16)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Fine degree ticks around the fixed bezel (72 divisions)
      for (let k = 0; k < 72; k++) {
        const a = (k / 72) * TWO_PI;
        const isMajor = k % 6 === 0;
        const r1 = outerBezelR - (isMajor ? 9 : 6);
        const r2 = outerBezelR - 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
        ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
        ctx.strokeStyle = isMajor ? 'rgba(200, 165, 96, 0.55)' : 'rgba(200, 165, 96, 0.2)';
        ctx.lineWidth = isMajor ? 1.3 : 0.8;
        ctx.stroke();
      }
      ctx.restore();

      // 3. Rotating Nightfarer slices
      const n = this.items.length;
      if (n === 0) {
        this.drawEmptyWheel(ctx, cx, cy, wheelR);
      } else {
        const sliceAngle = TWO_PI / n;
        const activeIdx = this.getCurrentIndex();

        for (let i = 0; i < n; i++) {
          const char = this.items[i];
          const startA = this.rotation + i * sliceAngle;
          const endA = startA + sliceAngle;
          const midA = startA + sliceAngle / 2;
          const isWinner = !this.isSpinning && this.highlightedId === char.id;
          const isUnderPointer = this.isSpinning && i === activeIdx;

          ctx.save();
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.arc(cx, cy, wheelR, startA, endA);
          ctx.closePath();

          // Deep stone-heraldic radial fill
          const sliceGrad = ctx.createRadialGradient(cx, cy, innerHubR * 0.8, cx, cy, wheelR);
          sliceGrad.addColorStop(0, '#0d131c');
          sliceGrad.addColorStop(0.55, char.sliceColor);
          sliceGrad.addColorStop(1, this.darkenHex(char.sliceColor, 0.35));
          ctx.fillStyle = sliceGrad;
          ctx.fill();

          // Active/winner subtle golden illumination
          if (isWinner) {
            const winGrad = ctx.createRadialGradient(cx, cy, innerHubR, cx, cy, wheelR);
            winGrad.addColorStop(0, `rgba(200, 165, 96, ${0.14 + this.revealFlash * 0.22})`);
            winGrad.addColorStop(0.8, `rgba(200, 165, 96, ${0.24 + this.revealFlash * 0.28})`);
            winGrad.addColorStop(1, `rgba(232, 222, 200, ${0.16 + this.revealFlash * 0.22})`);
            ctx.fillStyle = winGrad;
            ctx.fill();
          } else if (isUnderPointer) {
            ctx.fillStyle = 'rgba(200, 165, 96, 0.1)';
            ctx.fill();
          }

          // Engraved gold sector divider
          ctx.strokeStyle = isWinner
            ? 'rgba(232, 211, 155, 0.92)'
            : 'rgba(200, 165, 96, 0.32)';
          ctx.lineWidth = isWinner ? 1.8 : 1;
          ctx.stroke();

          // Outer subtle accent arc per character
          ctx.beginPath();
          ctx.arc(cx, cy, wheelR - 3, startA + 0.015, endA - 0.015);
          ctx.strokeStyle = isWinner ? '#e8d39b' : char.sliceAccent;
          ctx.globalAlpha = isWinner ? 0.95 : 0.52;
          ctx.lineWidth = isWinner ? 3.5 : 2.2;
          ctx.stroke();
          ctx.globalAlpha = 1;

          // Character label & heraldic emblem arranged radially
          ctx.translate(cx, cy);
          ctx.rotate(midA);

          // Emblem near outer rim
          const emblemRadius = wheelR * 0.81;
          const emblemSize = Math.max(9, Math.min(15, wheelR * (n > 8 ? 0.068 : 0.078)));
          ctx.save();
          ctx.translate(emblemRadius, 0);
          ctx.rotate(Math.PI / 2);
          if (window.drawNightfarerEmblem) {
            window.drawNightfarerEmblem(
              ctx,
              char.emblem,
              emblemSize,
              isWinner ? '#f3e5c0' : 'rgba(232, 222, 200, 0.78)'
            );
          }
          ctx.restore();

          // Japanese Name (crisp ceremonial serif)
          const fontSize = Math.max(11, Math.min(16, wheelR * (n <= 4 ? 0.088 : n <= 7 ? 0.078 : 0.068)));
          ctx.font = `600 ${fontSize}px "Shippori Mincho", "Yu Mincho", Georgia, serif`;
          ctx.textAlign = 'right';
          ctx.textBaseline = 'middle';

          const textX = wheelR * 0.68;
          ctx.fillStyle = isWinner ? '#fff6de' : '#e8dec8';
          ctx.shadowColor = 'rgba(0, 0, 0, 0.78)';
          ctx.shadowBlur = 4;
          ctx.fillText(char.nameJa, textX, n <= 6 ? -5 : -3.5);

          // English Subtitle (restrained, small)
          const subSize = Math.max(8, Math.min(10.5, fontSize * 0.62));
          ctx.font = `500 ${subSize}px "Cinzel", Georgia, serif`;
          ctx.fillStyle = isWinner ? '#e8c982' : 'rgba(200, 165, 96, 0.74)';
          ctx.fillText(char.nameEn, textX, n <= 6 ? 10 : 8.5);

          ctx.shadowBlur = 0;
          ctx.restore();
        }

        // Brass peg pins at every sector border
        for (let i = 0; i < n; i++) {
          const a = this.rotation + i * sliceAngle;
          const px = cx + Math.cos(a) * (wheelR - 1);
          const py = cy + Math.sin(a) * (wheelR - 1);
          ctx.beginPath();
          ctx.arc(px, py, 2.7, 0, TWO_PI);
          ctx.fillStyle = '#d6b46c';
          ctx.fill();
          ctx.strokeStyle = '#090d14';
          ctx.lineWidth = 0.9;
          ctx.stroke();
        }
      }

      // 4. Inner concentric astrolabe ring & Site-of-Grace center medallion
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, wheelR, 0, TWO_PI);
      ctx.strokeStyle = 'rgba(200, 165, 96, 0.62)';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Inner hub shadow
      ctx.beginPath();
      ctx.arc(cx, cy, innerHubR + 5, 0, TWO_PI);
      ctx.fillStyle = 'rgba(5, 8, 13, 0.65)';
      ctx.fill();

      // Hub body
      ctx.beginPath();
      ctx.arc(cx, cy, innerHubR, 0, TWO_PI);
      const hubGrad = ctx.createRadialGradient(cx, cy - innerHubR * 0.3, 2, cx, cy, innerHubR);
      hubGrad.addColorStop(0, '#222d3b');
      hubGrad.addColorStop(0.75, '#101620');
      hubGrad.addColorStop(1, '#090d14');
      ctx.fillStyle = hubGrad;
      ctx.fill();

      ctx.strokeStyle = '#c8a560';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, innerHubR * 0.78, 0, TWO_PI);
      ctx.strokeStyle = 'rgba(200, 165, 96, 0.34)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Central Elden-inspired intertwined grace star (subtle 8-point geometric sigil)
      this.drawGraceSigil(ctx, cx, cy, innerHubR * 0.44);
      ctx.restore();

      // 5. Fixed top tarnished-gold pointer with physical recoil deflection
      this.drawPointer(ctx, cx, cy - wheelR - 14, size * 0.056);
    }

    drawEmptyWheel(ctx, cx, cy, wheelR) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, wheelR, 0, TWO_PI);
      ctx.fillStyle = '#111822';
      ctx.fill();

      ctx.font = '500 14px "Shippori Mincho", serif';
      ctx.fillStyle = '#8a939e';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('夜渡りを1人以上選択してください', cx, cy + wheelR * 0.48);
      ctx.restore();
    }

    drawGraceSigil(ctx, cx, cy, r) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.strokeStyle = 'rgba(218, 184, 114, 0.85)';
      ctx.lineWidth = 1.15;

      // Vertical grace flare
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.15);
      ctx.quadraticCurveTo(r * 0.16, 0, 0, r * 1.15);
      ctx.quadraticCurveTo(-r * 0.16, 0, 0, -r * 1.15);
      ctx.stroke();

      // Horizontal flare
      ctx.beginPath();
      ctx.moveTo(-r * 0.85, 0);
      ctx.quadraticCurveTo(0, r * 0.14, r * 0.85, 0);
      ctx.quadraticCurveTo(0, -r * 0.14, -r * 0.85, 0);
      ctx.stroke();

      // Inner halo ring
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.48, 0, TWO_PI);
      ctx.strokeStyle = 'rgba(200, 165, 96, 0.45)';
      ctx.stroke();

      // Warm core dot
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.13, 0, TWO_PI);
      ctx.fillStyle = '#f3dca4';
      ctx.fill();
      ctx.restore();
    }

    drawPointer(ctx, pivotX, pivotY, scale) {
      ctx.save();
      ctx.translate(pivotX, pivotY);
      ctx.rotate(this.pointerAngleOffset);

      // Shadow
      ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 3;

      // Spearhead pointer pointing downward into the wheel
      ctx.beginPath();
      ctx.moveTo(0, scale * 1.28); // Sharp tip
      ctx.lineTo(scale * 0.48, scale * 0.12);
      ctx.lineTo(0, -scale * 0.28);
      ctx.lineTo(-scale * 0.48, scale * 0.12);
      ctx.closePath();

      const grad = ctx.createLinearGradient(-scale * 0.5, 0, scale * 0.5, scale * 1.2);
      grad.addColorStop(0, '#f2dfa8');
      grad.addColorStop(0.5, '#c8a560');
      grad.addColorStop(1, '#7d6130');
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.strokeStyle = '#241b0c';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Center ridge highlight
      ctx.shadowBlur = 0;
      ctx.beginPath();
      ctx.moveTo(0, scale * 0.05);
      ctx.lineTo(0, scale * 1.05);
      ctx.strokeStyle = 'rgba(255, 248, 224, 0.72)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Pivot rivet
      ctx.beginPath();
      ctx.arc(0, scale * 0.08, scale * 0.14, 0, TWO_PI);
      ctx.fillStyle = '#141b26';
      ctx.fill();
      ctx.strokeStyle = '#e5c989';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      ctx.restore();
    }

    darkenHex(hex, amount) {
      const clean = hex.replace('#', '');
      const num = parseInt(clean, 16);
      const r = Math.max(0, Math.round(((num >> 16) & 255) * (1 - amount)));
      const g = Math.max(0, Math.round(((num >> 8) & 255) * (1 - amount)));
      const b = Math.max(0, Math.round((num & 255) * (1 - amount)));
      return `rgb(${r}, ${g}, ${b})`;
    }
  }

  window.AstrolabeWheel = AstrolabeWheel;
})();
