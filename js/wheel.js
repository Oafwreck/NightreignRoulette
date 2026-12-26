/* ==========================================================================
   Nightfarer Astrolabe Roulette Wheel (Canvas 2D, High-DPI, Offscreen Cached)
   Pre-renders static bezel, rotating disc (up to 120+ slices), and center hub
   into offscreen layers so 60-144 FPS spin only composites 3 cached bitmaps.
   ========================================================================== */

(function () {
  const TWO_PI = Math.PI * 2;
  const { random, normalizeAngle, cumulativeAngles, currentIndex, landingAngle } = window.NR_STATE;

  // Heavy forged-brass deceleration curve
  function easeOutAstrolabe(t) {
    const inv = 1 - t;
    return 1 - inv * inv * inv * inv * (0.65 + 0.35 * inv);
  }

  function truncateLabel(ctx, text, maxWidth) {
    const measure = str => (ctx.measureText(str)?.width ?? str.length * 8);
    if (measure(text) <= maxWidth) return text;
    let out = text;
    while (out.length > 2 && measure(out + '…') > maxWidth) {
      out = out.slice(0, -1);
    }
    return out + '…';
  }

  function makeLayer(pixelSize, dpr) {
    if (typeof document === 'undefined' || !document.createElement) return null;
    const canvas = document.createElement('canvas');
    canvas.width = pixelSize;
    canvas.height = pixelSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { canvas, ctx };
  }

  class AstrolabeWheel {
    /**
     * @param {HTMLCanvasElement} canvas
     * @param {{ audio?: any, onSliceTick?: (entry: any) => void }} options
     */
    constructor(canvas, options = {}) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.audio = options.audio || null;
      this.onSliceTick = options.onSliceTick || null;

      this.items = [];
      this.cumulativeAngles = [0];
      this.rotation = -Math.PI / 2;
      this.highlightedId = null;
      this.isSpinning = false;
      this.rafId = null;

      this.pointerAngleOffset = 0;
      this.pointerVelocity = 0;
      this.revealFlash = 0;

      // Offscreen cached bitmaps for constant-time O(1) per-frame spin rendering
      this.dpr = 1;
      this.logicalSize = 480;
      this.bgLayer = null;
      this.discLayer = null;
      this.hubLayer = null;
      this.cacheDirtyBg = true;
      this.cacheDirtyDisc = true;

      this.resizeObserver = null;
      this.setupResize();
    }

    setupResize() {
      const handleResize = () => {
        const parent = this.canvas.parentElement;
        if (!parent) return;
        const rect = parent.getBoundingClientRect();
        const size = Math.max(260, Math.min(rect.width, 500));
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const pixelSize = Math.round(size * dpr);

        this.logicalSize = size;
        this.dpr = dpr;
        this.canvas.width = pixelSize;
        this.canvas.height = pixelSize;
        this.canvas.style.width = `${size}px`;
        this.canvas.style.height = `${size}px`;

        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        this.cacheDirtyBg = true;
        this.cacheDirtyDisc = true;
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

    invalidateDisc() {
      this.cacheDirtyDisc = true;
    }

    setItems(items, selectedId = null) {
      if (this.isSpinning) return;
      this.items = items;
      this.cumulativeAngles = cumulativeAngles(items);
      const index = items.findIndex(item => item.id === selectedId);
      this.highlightedId = index < 0 ? null : selectedId;
      this.rotation = items.length ? landingAngle(this.cumulativeAngles, Math.max(index, 0), () => 0.5) : 0;
      this.cacheDirtyDisc = true;
      this.stopReveal();
      this.draw();
    }

    getCurrentIndex() {
      return currentIndex(this.cumulativeAngles, this.rotation);
    }

    playSound(method, value) {
      try { this.audio?.[method](value); } catch { this.audio = null; }
    }

    spin({ targetId, fast, reducedMotion }) {
      const targetIndex = this.items.findIndex(item => item.id === targetId);
      if (this.isSpinning || targetIndex < 0) return Promise.resolve(null);
      this.stopReveal();
      const winner = this.items[targetIndex];
      const desiredMod = landingAngle(this.cumulativeAngles, targetIndex);
      const startRotation = this.rotation;
      const currentMod = normalizeAngle(startRotation);
      const deltaMod = normalizeAngle(desiredMod - currentMod);

      if (reducedMotion) {
        this.rotation = desiredMod;
        this.highlightedId = winner.id;
        this.revealFlash = 0;
        this.draw();
        this.playSound('playReveal');
        return Promise.resolve(winner);
      }

      const extraTurns = fast ? 6 : 11 + Math.floor(random() * 4);
      const totalDelta = extraTurns * TWO_PI + deltaMod;
      const durationMs = fast ? 3500 : 8200 + random() * 1100;

      this.isSpinning = true;
      this.highlightedId = null;
      this.revealFlash = 0;

      // Ensure offscreen layers are warm before the first animation frame
      this.ensureCaches();
      this.playSound('playLaunch');

      return new Promise((resolve, reject) => {
        const startTime = performance.now();
        let lastSliceIdx = this.getCurrentIndex();
        let lastFrameTime = startTime;

        const frame = (now) => {
          const dt = Math.min((now - lastFrameTime) / 1000, 0.05);
          lastFrameTime = now;

          const elapsed = Math.max(0, now - startTime);
          const t = Math.min(elapsed / durationMs, 1);
          const eased = easeOutAstrolabe(t);
          this.rotation = startRotation + totalDelta * eased;

          const speedRatio = Math.max(0, 1 - t);
          const currentIdx = this.getCurrentIndex();

          if (currentIdx !== lastSliceIdx && currentIdx !== -1) {
            lastSliceIdx = currentIdx;
            const kick = this.items.length > 30 ? 0.1 + speedRatio * 0.12 : 0.16 + speedRatio * 0.22;
            this.pointerAngleOffset = Math.max(-0.4, this.pointerAngleOffset - kick);
            this.playSound('playTick', speedRatio);
            if (this.onSliceTick && this.items[currentIdx]) {
              this.onSliceTick(this.items[currentIdx]);
            }
          }

          const springK = 220;
          const damping = 18;
          const acc = -springK * this.pointerAngleOffset - damping * this.pointerVelocity;
          this.pointerVelocity += acc * dt;
          this.pointerAngleOffset += this.pointerVelocity * dt;

          this.draw();

          if (t < 1) {
            this.rafId = requestAnimationFrame(step);
          } else {
            this.rotation = desiredMod;
            this.pointerAngleOffset = 0;
            this.pointerVelocity = 0;
            this.isSpinning = false;
            this.highlightedId = winner.id;
            this.animateRevealFlash();
            this.playSound('playReveal');
            resolve(winner);
          }
        };

        const step = now => {
          try {
            frame(now);
          } catch (error) {
            this.isSpinning = false;
            this.pointerAngleOffset = this.pointerVelocity = 0;
            reject(error);
          }
        };
        this.rafId = requestAnimationFrame(step);
      });
    }

    stopReveal() {
      if (this.revealFrame != null) cancelAnimationFrame(this.revealFrame);
      this.revealFrame = null;
      this.revealFlash = 0;
    }

    animateRevealFlash() {
      const start = performance.now();
      this.particles = Array.from({ length: 22 }, () => ({
        x: random() * 1.15 - 0.575, y: random() * 0.95 - 0.38,
        drift: random() * 0.25 - 0.125, lift: 0.24 + random() * 0.42, r: 0.7 + random() * 1.5
      }));
      const tick = now => {
        this.revealFlash = Math.min(1, Math.max(0, 1 - (now - start) / 1100));
        this.draw();
        if (this.revealFlash > 0) this.revealFrame = requestAnimationFrame(tick);
      };
      tick(start);
    }

    ensureCaches() {
      const size = this.logicalSize || 480;
      const pixelSize = Math.round(size * this.dpr);

      if (this.cacheDirtyBg || !this.bgLayer || this.bgLayer.canvas.width !== pixelSize) {
        this.bgLayer = makeLayer(pixelSize, this.dpr);
        this.hubLayer = makeLayer(pixelSize, this.dpr);
        if (this.bgLayer) {
          this.bgLayer.ctx.clearRect(0, 0, size, size);
          this.renderBezel(this.bgLayer.ctx, size);
        }
        if (this.hubLayer) {
          this.hubLayer.ctx.clearRect(0, 0, size, size);
          this.renderHub(this.hubLayer.ctx, size);
        }
        this.cacheDirtyBg = false;
      }

      if (this.cacheDirtyDisc || !this.discLayer || this.discLayer.canvas.width !== pixelSize) {
        this.discLayer = makeLayer(pixelSize, this.dpr);
        if (this.discLayer) {
          this.discLayer.ctx.clearRect(0, 0, size, size);
          this.renderDisc(this.discLayer.ctx, size, 0);
        }
        this.cacheDirtyDisc = false;
      }
    }

    draw() {
      const ctx = this.ctx;
      const size = this.logicalSize || 480;
      const cx = size / 2;
      const cy = size / 2;
      const wheelR = size * 0.422;

      this.ensureCaches();
      ctx.clearRect(0, 0, size, size);

      // 1. Static bezel & baked atmospheric drop-shadow
      if (this.bgLayer) {
        ctx.drawImage(this.bgLayer.canvas, 0, 0, size, size);
      } else {
        this.renderBezel(ctx, size);
      }

      // 2. Rotating wheel disc (single O(1) GPU drawImage when cached!)
      if (this.discLayer) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(this.rotation);
        ctx.drawImage(this.discLayer.canvas, -cx, -cy, size, size);
        ctx.restore();
      } else {
        this.renderDisc(ctx, size, this.rotation);
      }

      // 3. Lightweight dynamic highlight for ONLY the 1 active or winning slice
      if (this.items.length > 0) {
        const activeIdx = this.isSpinning
          ? this.getCurrentIndex()
          : this.items.findIndex(item => item.id === this.highlightedId);
        if (activeIdx >= 0) {
          this.renderSliceHighlight(ctx, size, activeIdx, !this.isSpinning);
        }
      }

      // 4. Static center Roundtable Grace hub medallion
      if (this.hubLayer) {
        ctx.drawImage(this.hubLayer.canvas, 0, 0, size, size);
      } else {
        this.renderHub(ctx, size);
      }

      // 5. Reveal grace halo & particles (only during 1.1s reveal)
      if (this.revealFlash) this.drawBlessing(ctx, cx, cy, wheelR);

      // 6. Sculpted top pointer with physical recoil
      this.drawPointer(ctx, cx, cy - wheelR - size * 0.036, size * 0.054);
    }

    renderBezel(ctx, size) {
      const cx = size / 2;
      const cy = size / 2;
      const outerHaloR = size * 0.486;
      const outerBezelR = size * 0.468;
      const wheelR = size * 0.422;

      // Baked soft drop shadow & moonlight aura (replaces expensive CSS filter: drop-shadow)
      const halo = ctx.createRadialGradient(cx, cy, wheelR * 0.58, cx, cy, size * 0.5);
      halo.addColorStop(0, 'rgba(34, 62, 92, 0.28)');
      halo.addColorStop(0.72, 'rgba(191, 160, 94, 0.075)');
      halo.addColorStop(0.92, 'rgba(2, 4, 8, 0.45)');
      halo.addColorStop(1, 'rgba(4, 6, 10, 0)');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, size, size);

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, outerHaloR, 0, TWO_PI);
      ctx.strokeStyle = 'rgba(191, 160, 94, 0.14)';
      ctx.lineWidth = 0.85;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, outerBezelR, 0, TWO_PI);
      const bezelGrad = ctx.createLinearGradient(cx - outerBezelR, cy - outerBezelR, cx + outerBezelR, cy + outerBezelR);
      bezelGrad.addColorStop(0, '#272118');
      bezelGrad.addColorStop(0.32, '#111620');
      bezelGrad.addColorStop(0.7, '#090c13');
      bezelGrad.addColorStop(1, '#221d15');
      ctx.fillStyle = bezelGrad;
      ctx.fill();

      ctx.strokeStyle = 'rgba(218, 184, 114, 0.54)';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, outerBezelR - 3.5, 0, TWO_PI);
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.76)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, outerBezelR - 5.2, 0, TWO_PI);
      ctx.strokeStyle = 'rgba(191, 160, 94, 0.22)';
      ctx.lineWidth = 0.9;
      ctx.stroke();

      for (let k = 0; k < 72; k++) {
        const a = (k / 72) * TWO_PI;
        const isCardinal = k % 18 === 0;
        const isMajor = k % 6 === 0;
        const r1 = outerBezelR - (isCardinal ? 12 : isMajor ? 10 : 6.5);
        const r2 = outerBezelR - 2.5;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
        ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
        ctx.strokeStyle = isMajor ? 'rgba(230, 198, 132, 0.6)' : 'rgba(191, 160, 94, 0.2)';
        ctx.lineWidth = isMajor ? 1.25 : 0.75;
        ctx.stroke();
      }

      [0, Math.PI / 2, Math.PI].forEach(a => {
        const rx = cx + Math.cos(a) * (outerBezelR - 10.5);
        const ry = cy + Math.sin(a) * (outerBezelR - 10.5);
        ctx.save();
        ctx.translate(rx, ry);
        ctx.rotate(a + Math.PI / 4);
        ctx.fillStyle = '#bfa05e';
        ctx.fillRect(-2.4, -2.4, 4.8, 4.8);
        ctx.restore();
      });
      ctx.restore();
    }

    renderDisc(ctx, size, rotationOffset) {
      const cx = size / 2;
      const cy = size / 2;
      const wheelR = size * 0.422;
      const innerHubR = size * 0.136;
      const n = this.items.length;

      if (n === 0) {
        this.drawEmptyWheel(ctx, cx, cy, wheelR);
        return;
      }

      const isCartesian = Boolean(this.items[0]?.challenge);
      const isShuffled = Boolean(this.items[0]?.shuffled);
      const isGroupedDense = isCartesian && !isShuffled && n > 36;
      const isFineWedge = n > 50;

      // Reuse radial gradient per unique slice fill color instead of allocating 120 gradients!
      const gradCache = new Map();
      const getSliceGradient = hex => {
        let g = gradCache.get(hex);
        if (!g) {
          g = ctx.createRadialGradient(cx, cy, innerHubR * 0.85, cx, cy, wheelR);
          g.addColorStop(0, '#070a10');
          g.addColorStop(0.28, this.darkenHex(hex, 0.26));
          g.addColorStop(0.72, hex);
          g.addColorStop(1, this.darkenHex(hex, 0.4));
          gradCache.set(hex, g);
        }
        return g;
      };

      const groups = [];
      for (let i = 0; i < n; i++) {
        const item = this.items[i];
        const startA = rotationOffset + this.cumulativeAngles[i];
        const endA = rotationOffset + this.cumulativeAngles[i + 1];
        const sliceAngle = endA - startA;
        const midA = startA + sliceAngle / 2;

        if (isGroupedDense) {
          const lastGroup = groups.at(-1);
          if (lastGroup && lastGroup.charId === item.charId) {
            lastGroup.endA = endA;
            lastGroup.count++;
          } else {
            groups.push({ char: item, charId: item.charId, startA, endA, count: 1 });
          }
        }

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, wheelR, startA, endA);
        ctx.closePath();

        const subShift = isCartesian && !isShuffled && item.challengeIndex % 2 === 1 ? 0.22 : 0;
        const baseColor = subShift ? this.darkenHex(item.sliceColor, subShift) : item.sliceColor;
        ctx.fillStyle = getSliceGradient(baseColor);
        ctx.fill();

        if (!isFineWedge) {
          ctx.strokeStyle = 'rgba(235, 210, 155, 0.065)';
          ctx.lineWidth = 0.75;
          ctx.beginPath();
          ctx.arc(cx, cy, wheelR * 0.64, startA + 0.008, endA - 0.008);
          ctx.stroke();
        }

        const isStrongDivider = !isCartesian || isShuffled || item.challengeIndex === 0;
        if (!isFineWedge) {
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + Math.cos(startA) * wheelR, cy + Math.sin(startA) * wheelR);
          ctx.strokeStyle = 'rgba(0, 0, 0, 0.52)';
          ctx.lineWidth = n > 24 ? 1.5 : 2.3;
          ctx.stroke();
        }

        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(startA) * wheelR, cy + Math.sin(startA) * wheelR);
        ctx.strokeStyle = isStrongDivider
          ? (isFineWedge ? 'rgba(206, 170, 102, 0.22)' : 'rgba(206, 170, 102, 0.42)')
          : 'rgba(206, 170, 102, 0.16)';
        ctx.lineWidth = isFineWedge ? 0.65 : (n > 24 ? 0.85 : 1.1);
        ctx.stroke();

        // Outer enamel accent arc
        const arcPad = isFineWedge ? 0.002 : (n > 24 ? 0.006 : 0.015);
        ctx.beginPath();
        ctx.arc(cx, cy, wheelR - 3.5, startA + arcPad, endA - arcPad);
        ctx.strokeStyle = item.sliceAccent;
        ctx.globalAlpha = isCartesian && !isShuffled && item.challengeIndex % 2 === 1 ? 0.38 : 0.68;
        ctx.lineWidth = n > 24 ? 2.6 : 2.2;
        ctx.stroke();
        ctx.globalAlpha = 1;

        // Per-sector text & emblems (rendered ONCE into offscreen cache, never per-frame!)
        const arcPx = sliceAngle * (wheelR * 0.78);
        if (!isGroupedDense && arcPx >= 10) {
          ctx.translate(cx, cy);
          ctx.rotate(midA);

          if (!isCartesian && arcPx >= 36) {
            const emblemRadius = wheelR * (item.weight > 1 ? 0.74 : 0.815);
            const emblemSize = Math.min(14.5, wheelR * 0.072, sliceAngle * emblemRadius * 0.36);
            ctx.save();
            ctx.translate(emblemRadius, 0);
            ctx.rotate(Math.PI / 2);
            if (window.drawNightfarerEmblem) {
              window.drawNightfarerEmblem(ctx, item.emblem, emblemSize, 'rgba(239, 230, 211, 0.84)');
            }
            ctx.restore();

            if (item.weight > 1) {
              this.drawWeightBadge(ctx, wheelR * 0.875, item.weight);
            }

            const subtitle = sliceAngle * wheelR > 68;
            const fontSize = Math.min(16, Math.max(10, wheelR * 0.074), sliceAngle * wheelR * 0.37);
            const textX = wheelR * (item.weight > 1 ? 0.63 : 0.695);
            const maxWidth = textX - innerHubR - 10;
            ctx.textBaseline = 'middle';
            ctx.textAlign = 'right';
            ctx.font = `600 ${fontSize}px "Shippori Mincho", "Yu Mincho", Georgia, serif`;
            ctx.fillStyle = '#f1e8d6';
            ctx.fillText(item.nameJa, textX, subtitle ? -5.5 : 0, maxWidth);
            if (subtitle) {
              ctx.font = `500 ${Math.min(10, Math.max(8, fontSize * 0.62))}px "Cinzel", Georgia, serif`;
              ctx.fillStyle = 'rgba(218, 184, 114, 0.82)';
              ctx.fillText(item.nameEn, textX, 9.5, maxWidth);
            }
          } else if (!isCartesian) {
            const hasWeight = item.weight > 1 && arcPx >= 17;
            const textX = wheelR * (hasWeight ? 0.83 : 0.90);
            const maxWidth = textX - innerHubR - 10;
            const fontSize = Math.min(13, Math.max(8.5, arcPx * 0.48));
            ctx.textAlign = 'right';
            ctx.textBaseline = 'middle';
            ctx.font = `600 ${fontSize}px "Shippori Mincho", "Yu Mincho", Georgia, serif`;
            ctx.fillStyle = '#f1e8d6';
            ctx.fillText(item.nameJa, textX, 0, maxWidth);
            if (hasWeight) {
              ctx.font = '600 9px "Cinzel", sans-serif';
              ctx.fillStyle = '#ead29c';
              ctx.fillText('×' + item.weight, wheelR * 0.925, 0);
            }
          } else if (arcPx >= 32) {
            const textX = wheelR * 0.88;
            const maxWidth = textX - innerHubR - 12;
            const nameSize = Math.min(13.5, Math.max(10, arcPx * 0.27));
            const vowSize = Math.min(10.5, Math.max(8.5, arcPx * 0.2));
            ctx.textAlign = 'right';
            ctx.textBaseline = 'middle';
            ctx.font = `600 ${nameSize}px "Shippori Mincho", Georgia, serif`;
            ctx.fillStyle = '#f1e8d6';
            ctx.fillText(item.nameJa, textX, -vowSize * 0.62, maxWidth);
            ctx.font = `500 ${vowSize}px "Noto Sans JP", sans-serif`;
            ctx.fillStyle = 'rgba(234, 210, 156, 0.85)';
            ctx.fillText(truncateLabel(ctx, item.challenge.name, maxWidth), textX, nameSize * 0.62);
          } else {
            const textX = wheelR * 0.91;
            const maxWidth = textX - innerHubR - 10;
            const fontSize = Math.min(10.5, Math.max(7.5, arcPx * 0.5));
            ctx.textAlign = 'right';
            ctx.textBaseline = 'middle';
            ctx.font = `500 ${fontSize}px "Noto Sans JP", sans-serif`;
            ctx.fillStyle = 'rgba(239, 230, 211, 0.9)';
            ctx.fillText(truncateLabel(ctx, `${item.nameJa}｜${item.challenge.name}`, maxWidth), textX, 0);
          }
        }

        ctx.restore();
      }

      if (isGroupedDense && groups.length > 0) {
        for (const g of groups) {
          const gSpan = g.endA - g.startA;
          const gMid = g.startA + gSpan / 2;
          const gArcPx = gSpan * (wheelR * 0.72);
          if (gArcPx < 16) continue;

          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(gMid);

          const textX = wheelR * 0.84;
          const maxWidth = textX - innerHubR - 14;
          const fontSize = Math.min(14, Math.max(9.5, gArcPx * 0.34));
          ctx.font = `600 ${fontSize}px "Shippori Mincho", "Yu Mincho", Georgia, serif`;
          ctx.textAlign = 'right';
          ctx.textBaseline = 'middle';
          ctx.lineWidth = 3.5;
          ctx.strokeStyle = 'rgba(6, 9, 15, 0.92)';
          ctx.strokeText(g.char.nameJa, textX, 0, maxWidth);
          ctx.fillStyle = '#f3ebd8';
          ctx.fillText(g.char.nameJa, textX, 0, maxWidth);

          if (g.char.weight > 1 && gArcPx >= 28) {
            this.drawWeightBadge(ctx, wheelR * 0.91, g.char.weight);
          }
          ctx.restore();
        }
      }

      // Rim brass pins
      let pinAngles;
      if (isGroupedDense) {
        pinAngles = groups.map(g => g.startA);
      } else if (n > 48) {
        const step = Math.ceil(n / 36);
        pinAngles = [];
        for (let i = 0; i < n; i += step) pinAngles.push(rotationOffset + this.cumulativeAngles[i]);
      } else {
        pinAngles = Array.from({ length: n }, (_, i) => rotationOffset + this.cumulativeAngles[i]);
      }
      const pinR = n > 24 ? 2.1 : 2.7;
      for (const a of pinAngles) {
        const px = cx + Math.cos(a) * (wheelR - 0.5);
        const py = cy + Math.sin(a) * (wheelR - 0.5);
        ctx.beginPath();
        ctx.arc(px, py, pinR, 0, TWO_PI);
        ctx.fillStyle = '#e4c47e';
        ctx.fill();
        ctx.strokeStyle = '#080b11';
        ctx.lineWidth = 0.9;
        ctx.stroke();
      }
    }

    renderSliceHighlight(ctx, size, idx, isWinner) {
      const cx = size / 2;
      const cy = size / 2;
      const wheelR = size * 0.422;
      const innerHubR = size * 0.136;
      const item = this.items[idx];
      const startA = this.rotation + this.cumulativeAngles[idx];
      const endA = this.rotation + this.cumulativeAngles[idx + 1];

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, wheelR, startA, endA);
      ctx.closePath();

      if (isWinner) {
        const winGrad = ctx.createRadialGradient(cx, cy, innerHubR, cx, cy, wheelR);
        winGrad.addColorStop(0, `rgba(234, 210, 156, ${0.28 + this.revealFlash * 0.28})`);
        winGrad.addColorStop(0.76, `rgba(234, 210, 156, ${0.42 + this.revealFlash * 0.32})`);
        winGrad.addColorStop(1, `rgba(255, 245, 214, ${0.32 + this.revealFlash * 0.26})`);
        ctx.fillStyle = winGrad;
        ctx.fill();

        ctx.strokeStyle = 'rgba(255, 240, 196, 0.95)';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(cx, cy, wheelR - 3.5, startA + 0.002, endA - 0.002);
        ctx.strokeStyle = '#fff1c7';
        ctx.lineWidth = 3.6;
        ctx.stroke();
      } else {
        ctx.fillStyle = this.items.length > 24 ? 'rgba(235, 210, 155, 0.22)' : 'rgba(235, 210, 155, 0.12)';
        ctx.fill();
      }
      ctx.restore();
    }

    renderHub(ctx, size) {
      const cx = size / 2;
      const cy = size / 2;
      const wheelR = size * 0.422;
      const innerHubR = size * 0.136;

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, wheelR, 0, TWO_PI);
      ctx.strokeStyle = 'rgba(218, 184, 114, 0.68)';
      ctx.lineWidth = 1.9;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, innerHubR + 7, 0, TWO_PI);
      ctx.fillStyle = 'rgba(3, 5, 9, 0.72)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(cx, cy, innerHubR, 0, TWO_PI);
      const hubGrad = ctx.createRadialGradient(cx - innerHubR * 0.25, cy - innerHubR * 0.32, 2, cx, cy, innerHubR);
      hubGrad.addColorStop(0, '#2a2722');
      hubGrad.addColorStop(0.58, '#111620');
      hubGrad.addColorStop(1, '#070a10');
      ctx.fillStyle = hubGrad;
      ctx.fill();

      ctx.strokeStyle = '#d3af67';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, innerHubR * 0.8, 0, TWO_PI);
      ctx.strokeStyle = 'rgba(218, 184, 114, 0.36)';
      ctx.lineWidth = 0.9;
      ctx.stroke();

      const graceGlow = ctx.createRadialGradient(cx, cy, 1, cx, cy, innerHubR * 0.72);
      graceGlow.addColorStop(0, 'rgba(235, 210, 155, 0.22)');
      graceGlow.addColorStop(0.6, 'rgba(191, 160, 94, 0.05)');
      graceGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = graceGlow;
      ctx.beginPath();
      ctx.arc(cx, cy, innerHubR * 0.72, 0, TWO_PI);
      ctx.fill();

      this.drawGraceSigil(ctx, cx, cy, innerHubR * 0.48);
      ctx.restore();
    }

    drawBlessing(ctx, cx, cy, r) {
      const t = 1 - this.revealFlash;
      ctx.save();
      ctx.globalAlpha = this.revealFlash;
      ctx.strokeStyle = '#ead29c';
      ctx.fillStyle = '#fff3cf';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, r * (1.06 - 0.74 * this.revealFlash ** 2), 0, TWO_PI);
      ctx.stroke();
      for (const p of this.particles) {
        ctx.beginPath();
        ctx.arc(cx + r * (p.x + t * p.drift), cy + r * (p.y - t * p.lift), p.r, 0, TWO_PI);
        ctx.fill();
      }
      ctx.restore();
    }

    drawWeightBadge(ctx, radius, weight) {
      ctx.save();
      ctx.translate(radius, 0);
      ctx.rotate(Math.PI / 2);
      ctx.fillStyle = 'rgba(7, 10, 16, 0.94)';
      ctx.fillRect(-13, -7.5, 26, 15);
      ctx.strokeStyle = 'rgba(206, 170, 102, 0.56)';
      ctx.lineWidth = 0.85;
      ctx.strokeRect(-13, -7.5, 26, 15);
      ctx.font = '600 10.5px "Cinzel", sans-serif';
      ctx.fillStyle = '#ead29c';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('×' + weight, 0, 0.5);
      ctx.restore();
    }

    drawEmptyWheel(ctx, cx, cy, wheelR) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, wheelR, 0, TWO_PI);
      ctx.fillStyle = '#0d121b';
      ctx.fill();

      ctx.font = '500 14px "Shippori Mincho", serif';
      ctx.fillStyle = '#919ba8';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('対象候補を1つ以上選択してください', cx, cy + wheelR * 0.51, wheelR * 1.52);
      ctx.restore();
    }

    drawGraceSigil(ctx, cx, cy, r) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.strokeStyle = 'rgba(235, 210, 155, 0.88)';
      ctx.lineWidth = 1.1;

      ctx.beginPath();
      ctx.moveTo(0, -r * 1.18);
      ctx.quadraticCurveTo(r * 0.16, 0, 0, r * 1.18);
      ctx.quadraticCurveTo(-r * 0.16, 0, 0, -r * 1.18);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-r * 0.88, 0);
      ctx.quadraticCurveTo(0, r * 0.14, r * 0.88, 0);
      ctx.quadraticCurveTo(0, -r * 0.14, -r * 0.88, 0);
      ctx.stroke();

      const d = r * 0.52;
      ctx.strokeStyle = 'rgba(191, 160, 94, 0.42)';
      ctx.beginPath();
      ctx.moveTo(-d, -d); ctx.lineTo(d, d);
      ctx.moveTo(d, -d); ctx.lineTo(-d, d);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, r * 0.46, 0, TWO_PI);
      ctx.strokeStyle = 'rgba(235, 210, 155, 0.52)';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, r * 0.14, 0, TWO_PI);
      ctx.fillStyle = '#fff2cc';
      ctx.fill();
      ctx.restore();
    }

    drawPointer(ctx, pivotX, pivotY, scale) {
      ctx.save();
      ctx.translate(pivotX, pivotY);
      ctx.rotate(this.pointerAngleOffset);

      ctx.beginPath();
      ctx.moveTo(0, scale * 1.32);
      ctx.lineTo(-scale * 0.48, scale * 0.1);
      ctx.lineTo(0, -scale * 0.34);
      ctx.closePath();
      const leftGrad = ctx.createLinearGradient(-scale * 0.48, 0, 0, scale * 1.2);
      leftGrad.addColorStop(0, '#f8e6b4');
      leftGrad.addColorStop(1, '#c8a35a');
      ctx.fillStyle = leftGrad;
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(0, scale * 1.32);
      ctx.lineTo(scale * 0.48, scale * 0.1);
      ctx.lineTo(0, -scale * 0.34);
      ctx.closePath();
      const rightGrad = ctx.createLinearGradient(0, 0, scale * 0.48, scale * 1.2);
      rightGrad.addColorStop(0, '#be974d');
      rightGrad.addColorStop(1, '#6f5324');
      ctx.fillStyle = rightGrad;
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(0, scale * 1.32);
      ctx.lineTo(scale * 0.48, scale * 0.1);
      ctx.lineTo(0, -scale * 0.34);
      ctx.lineTo(-scale * 0.48, scale * 0.1);
      ctx.closePath();
      ctx.strokeStyle = '#20170a';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, -scale * 0.24);
      ctx.lineTo(0, scale * 1.18);
      ctx.strokeStyle = 'rgba(255, 248, 224, 0.78)';
      ctx.lineWidth = 0.95;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, scale * 0.08, scale * 0.15, 0, TWO_PI);
      ctx.fillStyle = '#0d121a';
      ctx.fill();
      ctx.strokeStyle = '#ead29c';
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
