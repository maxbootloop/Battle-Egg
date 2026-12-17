// ============================================================================
// BattleEgg Portal - BALLOON BLITZ 3D (carnival night, glossy depth balloons)
// Correct color +8% | Bomb -10% | 5 combo = attack | 100% = win
// ============================================================================
import { BaseArcade, clamp, lerp, shade } from './arcade-core.js';

const COLORS = [
  { id: 'red', label: 'MERAH', fill: '#F56565' },
  { id: 'blue', label: 'BIRU', fill: '#4299E1' },
  { id: 'yellow', label: 'KUNING', fill: '#ECC94B' },
  { id: 'green', label: 'HIJAU', fill: '#48BB78' },
];

export class BattleBalloonGame extends BaseArcade {
  constructor(container, opts) {
    super(container, opts, {
      title: '🎈 BALLOON BLITZ',
      accent: '#F687B3', glow: 'rgba(246,135,179,.6)',
      comboTarget: 5, soundKey: 'battleegg_balloon_sound',
      hint: 'Tap / klik balon sesuai <b>warna target</b> · hindari 💣 · 5 combo = <b>⚡ Serang</b>',
      diffs: [
        { label: 'Santai', spawnMs: 760, speedMul: 0.8, bomb: 0.12 },
        { label: 'Normal', spawnMs: 560, speedMul: 1.0, bomb: 0.17 },
        { label: 'Gila', spawnMs: 400, speedMul: 1.3, bomb: 0.22 },
      ],
    });
    this.stars = Array.from({ length: 46 }, () => ({ x: this.rng(), y: this.rng() * 0.5, p: this.rng() * 6 }));
    this.toast('🎯 Pecahkan warna target!', 'good', 1600);
  }
  reset() {
    this.balloons = [];
    this.spawnAcc = 0;
    this.nextId = 1;
    this.pickTarget();
    for (let i = 0; i < 6; i++) this.spawn(0.15 + i * 0.14);
  }
  pickTarget() { this.target = COLORS[Math.floor(this.rng() * COLORS.length)]; }
  spawn(t = 1.05) {
    if (this.balloons.length >= 14) return;
    const isBomb = this.rng() < this.diff.bomb;
    const color = isBomb ? null : (this.rng() < 0.45 ? this.target : COLORS[Math.floor(this.rng() * COLORS.length)]);
    this.balloons.push({
      id: this.nextId++, bomb: isBomb, color,
      x: (this.rng() * 2 - 1) * 0.85, t,
      z: this.rng(), speed: 0.10 + this.rng() * 0.07,
      sway: this.rng() * 6, swaySp: 1 + this.rng() * 1.4,
    });
  }
  shuffleBoard() {
    if (this.destroyed) return;
    this.pickTarget();
    for (const b of this.balloons) b.x = (this.rng() * 2 - 1) * 0.85;
    this.toast('🌀 Warna & posisi diacak!', 'bad', 1100);
  }
  proj(b) {
    const t = clamp(b.t, -0.1, 1.15);
    const scale = lerp(1.0, 0.5, t) * (0.82 + 0.36 * b.z);
    const y = lerp(this.h * 1.04, this.h * 0.10, t);
    const x = this.w / 2 + (b.x + Math.sin(this.time * b.swaySp + b.sway) * 0.05) * this.w * 0.44 * lerp(1, 0.72, t);
    return { x: x + this.shakeX, y: y + this.shakeY, r: 30 * scale, scale };
  }
  update(dt) {
    if (this.state === 'play') {
      this.spawnAcc += dt * 1000;
      if (this.spawnAcc >= this.diff.spawnMs) { this.spawnAcc = 0; this.spawn(); }
    }
    for (const b of this.balloons) b.t -= b.speed * this.diff.speedMul * dt * (this.state === 'play' ? 1 : 0.4);
    this.balloons = this.balloons.filter((b) => b.t > -0.12);
  }
  onPointerDown(px, py) {
    if (this.state !== 'play') return;
    let best = null, bestD = 1e9;
    for (const b of this.balloons) {
      const p = this.proj(b);
      const d = Math.hypot(p.x - px, p.y - py);
      if (d < p.r * 1.25 && d < bestD) { bestD = d; best = b; }
    }
    if (!best) { this.sfx.miss(); return; }
    this.pop(best);
  }
  pop(b) {
    const p = this.proj(b);
    this.balloons = this.balloons.filter((x) => x.id !== b.id);
    if (b.bomb) {
      this.sfx.bad(); this.shake = 0.7; this.flash();
      this.burst(p.x, p.y, 26, ['#F6AD55', '#F56565', '#1A202C', '#718096'], 180, 200);
      this.floatText(p.x, p.y - 20, '-10%', '#FEB2B2');
      this.resetCombo();
      this.setProgress(this.progress - 10);
      this.toast('💥 BOM!', 'bad', 900);
      return;
    }
    const fill = b.color.fill;
    this.burst(p.x, p.y, 16, [fill, shade(fill, 40), '#FFF6E5'], 130);
    this.ring(p.x, p.y, fill);
    if (b.color.id === this.target.id) {
      this.sfx.pop();
      this.floatText(p.x, p.y - 20, '+8%', '#9AE6B4');
      const attacked = this.bumpCombo();
      this.setProgress(this.progress + 8);
      if (attacked) this.pickTarget();
    } else {
      this.sfx.miss();
      this.floatText(p.x, p.y - 20, 'salah warna', '#FBD38D');
      this.resetCombo();
    }
  }
  render() {
    const c = this.ctx, w = this.w, h = this.h;
    // night sky
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#1A1B4B'); g.addColorStop(0.5, '#3B2A6B'); g.addColorStop(0.82, '#8B3A8C'); g.addColorStop(1, '#D53F8C');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (const s of this.stars) {
      c.fillStyle = `rgba(255,255,255,${0.3 + 0.4 * Math.abs(Math.sin(this.time * 1.4 + s.p))})`;
      c.fillRect(s.x * w, s.y * h, 2, 2);
    }
    // moon
    c.fillStyle = '#FEF08A'; c.beginPath(); c.arc(w * 0.82, h * 0.14, 22, 0, 7); c.fill();
    c.fillStyle = 'rgba(59,42,107,.5)'; c.beginPath(); c.arc(w * 0.86, h * 0.12, 20, 0, 7); c.fill();
    // ferris wheel silhouette
    const fx = w * 0.16, fy = h * 0.42, fr = Math.min(w, h) * 0.2;
    c.strokeStyle = 'rgba(26,27,75,.75)'; c.lineWidth = 3;
    c.beginPath(); c.arc(fx, fy, fr, 0, 7); c.stroke();
    for (let i = 0; i < 8; i++) {
      const a = this.time * 0.2 + i * Math.PI / 4;
      c.beginPath(); c.moveTo(fx, fy); c.lineTo(fx + Math.cos(a) * fr, fy + Math.sin(a) * fr); c.stroke();
      c.fillStyle = i % 2 ? '#F687B3' : '#F6E05E';
      c.beginPath(); c.arc(fx + Math.cos(a) * fr, fy + Math.sin(a) * fr, 4, 0, 7); c.fill();
    }
    // spotlights
    for (const sx of [0.3, 0.7]) {
      const a = Math.sin(this.time * 0.6 + sx * 9) * 0.4;
      c.save(); c.translate(w * sx, h); c.rotate(a);
      const lg = c.createLinearGradient(0, 0, 0, -h);
      lg.addColorStop(0, 'rgba(246,224,94,.16)'); lg.addColorStop(1, 'rgba(246,224,94,0)');
      c.fillStyle = lg; c.beginPath(); c.moveTo(0, 0); c.lineTo(-w * 0.12, -h); c.lineTo(w * 0.12, -h); c.closePath(); c.fill();
      c.restore();
    }
    // bunting
    for (let i = 0; i < 12; i++) {
      const x = (i / 11) * w;
      c.fillStyle = ['#F56565', '#F6E05E', '#4299E1', '#48BB78'][i % 4];
      c.beginPath(); c.moveTo(x - 12, 0); c.lineTo(x + 12, 0); c.lineTo(x, 20); c.closePath(); c.fill();
    }
    // target banner
    c.font = `700 ${Math.max(13, w * 0.035)}px Fredoka, sans-serif`; c.textAlign = 'center';
    const label = `🎯 PECAHKAN: ${this.target.label}!`;
    const tw = c.measureText(label).width + 30;
    c.fillStyle = this.target.fill; c.strokeStyle = '#2D3748'; c.lineWidth = 3;
    const bx = w / 2 - tw / 2, by = 26;
    c.beginPath(); c.roundRect(bx, by, tw, 30, 12); c.fill(); c.stroke();
    c.fillStyle = this.target.id === 'yellow' ? '#2D3748' : '#FFF6E5';
    c.fillText(label, w / 2, by + 21);
    // balloons far->near
    const sorted = [...this.balloons].sort((a, b) => b.t - a.t || a.z - b.z);
    for (const b of sorted) this.drawBalloon(c, b);
    // crosshair
    if (this.pointer.in) this.drawCrosshair(c, this.pointer.x, this.pointer.y);
  }
  drawBalloon(c, b) {
    const p = this.proj(b);
    const r = p.r;
    // string
    c.strokeStyle = 'rgba(255,246,229,.6)'; c.lineWidth = Math.max(1, r * 0.06);
    c.beginPath(); c.moveTo(p.x, p.y + r * 1.1);
    c.quadraticCurveTo(p.x + Math.sin(this.time * 3 + b.sway) * r * 0.3, p.y + r * 1.7, p.x, p.y + r * 2.3);
    c.stroke();
    c.save(); c.translate(p.x, p.y);
    if (b.bomb) {
      const bg = c.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.2, 0, 0, r * 1.2);
      bg.addColorStop(0, '#4A5568'); bg.addColorStop(1, '#10131f');
      c.fillStyle = bg; c.strokeStyle = '#2D3748'; c.lineWidth = Math.max(1.5, r * 0.08);
      c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); c.stroke();
      c.strokeStyle = '#F56565'; c.lineWidth = Math.max(1.5, r * 0.09);
      c.beginPath(); c.moveTo(0, -r); c.quadraticCurveTo(r * 0.4, -r * 1.4, r * 0.6, -r * 1.5); c.stroke();
      const sp = 0.5 + 0.5 * Math.sin(this.time * 12);
      c.fillStyle = `rgba(246,224,94,${0.6 + sp * 0.4})`; c.beginPath(); c.arc(r * 0.6, -r * 1.5, r * 0.16 + sp * 2, 0, 7); c.fill();
      c.fillStyle = '#FEB2B2'; c.font = `800 ${r * 0.9}px Fredoka, sans-serif`; c.textAlign = 'center'; c.fillText('!', 0, r * 0.32);
    } else {
      const fill = b.color.fill;
      const bg = c.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.15, 0, 0, r * 1.25);
      bg.addColorStop(0, shade(fill, 55)); bg.addColorStop(0.6, fill); bg.addColorStop(1, shade(fill, -35));
      c.fillStyle = bg; c.strokeStyle = '#2D3748'; c.lineWidth = Math.max(1.5, r * 0.08);
      c.beginPath(); c.ellipse(0, 0, r * 0.92, r * 1.05, 0, 0, 7); c.fill(); c.stroke();
      c.fillStyle = 'rgba(255,255,255,.55)';
      c.beginPath(); c.ellipse(-r * 0.32, -r * 0.4, r * 0.2, r * 0.32, -0.5, 0, 7); c.fill();
      c.fillStyle = shade(fill, -20); c.strokeStyle = '#2D3748'; c.lineWidth = Math.max(1, r * 0.06);
      c.beginPath(); c.moveTo(-r * 0.16, r * 1.02); c.lineTo(r * 0.16, r * 1.02); c.lineTo(0, r * 1.22); c.closePath(); c.fill(); c.stroke();
    }
    c.restore();
  }
  drawCrosshair(c, x, y) {
    c.strokeStyle = '#F6E05E'; c.lineWidth = 2; c.shadowColor = 'rgba(246,224,94,.8)'; c.shadowBlur = 8;
    c.beginPath(); c.arc(x, y, 14, 0, 7); c.stroke();
    c.beginPath();
    c.moveTo(x - 20, y); c.lineTo(x - 8, y); c.moveTo(x + 8, y); c.lineTo(x + 20, y);
    c.moveTo(x, y - 20); c.lineTo(x, y - 8); c.moveTo(x, y + 8); c.lineTo(x, y + 20);
    c.stroke(); c.shadowBlur = 0;
  }
}