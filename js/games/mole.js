// ============================================================================
// BattleEgg Portal - MOLE MAYHEM 3D (tilted wooden cabinet, 3D egg-moles, hammer)
// Normal +6% | Gold +15% | Hedgehog -10% | 4 combo = attack | 100% = win
// ============================================================================
import { BaseArcade, clamp, lerp } from './arcade-core.js';

export class BattleMoleGame extends BaseArcade {
  constructor(container, opts) {
    super(container, opts, {
      title: '🔨 MOLE MAYHEM',
      accent: '#F6AD55', glow: 'rgba(246,173,85,.6)',
      comboTarget: 4, soundKey: 'battleegg_mole_sound',
      hint: 'Tap lubang / tombol <b>1–9</b> · pukul 🥚+6% & 👑+15% · hindari 🦔-10% · 4 combo = <b>⚡</b>',
      diffs: [
        { label: 'Santai', spawnMs: 820, stay: 1.35, double: 0.1 },
        { label: 'Normal', spawnMs: 640, stay: 1.1, double: 0.25 },
        { label: 'Gila', spawnMs: 470, stay: 0.85, double: 0.45 },
      ],
    });
    this.onKey = (e) => {
      if (this.destroyed || /INPUT|TEXTAREA/.test(e.target?.tagName || '')) return;
      const map = { Digit7: 0, Digit8: 1, Digit9: 2, Digit4: 3, Digit5: 4, Digit6: 5, Digit1: 6, Digit2: 7, Digit3: 8 };
      if (e.code in map) { e.preventDefault(); this.whack(map[e.code]); }
    };
    window.addEventListener('keydown', this.onKey);
    this.toast('🔨 Pukul mole telur!', 'good', 1500);
  }
  fit() {
    const sNear = (this.w * 0.42) / 3.4;
    this.FOCAL = sNear * 2.6;
    const s0 = this.FOCAL / 2.6, s2 = this.FOCAL / 4.6;
    this.CAM_H = (0.80 * this.h - 0.34 * this.h) / (s0 - s2);
    this.HORIZON = 0.80 * this.h - this.CAM_H * s0;
  }
  proj(x, z) {
    const dz = Math.max(0.9, z + 2.6);
    const s = this.FOCAL / dz;
    return { x: this.w / 2 + x * s + this.shakeX, y: this.HORIZON + this.CAM_H * s + this.shakeY, s };
  }
  holePos(idx) {
    const r = Math.floor(idx / 3), col = idx % 3;
    return this.proj((col - 1) * 1.15, 2 - r);
  }
  reset() {
    this.holes = Array(9).fill(null);
    this.spawnAcc = 0;
    this.swing = null;
  }
  shuffleBoard() {
    if (this.destroyed) return;
    this.holes.fill(null);
    this.spawn();
    this.toast('🌀 Lubang diacak!', 'bad', 1000);
  }
  spawn() {
    const empty = this.holes.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
    if (!empty.length) return;
    const idx = empty[Math.floor(this.rng() * empty.length)];
    const roll = this.rng();
    const type = roll < 0.16 ? 'gold' : roll < 0.38 ? 'hedgehog' : 'normal';
    this.holes[idx] = { type, rise: 0, phase: 'up', t: 0, stay: this.diff.stay * (type === 'gold' ? 0.8 : 1) };
  }
  update(dt) {
    if (this.state === 'play') {
      this.spawnAcc += dt * 1000;
      if (this.spawnAcc >= this.diff.spawnMs) {
        this.spawnAcc = 0; this.spawn();
        if (this.rng() < this.diff.double) this.spawn();
      }
    }
    for (let i = 0; i < 9; i++) {
      const m = this.holes[i]; if (!m) continue;
      m.t += dt;
      if (m.phase === 'up') { m.rise = Math.min(1, m.rise + dt / 0.16); if (m.rise >= 1) { m.phase = 'stay'; m.t = 0; } }
      else if (m.phase === 'stay') { if (m.t >= m.stay) { m.phase = 'down'; } }
      else if (m.phase === 'down') { m.rise -= dt / 0.16; if (m.rise <= 0) this.holes[i] = null; }
      else if (m.phase === 'hit') { m.rise -= dt / 0.12; if (m.rise <= 0) this.holes[i] = null; }
    }
    if (this.swing) { this.swing.t += dt; if (this.swing.t > 0.28) this.swing = null; }
  }
  onPointerDown(px, py) {
    if (this.state !== 'play') return;
    let best = -1, bestD = 1e9;
    for (let i = 0; i < 9; i++) {
      const p = this.holePos(i);
      const d = Math.hypot(p.x - px, (p.y - p.s * 0.3) - py);
      if (d < p.s * 0.7 && d < bestD) { bestD = d; best = i; }
    }
    if (best >= 0) this.whack(best);
    else this.sfx.miss();
  }
  whack(idx) {
    if (this.state !== 'play') return;
    const p = this.holePos(idx);
    this.swing = { x: p.x, y: p.y - p.s * 0.4, t: 0 };
    const m = this.holes[idx];
    if (!m || m.phase === 'down' || m.phase === 'hit' || m.rise < 0.35) {
      this.sfx.miss();
      this.burst(p.x, p.y, 5, ['#B7791F', '#8B5A2B'], 60, 200);
      return;
    }
    m.phase = 'hit';
    if (m.type === 'hedgehog') {
      this.sfx.bad(); this.shake = 0.6; this.flash();
      this.burst(p.x, p.y - p.s * 0.4, 16, ['#F56565', '#4A5568', '#FEB2B2'], 140);
      this.floatText(p.x, p.y - p.s * 0.7, '-10%', '#FEB2B2');
      this.resetCombo(); this.setProgress(this.progress - 10);
    } else {
      const gain = m.type === 'gold' ? 15 : 6;
      if (m.type === 'gold') { this.sfx.gold(); this.burst(p.x, p.y - p.s * 0.4, 22, ['#F6E05E', '#F6AD55', '#FFF6E5'], 150); }
      else { this.sfx.whack(); this.burst(p.x, p.y - p.s * 0.4, 12, ['#FFFDF7', '#F687B3', '#B7791F'], 110); }
      this.floatText(p.x, p.y - p.s * 0.7, `+${gain}%`, '#9AE6B4');
      this.bumpCombo(); this.setProgress(this.progress + gain);
    }
  }
  render() {
    const c = this.ctx, w = this.w, h = this.h;
    // day sky
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#63B3ED'); g.addColorStop(0.5, '#BEE3F8'); g.addColorStop(1, '#C6F6D5');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = '#FEF08A'; c.beginPath(); c.arc(w * 0.85, h * 0.12, 24, 0, 7); c.fill();
    c.fillStyle = 'rgba(255,255,255,.85)';
    for (const [cx, cy, s] of [[0.2, 0.14, 1], [0.5, 0.09, 0.8], [0.7, 0.2, 0.7]]) {
      const x = ((cx + this.time * 0.01) % 1.2) * w;
      c.beginPath(); c.ellipse(x, cy * h, 34 * s, 14 * s, 0, 0, 7); c.ellipse(x + 22 * s, cy * h - 6, 22 * s, 12 * s, 0, 0, 7); c.fill();
    }
    // cabinet plane (trapezoid)
    const tl = this.proj(-2.1, 2), tr = this.proj(2.1, 2), bl = this.proj(-2.5, 0), br = this.proj(2.5, 0);
    c.fillStyle = '#8B5A2B'; c.strokeStyle = '#2D3748'; c.lineWidth = 4;
    c.beginPath(); c.moveTo(tl.x, tl.y - 30); c.lineTo(tr.x, tr.y - 30); c.lineTo(br.x, br.y + 40); c.lineTo(bl.x, bl.y + 40); c.closePath(); c.fill(); c.stroke();
    const fg = c.createLinearGradient(0, tl.y, 0, bl.y);
    fg.addColorStop(0, '#B7791F'); fg.addColorStop(1, '#9C6B33');
    c.fillStyle = fg;
    c.beginPath(); c.moveTo(tl.x, tl.y - 20); c.lineTo(tr.x, tr.y - 20); c.lineTo(br.x, br.y + 26); c.lineTo(bl.x, bl.y + 26); c.closePath(); c.fill();
    // canopy stripes + bulbs
    for (let i = 0; i < 10; i++) {
      c.fillStyle = i % 2 ? '#E53E3E' : '#FFF6E5';
      const x0 = lerp(tl.x, tr.x, i / 10), x1 = lerp(tl.x, tr.x, (i + 1) / 10);
      c.beginPath(); c.moveTo(x0, tl.y - 30); c.lineTo(x1, tl.y - 30); c.lineTo(x1, tl.y - 12); c.lineTo(x0, tl.y - 12); c.closePath(); c.fill();
    }
    for (let i = 0; i < 9; i++) {
      const x = lerp(tl.x, tr.x, (i + 0.5) / 9);
      const on = Math.sin(this.time * 4 + i) > 0;
      c.fillStyle = on ? '#F6E05E' : '#B7791F';
      c.beginPath(); c.arc(x, tl.y - 8, 3.5, 0, 7); c.fill();
    }
    c.fillStyle = '#2D3748'; c.font = `700 ${Math.max(12, w * 0.03)}px Fredoka, sans-serif`; c.textAlign = 'center';
    c.fillText('🔨 MOLE MAYHEM', w / 2, tl.y - 36);
    // holes far->near
    for (let r = 0; r < 3; r++) for (let col = 0; col < 3; col++) this.drawHole(c, r * 3 + col);
    // hammer
    this.drawHammer(c);
  }
  drawHole(c, idx) {
    const p = this.holePos(idx);
    const rx = p.s * 0.6, ry = p.s * 0.26;
    c.fillStyle = '#5D4037'; c.strokeStyle = '#2D3748'; c.lineWidth = Math.max(1.5, p.s * 0.04);
    c.beginPath(); c.ellipse(p.x, p.y, rx * 1.12, ry * 1.15, 0, 0, 7); c.fill(); c.stroke();
    c.fillStyle = '#241a12';
    c.beginPath(); c.ellipse(p.x, p.y, rx, ry, 0, 0, 7); c.fill();
    const m = this.holes[idx];
    if (m && m.rise > 0.02) {
      const lift = m.rise * p.s * 0.85;
      const squash = m.phase === 'hit' ? 0.6 : 1;
      this.drawMole(c, p.x, p.y - lift, p.s * 0.5, m.type, squash);
    }
    // front lip masks mole bottom
    c.fillStyle = '#5D4037'; c.strokeStyle = '#2D3748'; c.lineWidth = Math.max(1.5, p.s * 0.04);
    c.beginPath(); c.ellipse(p.x, p.y + ry * 0.25, rx * 1.12, ry * 0.9, 0, 0, Math.PI); c.fill(); c.stroke();
  }
  drawMole(c, x, y, r, type, squash) {
    c.save(); c.translate(x, y); c.scale(1, squash);
    c.lineWidth = Math.max(1.5, r * 0.09); c.strokeStyle = '#2D3748';
    if (type === 'hedgehog') {
      c.fillStyle = '#4A5568';
      c.beginPath();
      for (let i = 0; i <= 8; i++) {
        const a = Math.PI + (i / 8) * Math.PI;
        const rr = i % 2 ? r * 1.25 : r * 0.95;
        c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr * 0.9 - r * 0.1);
      }
      c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#A0AEC0'; c.beginPath(); c.ellipse(0, r * 0.25, r * 0.8, r * 0.6, 0, 0, 7); c.fill(); c.stroke();
      c.fillStyle = '#1A202C';
      c.beginPath(); c.arc(-r * 0.28, r * 0.15, r * 0.12, 0, 7); c.arc(r * 0.28, r * 0.15, r * 0.12, 0, 7); c.fill();
      c.fillStyle = '#E53E3E'; c.font = `800 ${r * 0.5}px Fredoka, sans-serif`; c.textAlign = 'center'; c.fillText('-10%', 0, r * 0.75);
    } else {
      const gold = type === 'gold';
      const body = gold ? '#ECC94B' : '#FFFDF7';
      const bg = c.createRadialGradient(-r * 0.3, -r * 0.4, r * 0.2, 0, 0, r * 1.3);
      bg.addColorStop(0, gold ? '#F6E05E' : '#FFFFFF'); bg.addColorStop(1, body);
      c.fillStyle = bg;
      c.beginPath(); c.ellipse(0, 0, r * 0.85, r, 0, 0, 7); c.fill(); c.stroke();
      if (gold) {
        c.fillStyle = '#FACC15';
        c.beginPath(); c.moveTo(-r * 0.5, -r * 0.8); c.lineTo(-r * 0.35, -r * 1.25); c.lineTo(0, -r * 0.95); c.lineTo(r * 0.35, -r * 1.25); c.lineTo(r * 0.5, -r * 0.8); c.closePath(); c.fill(); c.stroke();
      }
      c.fillStyle = '#1A202C';
      c.beginPath(); c.arc(-r * 0.3, -r * 0.15, r * 0.13, 0, 7); c.arc(r * 0.3, -r * 0.15, r * 0.13, 0, 7); c.fill();
      c.fillStyle = '#F687B3'; c.beginPath(); c.ellipse(0, r * 0.15, r * 0.2, r * 0.14, 0, 0, 7); c.fill(); c.stroke();
      c.fillStyle = '#2D3748'; c.font = `800 ${r * 0.45}px Fredoka, sans-serif`; c.textAlign = 'center';
      c.fillText(gold ? '+15%' : '+6%', 0, r * 0.7);
    }
    c.restore();
  }
  drawHammer(c) {
    const target = this.swing || (this.pointer.in ? { x: this.pointer.x, y: this.pointer.y, t: 1 } : null);
    if (!target) return;
    const swing = this.swing ? Math.sin(Math.min(1, this.swing.t / 0.28) * Math.PI) : 0;
    const ang = -0.6 + swing * 1.1;
    c.save(); c.translate(target.x, target.y); c.rotate(ang);
    c.strokeStyle = '#2D3748'; c.lineWidth = 3;
    c.fillStyle = '#8B5A2B'; c.beginPath(); c.roundRect(-5, -6, 10, 62, 4); c.fill(); c.stroke();
    const hg = c.createLinearGradient(-26, -34, 26, -10);
    hg.addColorStop(0, '#F6AD55'); hg.addColorStop(1, '#DD6B20');
    c.fillStyle = hg; c.beginPath(); c.roundRect(-28, -36, 56, 30, 8); c.fill(); c.stroke();
    c.fillStyle = 'rgba(255,255,255,.4)'; c.beginPath(); c.roundRect(-22, -32, 16, 8, 4); c.fill();
    c.restore();
    if (this.swing && this.swing.t < 0.12) {
      c.strokeStyle = '#F6E05E'; c.lineWidth = 3;
      c.beginPath(); c.arc(target.x, target.y, 20 + this.swing.t * 120, 0, 7); c.stroke();
    }
  }
  destroy() {
    window.removeEventListener('keydown', this.onKey);
    super.destroy();
  }
}