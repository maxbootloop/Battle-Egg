// js/games/arcade-core.js
// ============================================================================
// BattleEgg Portal - Shared pseudo-3D arcade engine.
// FIX: shade() precedence bug (biru sebelumnya salah hitung) + roundRect helper.
// ============================================================================
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export function mulberry32(seedInput) {
  let a = typeof seedInput === 'number' ? seedInput : 0;
  if (typeof seedInput !== 'number') {
    const s = String(seedInput);
    for (let i = 0; i < s.length; i++) a = (Math.imul(31, a) + s.charCodeAt(i)) | 0;
  }
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp((n >> 16) + amt, 0, 255);
  const g = clamp(((n >> 8) & 255) + amt, 0, 255);
  const b = clamp((n & 255) + amt, 0, 255);
  return `rgb(${r},${g},${b})`;
}
export function roundRectPath(c, x, y, w, h, r) {
  c.beginPath();
  if (typeof c.roundRect === 'function') { c.roundRect(x, y, w, h, r); return; }
  const rr = Math.min(r, w / 2, h / 2);
  c.moveTo(x + rr, y);
  c.arcTo(x + w, y, x + w, y + h, rr);
  c.arcTo(x + w, y + h, x, y + h, rr);
  c.arcTo(x, y + h, x, y, rr);
  c.arcTo(x, y, x + w, y, rr);
  c.closePath();
}
export function ensureArcadeStyles() {
  if (document.querySelector('link[data-arcade-css]')) return;
  const l = document.createElement('link');
  l.rel = 'stylesheet'; l.href = 'css/arcade.css'; l.dataset.arcadeCss = '1';
  document.head.appendChild(l);
}

export class ArcadeSfx {
  constructor(key) { this.key = key; this.on = localStorage.getItem(key) !== 'off'; this.ctx = null; }
  ac() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!this.ctx) { try { this.ctx = new AC(); } catch { this.ctx = null; } }
    if (this.ctx?.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }
  tone(f, d, type = 'square', v = 0.12, slide = 0, t = 0) {
    const c = this.ac(); if (!c || !this.on) return;
    const o = c.createOscillator(), g = c.createGain(), now = c.currentTime + t;
    o.type = type; o.frequency.setValueAtTime(f, now);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), now + d);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(v, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + d);
    o.connect(g).connect(c.destination); o.start(now); o.stop(now + d + 0.02);
  }
  noise(d, v = 0.1, hp = 800, t = 0) {
    const c = this.ac(); if (!c || !this.on) return;
    const len = Math.max(1, Math.floor(c.sampleRate * d));
    const buf = c.createBuffer(1, len, c.sampleRate), data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp;
    const g = c.createGain(), now = c.currentTime + t;
    g.gain.setValueAtTime(v, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + d);
    src.connect(f).connect(g).connect(c.destination); src.start(now); src.stop(now + d);
  }
  pop() { this.tone(640, 0.07, 'square', 0.13, 340); this.noise(0.05, 0.06, 1600); }
  whack() { this.noise(0.08, 0.12, 500); this.tone(180, 0.09, 'triangle', 0.12, -60); }
  gold() { [880, 1175, 1568].forEach((f, i) => this.tone(f, 0.09, 'square', 0.11, 0, i * 0.06)); }
  bad() { this.noise(0.22, 0.14, 700); this.tone(110, 0.3, 'sawtooth', 0.13, -60); }
  combo() { [660, 880, 1180].forEach((f, i) => this.tone(f, 0.08, 'square', 0.1, 0, i * 0.06)); }
  win() { [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => this.tone(f, 0.18, 'square', 0.12, 0, i * 0.1)); }
  miss() { this.tone(220, 0.06, 'triangle', 0.05); }
  close() { try { this.ctx?.close(); } catch { /* noop */ } this.ctx = null; }
}

export class BaseArcade {
  constructor(container, opts, meta) {
    this.container = container;
    this.meta = meta;
    this.rng = mulberry32(opts.seed ?? Date.now());
    this.fxRng = mulberry32((opts.seed ?? Date.now()) ^ 0x9e3779b9);
    this.isRace = Boolean(opts.isRace);
    this.onProgress = opts.onProgress; this.onCombo = opts.onCombo;
    this.onComboAttack = opts.onComboAttack; this.onWin = opts.onWin;
    this.comboTarget = meta.comboTarget;
    this.progress = 0; this.combo = 0;
    this.diffIndex = 1;
    this.state = 'play';
    this.destroyed = false;
    this.time = 0; this.shake = 0; this.shakeX = 0; this.shakeY = 0;
    this.particles = [];
    this.pointer = { x: 0, y: 0, in: false };
    this.sfx = new ArcadeSfx(meta.soundKey);
    ensureArcadeStyles();
    this.buildDOM();
    this.bindPointer();
    this.resize();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(this.stageEl);
    this.reset();
    this.last = performance.now();
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
  }
  get diff() { return this.meta.diffs[this.diffIndex]; }

  buildDOM() {
    const lock = this.isRace ? 'disabled title="Terkunci saat balapan"' : '';
    this.container.innerHTML = `
      <div class="ar-scene" style="--ar-accent:${this.meta.accent};--ar-glow:${this.meta.glow}">
        <div class="ar-hud">
          <span class="ar-title">${this.meta.title}</span>
          <span class="ar-chip">🎯 <b data-score>0%</b></span>
          <span class="ar-chip">⚡ <b data-combo>0/${this.comboTarget}</b></span>
          <span class="ar-seg" data-seg>${this.meta.diffs.map((d, i) => `<button data-diff="${i}" class="${i === 1 ? 'on' : ''}" ${lock}>${d.label}</button>`).join('')}</span>
          <button class="ar-round" data-restart title="${this.isRace ? 'Terkunci saat balapan' : 'Ulangi'}" ${lock}>↻</button>
          <button class="ar-round" data-mute title="Suara"></button>
        </div>
        <div class="ar-stage">
          <canvas class="ar-canvas" data-vfx-card></canvas>
          <div class="ar-flash" data-flash></div>
          <div class="ar-toast" data-toast></div>
        </div>
        <div class="ar-foot">${this.meta.hint}</div>
      </div>`;
    this.stageEl = this.container.querySelector('.ar-stage');
    this.canvas = this.container.querySelector('.ar-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.flashEl = this.container.querySelector('[data-flash]');
    this.toastEl = this.container.querySelector('[data-toast]');
    this.scoreEl = this.container.querySelector('[data-score]');
    this.comboEl = this.container.querySelector('[data-combo]');
    this.muteBtn = this.container.querySelector('[data-mute]');
    this.syncMute();
    this.muteBtn.addEventListener('click', () => {
      this.sfx.on = !this.sfx.on;
      localStorage.setItem(this.meta.soundKey, this.sfx.on ? 'on' : 'off');
      this.syncMute(); if (this.sfx.on) this.sfx.miss();
    });
    this.container.querySelector('[data-restart]').addEventListener('click', () => { if (!this.isRace) this.restart(); });
    this.container.querySelectorAll('[data-diff]').forEach((b) => b.addEventListener('click', () => {
      if (this.isRace) return;
      this.diffIndex = Number(b.dataset.diff);
      this.container.querySelectorAll('[data-diff]').forEach((x) => x.classList.toggle('on', x === b));
      this.toast(`🎚️ ${this.diff.label}`, '', 900);
    }));
  }
  syncMute() {
    this.muteBtn.textContent = this.sfx.on ? '🔊' : '🔇';
    this.muteBtn.classList.toggle('off', !this.sfx.on);
  }
  bindPointer() {
    const pos = (e) => {
      const r = this.canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    this.canvas.addEventListener('pointermove', (e) => { const p = pos(e); this.pointer.x = p.x; this.pointer.y = p.y; this.pointer.in = true; });
    this.canvas.addEventListener('pointerleave', () => { this.pointer.in = false; });
    this.canvas.addEventListener('pointerdown', (e) => {
      e.preventDefault(); this.sfx.ac();
      const p = pos(e); this.pointer.x = p.x; this.pointer.y = p.y; this.pointer.in = true;
      this.onPointerDown(p.x, p.y);
    });
  }
  resize() {
    const r = this.stageEl.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = Math.max(220, r.width); this.h = Math.max(200, r.height);
    this.canvas.width = Math.round(this.w * dpr); this.canvas.height = Math.round(this.h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.fit?.();
  }
  loop(now) {
    if (this.destroyed) return;
    const dt = clamp((now - this.last) / 1000, 0, 0.05);
    this.last = now; this.time += dt;
    this.update(dt);
    this.shake = Math.max(0, this.shake - dt * 1.7);
    this.shakeX = (Math.random() - 0.5) * this.shake * 14;
    this.shakeY = (Math.random() - 0.5) * this.shake * 10;
    for (const p of this.particles) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.g || 0) * dt; p.rot = (p.rot || 0) + (p.vr || 0) * dt; }
    this.particles = this.particles.filter((p) => p.life > 0);
    this.render();
    this.drawParticles(this.ctx);
    this.raf = requestAnimationFrame(this.loop);
  }
  setProgress(p) {
    this.progress = clamp(Math.round(p), 0, 100);
    this.scoreEl.textContent = `${this.progress}%`;
    this.onProgress?.(this.progress);
    if (this.progress >= 100 && this.state === 'play') this.win();
  }
  applySabotageDelta(d) { if (!this.destroyed && this.state === 'play') this.setProgress(this.progress + d); }
  bumpCombo() {
    this.combo += 1; this.onCombo?.(this.combo, this.comboTarget);
    this.comboEl.textContent = `${this.combo}/${this.comboTarget}`;
    if (this.combo >= this.comboTarget) {
      this.combo = 0; this.onCombo?.(0, this.comboTarget); this.comboEl.textContent = `0/${this.comboTarget}`;
      this.onComboAttack?.(); this.sfx.combo();
      this.toast('⚡ COMBO! SERANG LAWAN!', 'good', 1100);
      this.ring(this.w / 2, this.h * 0.5, this.meta.accent);
      return true;
    }
    return false;
  }
  resetCombo() { this.combo = 0; this.onCombo?.(0, this.comboTarget); this.comboEl.textContent = `0/${this.comboTarget}`; }
  win() {
    this.state = 'won'; this.sfx.win(); this.fireworks(); this.fireworks();
    this.toast('🏆 TARGET TERCAPAI! MENANG!', 'good', 1600);
    setTimeout(() => { if (!this.destroyed) this.onWin?.(); }, 900);
  }
  restart() {
    this.state = 'play'; this.progress = 0; this.combo = 0;
    this.scoreEl.textContent = '0%'; this.comboEl.textContent = `0/${this.comboTarget}`;
    this.onProgress?.(0); this.onCombo?.(0, this.comboTarget);
    this.particles.length = 0;
    this.reset();
    this.toast('↻ Ronde baru!', '', 900);
  }
  toast(msg, tone = '', ms = 1300) {
    clearTimeout(this._toastT);
    this.toastEl.textContent = msg;
    this.toastEl.className = `ar-toast show ${tone}`;
    this._toastT = setTimeout(() => this.toastEl?.classList.remove('show'), ms);
  }
  flash() { this.flashEl.classList.add('on'); setTimeout(() => this.flashEl?.classList.remove('on'), 150); }
  ring(x, y, color) { this.particles.push({ x, y, vx: 0, vy: 0, life: 0.5, size: 10, color, ring: true }); }
  floatText(x, y, text, color) { this.particles.push({ x, y, vx: 0, vy: -46, life: 0.85, size: 14, color, text }); }
  burst(x, y, n, colors, spread = 120, g = 260) {
    for (let i = 0; i < n; i++) {
      const a = this.fxRng() * Math.PI * 2, sp = spread * (0.4 + this.fxRng() * 0.8);
      this.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, g, life: 0.5 + this.fxRng() * 0.4, size: 3 + this.fxRng() * 4, color: colors[i % colors.length], rot: this.fxRng() * 6, vr: (this.fxRng() - 0.5) * 12, rect: this.fxRng() < 0.5 });
    }
  }
  fireworks() {
    for (let k = 0; k < 3; k++) {
      const cx = this.w * (0.25 + this.fxRng() * 0.5), cy = this.h * (0.15 + this.fxRng() * 0.3);
      const hue = ['#F6E05E', '#F687B3', '#9AE6B4', '#63B3ED', '#F6AD55'][k % 5];
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2, sp = 70 + this.fxRng() * 60;
        this.particles.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 90, life: 0.8 + this.fxRng() * 0.4, size: 3.5, color: hue });
      }
    }
  }
  drawParticles(c) {
    for (const p of this.particles) {
      const a = clamp(p.life / 0.5, 0, 1);
      c.globalAlpha = a;
      if (p.ring) { c.strokeStyle = p.color; c.lineWidth = 3; c.beginPath(); c.arc(p.x, p.y, p.size + (0.5 - p.life) * 130, 0, Math.PI * 2); c.stroke(); }
      else if (p.text) { c.fillStyle = p.color; c.font = `700 ${p.size}px Fredoka, sans-serif`; c.textAlign = 'center'; c.strokeStyle = 'rgba(16,19,31,.85)'; c.lineWidth = 3; c.strokeText(p.text, p.x, p.y); c.fillText(p.text, p.x, p.y); }
      else if (p.rect) { c.save(); c.translate(p.x, p.y); c.rotate(p.rot || 0); c.fillStyle = p.color; c.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 1.4); c.restore(); }
      else { c.fillStyle = p.color; c.beginPath(); c.arc(p.x, p.y, p.size, 0, Math.PI * 2); c.fill(); }
      c.globalAlpha = 1;
    }
  }
  destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    this.ro?.disconnect();
    clearTimeout(this._toastT);
    this.sfx.close();
    this.particles.length = 0;
    this.container.innerHTML = '';
  }
}