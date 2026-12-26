/* ==========================================================================
   Nightfarer Astrolabe Roulette Wheel (Canvas 2D, High-DPI)
   Supports standard Nightfarer slices, split & shuffled slices (x2 / x4),
   and dense Nightfarer x Challenge Cartesian wheels (N up to 120+).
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

      this.resizeObserver = null;
      this.setupResize();
    }

    setupResize() {
      const handleResize = () => {
        const parent = this.canvas.parentElement;
        if (!parent) return;
        const rect = parent.getBoundingClientRect();
        const size = Math.max(260, Math.min(rect.width, 500));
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

    setItems(items, selectedId = null) {
      if (this.isSpinning) return;
      this.items = items;
      this.cumulativeAngles = cumulativeAngles(items);
      const index = items.findIndex(item => item.id === selectedId);
      this.highlightedId = index < 0 ? null : selectedId;
      this.rotation = items.length ? landingAngle(this.cumulativeAngles, Math.max(index, 0), () => 0.5) : 0;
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

    drawBlessing(ctx, cx, cy, r) {
      const t = 1 - this.revealFlash;
      ctx.save();
      ctx.globalAlpha = this.revealFlash;
      ctx.shadowBlur = 12;
      ctx.shadowColor = ctx.strokeStyle = '#ead29c';
      ctx.fillStyle = '#fff3cf';
      ctx.lineWidth = 1.8;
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

    draw() {
      const ctx = this.ctx;
      const size = this.logicalSize || 480;
      const cx = size / 2;
      const cy = size / 2;
      const outerHaloR = size * 0.486;
      const outerBezelR = size * 0.468;
      const wheelR = size * 0.422;
      const innerHubR = size * 0.136;

      ctx.clearRect(0, 0, size, size);

      // 1. Limveld Moonlight & Subtle Tarnished-Gold Outer Aura
      const halo = ctx.createRadialGradient(cx, cy, wheelR * 0.62, cx, cy, size * 0.5);
      halo.addColorStop(0, 'rgba(34, 62, 92, 0.24)');
      halo.addColorStop(0.68, 'rgba(191, 160, 94, 0.08)');
      halo.addColorStop(1, 'rgba(4, 6, 10, 0)');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, size, size);

      // 2. Forged Bronze & Obsidian Astrolabe Bezel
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

      // 3. Rotating Sectors (Standard, Split & Shuffled, or Cartesian Nightfarer x Challenge)
      const n = this.items.length;
      if (n === 0) {
        this.drawEmptyWheel(ctx, cx, cy, wheelR);
      } else {
        const activeIdx = this.getCurrentIndex();
        const isCartesian = Boolean(this.items[0]?.challenge);
        const isShuffled = Boolean(this.items[0]?.shuffled);
        const isGroupedDense = isCartesian && !isShuffled && n > 36;
        const isFineWedge = n > 50;

        // Track contiguous character groups ONLY for unshuffled grouped Cartesian wheels
        const groups = [];
        for (let i = 0; i < n; i++) {
          const item = this.items[i];
          const startA = this.rotation + this.cumulativeAngles[i];
          const endA = this.rotation + this.cumulativeAngles[i + 1];
          const sliceAngle = endA - startA;
          const midA = startA + sliceAngle / 2;
          const isWinner = !this.isSpinning && this.highlightedId === item.id;
          const isUnderPointer = this.isSpinning && i === activeIdx;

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

          const sliceGrad = ctx.createRadialGradient(cx, cy, innerHubR * 0.85, cx, cy, wheelR);
          sliceGrad.addColorStop(0, '#070a10');
          sliceGrad.addColorStop(0.28, this.darkenHex(baseColor, 0.26));
          sliceGrad.addColorStop(0.72, baseColor);
          sliceGrad.addColorStop(1, this.darkenHex(baseColor, 0.4));
          ctx.fillStyle = sliceGrad;
          ctx.fill();

          if (!isFineWedge) {
            ctx.strokeStyle = 'rgba(235, 210, 155, 0.065)';
            ctx.lineWidth = 0.75;
            ctx.beginPath();
            ctx.arc(cx, cy, wheelR * 0.64, startA + 0.008, endA - 0.008);
            ctx.stroke();
          }

          if (isWinner) {
            const winGrad = ctx.createRadialGradient(cx, cy, innerHubR, cx, cy, wheelR);
            winGrad.addColorStop(0, `rgba(234, 210, 156, ${0.3 + this.revealFlash * 0.3})`);
            winGrad.addColorStop(0.76, `rgba(234, 210, 156, ${0.46 + this.revealFlash * 0.34})`);
            winGrad.addColorStop(1, `rgba(255, 245, 214, ${0.34 + this.revealFlash * 0.28})`);
            ctx.fillStyle = winGrad;
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.arc(cx, cy, wheelR, startA, endA);
            ctx.closePath();
            ctx.fill();
          } else if (isUnderPointer) {
            ctx.fillStyle = n > 24 ? 'rgba(235, 210, 155, 0.24)' : 'rgba(235, 210, 155, 0.12)';
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.arc(cx, cy, wheelR, startA, endA);
            ctx.closePath();
            ctx.fill();
          }

          // Sector divider lines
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
          ctx.strokeStyle = isWinner
            ? 'rgba(255, 240, 196, 0.96)'
            : isStrongDivider
              ? (isFineWedge ? 'rgba(206, 170, 102, 0.22)' : 'rgba(206, 170, 102, 0.42)')
              : 'rgba(206, 170, 102, 0.16)';
          ctx.lineWidth = isWinner ? 1.6 : isFineWedge ? 0.65 : (n > 24 ? 0.85 : 1.1);
          ctx.stroke();

          // Outer enamel accent arc
          const arcPad = isFineWedge ? 0.002 : (n > 24 ? 0.006 : 0.015);
          ctx.beginPath();
          ctx.arc(cx, cy, wheelR - 3.5, startA + arcPad, endA - arcPad);
          if (isWinner) {
            ctx.shadowColor = item.sliceAccent;
            ctx.shadowBlur = 14;
            ctx.lineWidth = 6.5;
            ctx.strokeStyle = item.sliceAccent;
            ctx.stroke();
            ctx.shadowColor = '#ead29c';
          }
          ctx.strokeStyle = isWinner ? '#fff1c7' : item.sliceAccent;
          ctx.globalAlpha = isWinner ? 0.98 : (isCartesian && !isShuffled && item.challengeIndex % 2 === 1 ? 0.38 : 0.68);
          ctx.lineWidth = isWinner ? 3.4 : (n > 24 ? 2.6 : 2.2);
          ctx.stroke();
          ctx.globalAlpha = 1;
          ctx.shadowBlur = 0;

          // Adaptive per-sector typography & emblems
          const arcPx = sliceAngle * (wheelR * 0.78);
          if (!isGroupedDense && arcPx >= 10) {
            ctx.translate(cx, cy);
            ctx.rotate(midA);

            if (!isCartesian && arcPx >= 36) {
              // Wide Nightfarer slice (e.g. N <= 14): full emblem + Ja + En + weight badge
              const emblemRadius = wheelR * (item.weight > 1 ? 0.74 : 0.815);
              const emblemSize = Math.min(14.5, wheelR * 0.072, sliceAngle * emblemRadius * 0.36);
              ctx.save();
              ctx.translate(emblemRadius, 0);
              ctx.rotate(Math.PI / 2);
              if (window.drawNightfarerEmblem) {
                window.drawNightfarerEmblem(
                  ctx,
                  item.emblem,
                  emblemSize,
                  isWinner ? '#fff3d1' : 'rgba(239, 230, 211, 0.84)'
                );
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
              ctx.fillStyle = isWinner ? '#fff8e6' : '#f1e8d6';
              ctx.shadowColor = 'rgba(0, 0, 0, 0.88)';
              ctx.shadowBlur = 5;
              ctx.fillText(item.nameJa, textX, subtitle ? -5.5 : 0, maxWidth);
              if (subtitle) {
                ctx.font = `500 ${Math.min(10, Math.max(8, fontSize * 0.62))}px "Cinzel", Georgia, serif`;
                ctx.fillStyle = isWinner ? '#f3d99d' : 'rgba(218, 184, 114, 0.82)';
                ctx.fillText(item.nameEn, textX, 9.5, maxWidth);
              }
              ctx.shadowBlur = 0;
            } else if (!isCartesian) {
              // Compact split & shuffled Nightfarer slice (e.g. 20 or 40 slices): crisp single-line Name (+ subtle xN)
              const hasWeight = item.weight > 1 && arcPx >= 17;
              const textX = wheelR * (hasWeight ? 0.83 : 0.90);
              const maxWidth = textX - innerHubR - 10;
              const fontSize = Math.min(13, Math.max(8.5, arcPx * 0.48));
              ctx.textAlign = 'right';
              ctx.textBaseline = 'middle';
              ctx.font = `600 ${fontSize}px "Shippori Mincho", "Yu Mincho", Georgia, serif`;
              ctx.fillStyle = isWinner ? '#fff8e6' : '#f1e8d6';
              ctx.shadowColor = 'rgba(0, 0, 0, 0.92)';
              ctx.shadowBlur = 3;
              ctx.fillText(item.nameJa, textX, 0, maxWidth);
              if (hasWeight) {
                ctx.font = '600 9px "Cinzel", sans-serif';
                ctx.fillStyle = '#ead29c';
                ctx.fillText('×' + item.weight, wheelR * 0.925, 0);
              }
              ctx.shadowBlur = 0;
            } else if (arcPx >= 32) {
              // Wide Cartesian slice: 2-line Character + Challenge
              const textX = wheelR * 0.88;
              const maxWidth = textX - innerHubR - 12;
              const nameSize = Math.min(13.5, Math.max(10, arcPx * 0.27));
              const vowSize = Math.min(10.5, Math.max(8.5, arcPx * 0.2));
              ctx.textAlign = 'right';
              ctx.textBaseline = 'middle';
              ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
              ctx.shadowBlur = 4;

              ctx.font = `600 ${nameSize}px "Shippori Mincho", Georgia, serif`;
              ctx.fillStyle = isWinner ? '#fff8e6' : '#f1e8d6';
              ctx.fillText(item.nameJa, textX, -vowSize * 0.62, maxWidth);

              ctx.font = `500 ${vowSize}px "Noto Sans JP", sans-serif`;
              ctx.fillStyle = isWinner ? '#fff0c4' : 'rgba(234, 210, 156, 0.85)';
              ctx.fillText(truncateLabel(ctx, item.challenge.name, maxWidth), textX, nameSize * 0.62);
              ctx.shadowBlur = 0;
            } else {
              // Medium Cartesian slice (e.g. 16..50 slices): single compact line "追跡者｜初期武器…"
              const textX = wheelR * 0.91;
              const maxWidth = textX - innerHubR - 10;
              const fontSize = Math.min(10.5, Math.max(7.5, arcPx * 0.5));
              ctx.textAlign = 'right';
              ctx.textBaseline = 'middle';
              ctx.font = `500 ${fontSize}px "Noto Sans JP", sans-serif`;
              ctx.fillStyle = isWinner ? '#fff8e6' : 'rgba(239, 230, 211, 0.9)';
              ctx.shadowColor = 'rgba(0, 0, 0, 0.92)';
              ctx.shadowBlur = 3;
              const combined = `${item.nameJa}｜${item.challenge.name}`;
              ctx.fillText(truncateLabel(ctx, combined, maxWidth), textX, 0);
              ctx.shadowBlur = 0;
            }
          }

          ctx.restore();
        }

        // Dense unshuffled Cartesian wheel (N > 36, e.g. 10x10 = 100): draw Character group titles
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

        // Rim brass pins (skip overcrowding when > 48 wedges)
        let pinAngles;
        if (isGroupedDense) {
          pinAngles = groups.map(g => g.startA);
        } else if (n > 48) {
          const step = Math.ceil(n / 36);
          pinAngles = [];
          for (let i = 0; i < n; i += step) pinAngles.push(this.rotation + this.cumulativeAngles[i]);
        } else {
          pinAngles = Array.from({ length: n }, (_, i) => this.rotation + this.cumulativeAngles[i]);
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

      // 4. Sculpted Inner Rim & Roundtable Grace Hub Medallion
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

      if (this.revealFlash) this.drawBlessing(ctx, cx, cy, wheelR);

      // 5. Sculpted 2-Facet Metallic Gothic Finial Pointer
      this.drawPointer(ctx, cx, cy - wheelR - size * 0.036, size * 0.054);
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

      ctx.shadowColor = 'rgba(0, 0, 0, 0.82)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 4;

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

      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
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
