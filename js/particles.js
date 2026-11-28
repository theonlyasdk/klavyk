'use strict';

// === PARTICLE SYSTEM ===
class ParticleSystem {
  constructor() {
    this.particles = [];
    this.flashes = [];
    this.bolts = [];
    this.ribbons = [];
    this.maxParticles = 2400;
    this.simTime = 0;
  }

  clear() {
    this.particles.length = 0;
    this.flashes.length = 0;
    this.bolts.length = 0;
    this.ribbons.length = 0;
  }

  _curl(x, y, t) {
    // Smooth multi-octave curl field for parallel-grained silky dust sheets & tendrils
    const s1 = 0.0085;
    const s2 = 0.021;
    const vx = Math.sin(y * s1 + x * 0.0035 + t * 0.7) * 115
             + Math.cos(y * s2 - x * s1 + t * 1.25) * 55;
    const vy = Math.cos(x * s1 - y * 0.0035 + t * 0.6) * 45
             + Math.sin(x * s2 + y * 0.01 - t * 1.05) * 32;
    return [vx, vy];
  }

  _spawnParticle(p) {
    if (this.particles.length >= this.maxParticles) return;
    p.prevX = p.x;
    p.prevY = p.y;
    p.life = 0;
    this.particles.push(p);
  }

  _subdivideBolt(x1, y1, x2, y2, disp, depth) {
    let pts = [{ x: x1, y: y1 }, { x: x2, y: y2 }];
    let d = disp;
    for (let lvl = 0; lvl < depth; lvl++) {
      const next = [pts[0]];
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const mx = (a.x + b.x) * 0.5;
        const my = (a.y + b.y) * 0.5;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        const off = (Math.random() - 0.5) * 2 * d;
        next.push({ x: mx + nx * off, y: my + ny * off });
        next.push(b);
      }
      pts = next;
      d *= 0.52;
    }
    return pts;
  }

  _makeBolt(x, y, w, height, color) {
    const sx = x + (Math.random() - 0.5) * w * 0.55;
    const tx = sx + (Math.random() - 0.5) * Math.max(40, w * 3.2);
    const ty = y - height;
    const pts = this._subdivideBolt(sx, y, tx, ty, height * 0.24, 4);

    const branches = [];
    const branchCount = 3 + Math.floor(Math.random() * 3);
    for (let b = 0; b < branchCount; b++) {
      const idx = 2 + Math.floor(Math.random() * (pts.length - 5));
      const orig = pts[idx];
      const bLen = height * (0.22 + Math.random() * 0.28);
      const dir = (Math.random() < 0.5 ? -1 : 1) * (0.45 + Math.random() * 0.65);
      const bx2 = orig.x + Math.sin(dir) * bLen;
      const by2 = orig.y - Math.cos(dir) * bLen * 0.85;
      branches.push(this._subdivideBolt(orig.x, orig.y, bx2, by2, bLen * 0.22, 3));
    }

    if (this.bolts.length > 28) this.bolts.shift();
    this.bolts.push({
      pts,
      branches,
      color,
      restrike: Math.random() < 0.75,
      life: 0,
      maxLife: 0.24 + Math.random() * 0.12
    });
  }

  emitBurst(effect, x, w, y, color) {
    if (effect === 'none') return;

    if (effect === 'spark') {
      this.flashes.push({ kind: 'glow', x, y, r: w * 1.35, color, life: 0, maxLife: 0.28 });
      for (let i = 0; i < 22; i++) {
        const ang = -Math.PI * (0.06 + Math.random() * 0.88);
        const spd = 90 + Math.random() * 240;
        this._spawnParticle({
          kind: 'spark',
          x: x + (Math.random() - 0.5) * w * 0.6,
          y: y - 1,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          grav: 420,
          drag: 0.96,
          bounce: 0.25,
          size: 1.6 + Math.random() * 2.0,
          maxLife: 0.26 + Math.random() * 0.22,
          color
        });
      }
    } else if (effect === 'welding') {
      this.flashes.push({ kind: 'glow', x, y, r: w * 1.25, color: '#FFB84D', life: 0, maxLife: 0.24 });
      for (let i = 0; i < 28; i++) {
        const ang = -Math.PI * (0.04 + Math.random() * 0.92);
        const spd = 160 + Math.random() * 340;
        this._spawnParticle({
          kind: 'welding',
          x: x + (Math.random() - 0.5) * w * 0.5,
          y: y - 1,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          grav: 680,
          drag: 0.985,
          bounce: 0.48,
          size: 1.5 + Math.random() * 2.2,
          maxLife: 0.38 + Math.random() * 0.35,
          color
        });
      }
    } else if (effect === 'electric') {
      this.flashes.push({ kind: 'glow', x, y, r: w * 1.65, color, life: 0, maxLife: 0.14 });
      const bolts = 1 + (Math.random() < 0.55 ? 1 : 0);
      for (let b = 0; b < bolts; b++) {
        this._makeBolt(x, y, w, 75 + Math.random() * 85, color);
      }
      for (let i = 0; i < 12; i++) {
        const ang = -Math.PI * (0.05 + Math.random() * 0.9);
        const spd = 160 + Math.random() * 280;
        this._spawnParticle({
          kind: 'electric',
          x: x + (Math.random() - 0.5) * w * 0.5,
          y: y - 2,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          grav: 260,
          drag: 0.92,
          bounce: 0,
          size: 1.1 + Math.random() * 1.2,
          maxLife: 0.12 + Math.random() * 0.12,
          color
        });
      }
    } else if (effect === 'droplets') {
      this.flashes.push({ kind: 'splash', x, y, r: w * 1.3, color, life: 0, maxLife: 0.34 });
      for (let i = 0; i < 22; i++) {
        const ang = -Math.PI * (0.08 + Math.random() * 0.84);
        const spd = 120 + Math.random() * 260;
        this._spawnParticle({
          kind: 'droplet',
          x: x + (Math.random() - 0.5) * w * 0.7,
          y: y - 1,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          grav: 620,
          drag: 0.985,
          bounce: 0.18,
          size: 2.0 + Math.random() * 2.6,
          maxLife: 0.36 + Math.random() * 0.28,
          color
        });
      }
    } else if (effect === 'ripple') {
      this.flashes.push({ kind: 'ripple', x, y, r: w * 2.1, color, life: 0, maxLife: 0.36 });
      for (let i = 0; i < 12; i++) {
        const ang = -Math.PI * (0.05 + Math.random() * 0.9);
        const spd = 80 + Math.random() * 130;
        this._spawnParticle({
          kind: 'spark',
          x,
          y: y - 1,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          grav: 120,
          drag: 0.95,
          bounce: 0,
          size: 1.5 + Math.random() * 1.5,
          maxLife: 0.28 + Math.random() * 0.12,
          color
        });
      }
    } else if (effect === 'beam') {
      this.flashes.push({ kind: 'beam', x, y, w, h: 110, color, life: 0, maxLife: 0.32 });
      for (let i = 0; i < 16; i++) {
        this._spawnParticle({
          kind: 'beam',
          x: x + (Math.random() - 0.5) * (w - 4),
          y: y - Math.random() * 12,
          vx: (Math.random() - 0.5) * 18,
          vy: -(130 + Math.random() * 190),
          grav: -40,
          drag: 0.99,
          bounce: 0,
          size: 1.5 + Math.random() * 2.0,
          maxLife: 0.30 + Math.random() * 0.22,
          color
        });
      }
    } else if (effect === 'flame') {
      this.flashes.push({ kind: 'glow', x, y, r: w * 1.4, color: '#FF7B24', life: 0, maxLife: 0.28 });
      for (let i = 0; i < 22; i++) {
        this._spawnParticle({
          kind: 'flame',
          x: x + (Math.random() - 0.5) * w * 0.7,
          y: y - 1,
          vx: (Math.random() - 0.5) * 65,
          vy: -(90 + Math.random() * 170),
          grav: -160,
          drag: 0.95,
          bounce: 0,
          size: 3.5 + Math.random() * 5.0,
          maxLife: 0.30 + Math.random() * 0.26,
          color
        });
      }
    } else if (effect === 'stars') {
      this.flashes.push({ kind: 'glow', x, y, r: w * 1.25, color, life: 0, maxLife: 0.25 });
      for (let i = 0; i < 16; i++) {
        const ang = -Math.PI * (0.08 + Math.random() * 0.84);
        const spd = 110 + Math.random() * 210;
        this._spawnParticle({
          kind: 'star',
          x: x + (Math.random() - 0.5) * w * 0.6,
          y: y - 2,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          grav: 240,
          drag: 0.96,
          bounce: 0,
          size: 3.5 + Math.random() * 4.5,
          rot: Math.random() * Math.PI,
          vrot: (Math.random() - 0.5) * 12,
          maxLife: 0.38 + Math.random() * 0.25,
          color
        });
      }
    } else if (effect === 'confetti') {
      for (let i = 0; i < 24; i++) {
        const ang = -Math.PI * (0.06 + Math.random() * 0.88);
        const spd = 130 + Math.random() * 250;
        this._spawnParticle({
          kind: 'confetti',
          x: x + (Math.random() - 0.5) * w * 0.6,
          y: y - 2,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          grav: 320,
          drag: 0.94,
          bounce: 0.1,
          size: 3.0 + Math.random() * 3.0,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 18,
          maxLife: 0.55 + Math.random() * 0.35,
          color: TRACK_PALETTE[Math.floor(Math.random() * TRACK_PALETTE.length)]
        });
      }
    } else if (effect === 'smoke') {
      for (let i = 0; i < 18; i++) {
        this._spawnParticle({
          kind: 'smoke',
          x: x + (Math.random() - 0.5) * w * 0.65,
          y: y - 2,
          vx: (Math.random() - 0.5) * 42,
          vy: -(55 + Math.random() * 85),
          grav: -22,
          drag: 0.975,
          bounce: 0,
          size: 6 + Math.random() * 7,
          alphaMul: 0.14 + Math.random() * 0.12,
          maxLife: 0.85 + Math.random() * 0.75,
          color
        });
      }
    } else if (effect === 'wisps') {
      this.flashes.push({ kind: 'glow', x, y, r: w * 1.5, color, life: 0, maxLife: 0.36 });
      const [cr, cg, cb] = hexToRgb(color);
      const rCol = Math.round(cr * 0.45 + 140);
      const gCol = Math.round(cg * 0.45 + 140);
      const bCol = Math.round(cb * 0.45 + 140);
      // Spawn smooth curl-advected wisp strands (no 1px blinking dots, no smoke, never evict active ones)
      for (let rb = 0; rb < 28; rb++) {
        if (this.ribbons.length >= 1600) break;
        const isLong = rb < 10;
        const sx = x + (Math.random() - 0.5) * w * 0.95;
        this.ribbons.push({
          pts: [{ x: sx, y: y - 1 }],
          vx: (Math.random() - 0.5) * 36,
          vy: -(isLong ? (110 + Math.random() * 90) : (75 + Math.random() * 100)),
          life: 0,
          maxLife: isLong ? (9.0 + Math.random() * 4.0) : (7.5 + Math.random() * 3.0),
          maxPts: isLong ? 46 : 30,
          width: isLong ? 1.55 : 1.3,
          alphaMul: isLong ? 0.22 : 0.16,
          rCol, gCol, bCol
        });
      }
    }
  }

  emitSustain(effect, x, w, y, color, dt) {
    if (effect === 'none') return;
    const prob = dt * 60;
    if (effect === 'welding' && Math.random() < prob * 0.65) {
      const ang = -Math.PI * (0.12 + Math.random() * 0.76);
      const spd = 120 + Math.random() * 220;
      this._spawnParticle({
        kind: 'welding',
        x: x + (Math.random() - 0.5) * w * 0.5,
        y: y - 1,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        grav: 650,
        drag: 0.985,
        bounce: 0.42,
        size: 1.3 + Math.random() * 1.6,
        maxLife: 0.28 + Math.random() * 0.24,
        color
      });
    } else if (effect === 'electric' && Math.random() < prob * 0.085) {
      this.flashes.push({ kind: 'glow', x, y, r: w * 1.4, color, life: 0, maxLife: 0.11 });
      this._makeBolt(x, y, w, 60 + Math.random() * 75, color);
    } else if (effect === 'spark' && Math.random() < prob * 0.45) {
      const ang = -Math.PI * (0.15 + Math.random() * 0.7);
      const spd = 70 + Math.random() * 140;
      this._spawnParticle({
        kind: 'spark',
        x: x + (Math.random() - 0.5) * w * 0.6,
        y: y - 1,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        grav: 360,
        drag: 0.96,
        bounce: 0,
        size: 1.4 + Math.random() * 1.5,
        maxLife: 0.22 + Math.random() * 0.16,
        color
      });
    } else if (effect === 'droplets' && Math.random() < prob * 0.35) {
      const ang = -Math.PI * (0.15 + Math.random() * 0.7);
      const spd = 80 + Math.random() * 140;
      this._spawnParticle({
        kind: 'droplet',
        x: x + (Math.random() - 0.5) * w * 0.6,
        y: y - 1,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        grav: 580,
        drag: 0.985,
        bounce: 0.15,
        size: 1.8 + Math.random() * 1.8,
        maxLife: 0.26 + Math.random() * 0.18,
        color
      });
    } else if (effect === 'beam' && Math.random() < prob * 0.55) {
      this._spawnParticle({
        kind: 'beam',
        x: x + (Math.random() - 0.5) * (w - 4),
        y: y - 2,
        vx: (Math.random() - 0.5) * 14,
        vy: -(120 + Math.random() * 160),
        grav: -30,
        drag: 0.99,
        bounce: 0,
        size: 1.4 + Math.random() * 1.8,
        maxLife: 0.25 + Math.random() * 0.18,
        color
      });
    } else if (effect === 'flame' && Math.random() < prob * 0.6) {
      this._spawnParticle({
        kind: 'flame',
        x: x + (Math.random() - 0.5) * w * 0.65,
        y: y - 1,
        vx: (Math.random() - 0.5) * 45,
        vy: -(80 + Math.random() * 120),
        grav: -140,
        drag: 0.95,
        bounce: 0,
        size: 3.0 + Math.random() * 4.0,
        maxLife: 0.24 + Math.random() * 0.20,
        color
      });
    } else if (effect === 'stars' && Math.random() < prob * 0.3) {
      const ang = -Math.PI * (0.15 + Math.random() * 0.7);
      const spd = 80 + Math.random() * 140;
      this._spawnParticle({
        kind: 'star',
        x: x + (Math.random() - 0.5) * w * 0.6,
        y: y - 2,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        grav: 200,
        drag: 0.96,
        bounce: 0,
        size: 3.0 + Math.random() * 3.5,
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 10,
        maxLife: 0.28 + Math.random() * 0.20,
        color
      });
    } else if (effect === 'smoke') {
      const count = Math.random() < prob * 0.85 ? 2 : 1;
      for (let c = 0; c < count; c++) {
        this._spawnParticle({
          kind: 'smoke',
          x: x + (Math.random() - 0.5) * w * 0.6,
          y: y - 2,
          vx: (Math.random() - 0.5) * 28,
          vy: -(50 + Math.random() * 70),
          grav: -18,
          drag: 0.978,
          bounce: 0,
          size: 6 + Math.random() * 6,
          alphaMul: 0.11 + Math.random() * 0.11,
          maxLife: 0.90 + Math.random() * 0.85,
          color
        });
      }
    } else if (effect === 'wisps') {
      if (Math.random() < prob * 0.20) {
        this.flashes.push({ kind: 'glow', x, y, r: w * 1.35, color, life: 0, maxLife: 0.26 });
      }
      if (this.ribbons.length < 1600) {
        const [cr, cg, cb] = hexToRgb(color);
        const rCol = Math.round(cr * 0.45 + 140);
        const gCol = Math.round(cg * 0.45 + 140);
        const bCol = Math.round(cb * 0.45 + 140);
        const nSpawn = Math.max(2, Math.round(prob * 5));
        for (let s = 0; s < nSpawn && this.ribbons.length < 1600; s++) {
          this.ribbons.push({
            pts: [{ x: x + (Math.random() - 0.5) * w * 0.85, y: y - 1 }],
            vx: (Math.random() - 0.5) * 30,
            vy: -(85 + Math.random() * 95),
            life: 0,
            maxLife: 8.0 + Math.random() * 3.5,
            maxPts: 32,
            width: 1.35,
            alphaMul: 0.17,
            rCol, gCol, bCol
          });
        }
      }
    }
  }

  update(dt, floorY) {
    this.simTime += dt;
    const dragPow = dt * 60;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles[i] = this.particles[this.particles.length - 1];
        this.particles.pop();
        continue;
      }
      p.prevX = p.x;
      p.prevY = p.y;
      const d = Math.pow(p.drag, dragPow);
      if (p.kind === 'wisp') {
        const [cx, cy] = this._curl(p.x, p.y, this.simTime);
        p.vx = p.vx * d + cx * dt;
        p.vy = p.vy * d + (p.grav + cy) * dt;
      } else if (p.kind === 'smoke') {
        const [cx, cy] = this._curl(p.x, p.y, this.simTime * 0.65);
        p.vx = p.vx * d + cx * 0.35 * dt;
        p.vy = p.vy * d + (p.grav + cy * 0.25) * dt;
      } else {
        p.vx *= d;
        p.vy = p.vy * d + p.grav * dt;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.vrot) p.rot = (p.rot || 0) + p.vrot * dt;
      if (p.y > floorY) {
        if (p.bounce > 0 && Math.abs(p.vy) > 25) {
          p.y = floorY - (p.y - floorY) * p.bounce;
          p.vy = -Math.abs(p.vy) * p.bounce;
          p.vx *= 0.8;
        } else {
          p.y = floorY;
        }
      }
    }
    for (let i = this.ribbons.length - 1; i >= 0; i--) {
      const rb = this.ribbons[i];
      rb.life += dt;
      if (rb.life >= rb.maxLife) {
        this.ribbons[i] = this.ribbons[this.ribbons.length - 1];
        this.ribbons.pop();
        continue;
      }
      const head = rb.pts[rb.pts.length - 1];
      const [cx, cy] = this._curl(head.x, head.y, this.simTime);
      rb.vx = rb.vx * 0.96 + cx * dt;
      rb.vy = rb.vy * 0.98 + (cy - 18) * dt;
      rb.pts.push({ x: head.x + rb.vx * dt, y: head.y + rb.vy * dt });
      if (rb.pts.length > (rb.maxPts || 22)) rb.pts.shift();
    }
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      this.flashes[i].life += dt;
      if (this.flashes[i].life >= this.flashes[i].maxLife) {
        this.flashes.splice(i, 1);
      }
    }
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      this.bolts[i].life += dt;
      if (this.bolts[i].life >= this.bolts[i].maxLife) {
        this.bolts.splice(i, 1);
      }
    }
  }

  draw(ctx, floorY) {
    if (this.flashes.length === 0 && this.particles.length === 0 && this.bolts.length === 0 && this.ribbons.length === 0) return;

    // 1. Additive glows, beams, ripples, sparks, welding, electric, wispy ribbons
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (const f of this.flashes) {
      const p = f.life / f.maxLife;
      const alpha = 1 - p;
      const [r, g, b] = hexToRgb(f.color);
      if (f.kind === 'glow') {
        // Soft circular orb-like halo
        const rad = f.r * (0.75 + p * 0.55);
        const grad = ctx.createRadialGradient(f.x, floorY, 0, f.x, floorY, rad);
        grad.addColorStop(0, `rgba(255,255,255,${alpha * 0.78})`);
        grad.addColorStop(0.28, `rgba(${Math.round(r * 0.4 + 150)},${Math.round(g * 0.4 + 150)},${Math.round(b * 0.4 + 150)},${alpha * 0.48})`);
        grad.addColorStop(0.65, `rgba(${r},${g},${b},${alpha * 0.18})`);
        grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
        ctx.fillStyle = grad;
        ctx.fillRect(f.x - rad, floorY - rad, rad * 2, rad);
      } else if (f.kind === 'ripple') {
        const rad1 = f.r * (0.2 + p * 0.95);
        const rad2 = f.r * (0.1 + p * 0.6);
        ctx.strokeStyle = `rgba(${r},${g},${b},${alpha * 0.95})`;
        ctx.lineWidth = 3 * (1 - p * 0.5);
        ctx.beginPath();
        ctx.arc(f.x, floorY, rad1, Math.PI, 0);
        ctx.stroke();

        ctx.strokeStyle = `rgba(255,255,255,${alpha * 0.7})`;
        ctx.lineWidth = 1.8 * (1 - p * 0.5);
        ctx.beginPath();
        ctx.arc(f.x, floorY, rad2, Math.PI, 0);
        ctx.stroke();
      } else if (f.kind === 'beam') {
        const bh = f.h * (1 - p * 0.25);
        const bw = Math.max(6, f.w);
        const bx = f.x - bw / 2;
        const grad = ctx.createLinearGradient(0, floorY, 0, floorY - bh);
        grad.addColorStop(0, `rgba(255,255,255,${alpha})`);
        grad.addColorStop(0.25, `rgba(${r},${g},${b},${alpha * 0.85})`);
        grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
        ctx.fillStyle = grad;
        ctx.fillRect(bx, floorY - bh, bw, bh);
      }
    }

    ctx.lineCap = 'round';
    ctx.lineJoin = 'miter';
    for (const b of this.bolts) {
      const p = b.life / b.maxLife;
      // Sudden initial flash -> sharp dip -> return-stroke restrike -> smooth ionized decay
      let env;
      if (p < 0.10) {
        env = 1.0;
      } else if (p < 0.20) {
        env = b.restrike ? 0.18 : 0.72;
      } else if (p < 0.32 && b.restrike) {
        env = 0.88;
      } else {
        const tail = Math.max(0, 1 - (p - (b.restrike ? 0.32 : 0.10)) / (b.restrike ? 0.68 : 0.90));
        env = tail * tail;
      }
      if (env <= 0.01) continue;

      const [cr, cg, cb] = hexToRgb(b.color);
      const branchAlpha = env * Math.max(0, 1 - p * 1.35);

      const drawChain = (pts, a, lwGlow, lwMid, lwCore) => {
        if (a <= 0.01) return;
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let s = 1; s < pts.length; s++) {
          ctx.lineTo(pts[s].x, pts[s].y);
        }
        ctx.strokeStyle = `rgba(${cr},${cg},${cb},${a * 0.22})`;
        ctx.lineWidth = lwGlow;
        ctx.stroke();

        ctx.strokeStyle = `rgba(${Math.round(cr * 0.5 + 127)},${Math.round(cg * 0.5 + 127)},${Math.round(cb * 0.5 + 127)},${a * 0.72})`;
        ctx.lineWidth = lwMid;
        ctx.stroke();

        ctx.strokeStyle = `rgba(255,255,255,${a})`;
        ctx.lineWidth = lwCore;
        ctx.stroke();
      };

      for (const br of b.branches) drawChain(br, branchAlpha * 0.8, 5.0, 1.8, 0.65);
      drawChain(b.pts, env, 9.5, 3.2, 1.25);
    }

    // Silky fluid filament ribbons batched into 3 alpha bands with simple smooth alpha fade
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const BANDS = 2;
    for (const rb of this.ribbons) {
      const n = rb.pts.length;
      if (n < 2) continue;
      const p = rb.life / rb.maxLife;
      const fadeIn = Math.min(1, p / 0.06);
      const fadeOut = p < 0.6 ? 1 : Math.pow(Math.max(0, 1 - (p - 0.6) / 0.4), 1.5);
      const baseAlpha = fadeIn * fadeOut * (rb.alphaMul || 0.32);
      if (baseAlpha <= 0.004) continue;
      ctx.lineWidth = rb.width || 1.5;
      for (let b = 0; b < BANDS; b++) {
        const i0 = Math.floor((b * (n - 1)) / BANDS);
        const i1 = Math.floor(((b + 1) * (n - 1)) / BANDS);
        if (i1 <= i0) continue;
        const frac = (b + 0.75) / BANDS;
        const bandAlpha = baseAlpha * frac * frac;
        if (bandAlpha <= 0.003) continue;
        ctx.strokeStyle = `rgba(${rb.rCol},${rb.gCol},${rb.bCol},${bandAlpha})`;
        ctx.beginPath();
        ctx.moveTo(rb.pts[i0].x, rb.pts[i0].y);
        for (let k = i0 + 1; k <= i1; k++) {
          ctx.lineTo(rb.pts[k].x, rb.pts[k].y);
        }
        ctx.stroke();
      }
    }

    for (const pt of this.particles) {
      if (pt.kind === 'droplet' || pt.kind === 'confetti' || pt.kind === 'smoke') continue;
      const p = pt.life / pt.maxLife;
      const alpha = 1 - p;
      const [r, g, b] = hexToRgb(pt.color);

      if (pt.kind === 'welding') {
        ctx.strokeStyle = p < 0.35
          ? `rgba(255,250,220,${alpha})`
          : (p < 0.7 ? `rgba(255,175,50,${alpha})` : `rgba(${r},${g},${b},${alpha})`);
        ctx.lineWidth = pt.size * (1 - p * 0.3);
        ctx.beginPath();
        ctx.moveTo(pt.prevX, pt.prevY);
        ctx.lineTo(pt.x, pt.y);
        ctx.stroke();
      } else if (pt.kind === 'electric') {
        ctx.strokeStyle = `rgba(220,245,255,${alpha})`;
        ctx.lineWidth = pt.size;
        ctx.beginPath();
        ctx.moveTo(pt.prevX, pt.prevY);
        ctx.lineTo(pt.x, pt.y);
        ctx.stroke();
      } else if (pt.kind === 'flame') {
        const rad = pt.size * (1 - p * 0.75);
        ctx.fillStyle = p < 0.25
          ? `rgba(255,248,200,${alpha * 0.9})`
          : (p < 0.6 ? `rgba(255,140,30,${alpha * 0.85})` : `rgba(${r},${g},${b},${alpha * 0.7})`);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, Math.max(0.8, rad), 0, Math.PI * 2);
        ctx.fill();
      } else if (pt.kind === 'star') {
        const sz = pt.size * (1 - p * 0.5);
        const rot = pt.rot || 0;
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(rot);
        ctx.strokeStyle = p < 0.35 ? `rgba(255,255,255,${alpha})` : `rgba(${r},${g},${b},${alpha})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-sz, 0); ctx.lineTo(sz, 0);
        ctx.moveTo(0, -sz); ctx.lineTo(0, sz);
        ctx.stroke();
        ctx.restore();
      } else if (pt.kind === 'wisp') {
        const a = Math.sin(Math.min(1, p) * Math.PI) * (pt.alphaMul || 0.25);
        const mr = Math.round(r * 0.35 + 165);
        const mg = Math.round(g * 0.35 + 165);
        const mb = Math.round(b * 0.35 + 165);
        ctx.strokeStyle = `rgba(${mr},${mg},${mb},${a})`;
        ctx.lineWidth = pt.size;
        ctx.beginPath();
        ctx.moveTo(pt.prevX, pt.prevY);
        ctx.lineTo(pt.x, pt.y);
        ctx.stroke();
      } else {
        // spark & beam motes
        ctx.strokeStyle = p < 0.3 ? `rgba(255,255,255,${alpha})` : `rgba(${r},${g},${b},${alpha})`;
        ctx.lineWidth = pt.size * (1 - p * 0.4);
        ctx.beginPath();
        ctx.moveTo(pt.prevX, pt.prevY);
        ctx.lineTo(pt.x, pt.y);
        ctx.stroke();
      }
    }

    ctx.restore();

    // 2. Non-additive smoke, confetti, glossy water droplets & splash rings
    for (const pt of this.particles) {
      if (pt.kind === 'smoke') {
        const p = pt.life / pt.maxLife;
        const alpha = Math.sin(Math.min(1, p) * Math.PI) * (pt.alphaMul || 0.16);
        if (alpha <= 0.005) continue;
        const [r, g, b] = hexToRgb(pt.color);
        const rad = pt.size * (0.7 + p * 2.5);
        const sr = Math.round(r * 0.22 + 165);
        const sg = Math.round(g * 0.22 + 168);
        const sb = Math.round(b * 0.22 + 174);
        const grad = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, rad);
        grad.addColorStop(0, `rgba(${sr},${sg},${sb},${alpha})`);
        grad.addColorStop(0.5, `rgba(${sr},${sg},${sb},${alpha * 0.45})`);
        grad.addColorStop(1, `rgba(${sr},${sg},${sb},0)`);
        ctx.fillStyle = grad;
        ctx.fillRect(pt.x - rad, pt.y - rad, rad * 2, rad * 2);
      } else if (pt.kind === 'confetti') {
        const p = pt.life / pt.maxLife;
        const alpha = 1 - p * 0.75;
        const [r, g, b] = hexToRgb(pt.color);
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.rot || 0);
        ctx.scale(1, Math.cos((pt.rot || 0) * 1.7));
        ctx.fillStyle = `rgba(${r},${g},${b},${alpha})`;
        ctx.fillRect(-pt.size, -pt.size * 0.55, pt.size * 2, pt.size * 1.1);
        ctx.restore();
      }
    }
    for (const f of this.flashes) {
      if (f.kind !== 'splash') continue;
      const p = f.life / f.maxLife;
      const alpha = 1 - p;
      const [r, g, b] = hexToRgb(f.color);
      const rad = f.r * (0.25 + p * 0.95);
      ctx.strokeStyle = `rgba(${r},${g},${b},${alpha * 0.8})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(f.x, floorY - 1, rad, Math.max(2, rad * 0.26), 0, Math.PI, 0);
      ctx.stroke();
    }

    for (const pt of this.particles) {
      if (pt.kind !== 'droplet') continue;
      const p = pt.life / pt.maxLife;
      const alpha = 1 - p * 0.85;
      const [r, g, b] = hexToRgb(pt.color);
      const rad = pt.size * (1 - p * 0.25);

      // Teardrop / velocity-stretched droplet
      ctx.fillStyle = `rgba(${r},${g},${b},${alpha * 0.9})`;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, rad, 0, Math.PI * 2);
      ctx.fill();

      // Crisp rim & white specular highlight
      ctx.strokeStyle = `rgba(255,255,255,${alpha * 0.45})`;
      ctx.lineWidth = 0.8;
      ctx.stroke();

      ctx.fillStyle = `rgba(255,255,255,${alpha * 0.95})`;
      ctx.beginPath();
      ctx.arc(pt.x - rad * 0.32, pt.y - rad * 0.32, Math.max(0.6, rad * 0.36), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

const particleSystem = new ParticleSystem();

