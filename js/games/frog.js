// ============================================================================
// BattleEgg Portal - FROGGER RIVER DASH (Arcade pseudo-3D)
// Canvas perspective renderer, single rAF loop, self-contained SFX.
// Contract: onProgress / onCombo / onComboAttack / onWin, destroy(), shuffleBoard()
// ============================================================================

const INK = '#2D3748';
const COLS = 5;                 // grid columns -5..5
const X_SP = 0.62;              // world units per column
const ROAD_HALF = COLS * X_SP + 0.78;
const EDGE = 7.6;               // wrap boundary for traffic
const GOALS_TO_WIN = 3;
const RUN_SECONDS = 32;
const HOP_TIME = 0.15;

function mulberry32(seedInput) {
  let a = typeof seedInput === 'number' ? seedInput : 0;
  if (typeof seedInput !== 'number') {
    const str = String(seedInput);
    for (let i = 0; i < str.length; i++) a = (Math.imul(31, a) + str.charCodeAt(i)) | 0;
  }
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;

/* ---------------- Self-contained arcade SFX ---------------- */
class FrogSfx {
  constructor() {
    this.on = localStorage.getItem('battleegg_frog_sound') !== 'off';
    this.ctx = null;
  }
  ac() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!this.ctx) ctxCreate(this);
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }
  tone(f, d, type = 'square', v = 0.12, slide = 0, t = 0) {
    const c = this.ac();
    if (!c || !this.on) return;
    const o = c.createOscillator(), g = c.createGain();
    const now = c.currentTime + t;
    o.type = type;
    o.frequency.setValueAtTime(f, now);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), now + d);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(v, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + d);
    o.connect(g).connect(c.destination);
    o.start(now); o.stop(now + d + 0.02);
  }
  noise(d, v = 0.1, hp = 800, t = 0) {
    const c = this.ac();
    if (!c || !this.on) return;
    const len = Math.max(1, Math.floor(c.sampleRate * d));
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp;
    const g = c.createGain();
    const now = c.currentTime + t;
    g.gain.setValueAtTime(v, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + d);
    src.connect(f).connect(g).connect(c.destination);
    src.start(now); src.stop(now + d);
  }
  hop() { this.tone(420, 0.09, 'triangle', 0.11, 300); }
  land() { this.tone(240, 0.05, 'triangle', 0.06); }
  splash() { this.noise(0.3, 0.13, 350); this.tone(180, 0.25, 'sine', 0.1, -90); }
  crash() { this.noise(0.22, 0.14, 900); this.tone(110, 0.3, 'sawtooth', 0.13, -60); }
  combo() { [660, 880, 1180].forEach((f, i) => this.tone(f, 0.08, 'square', 0.1, 0, i * 0.06)); }
  goal() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.14, 'square', 0.12, 0, i * 0.09)); }
  win() { [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => this.tone(f, 0.18, 'square', 0.12, 0, i * 0.1)); }
  life() { this.tone(220, 0.2, 'sawtooth', 0.1, -120); }
  tick() { this.tone(980, 0.04, 'square', 0.05); }
  close() { try { this.ctx?.close(); } catch { /* noop */ } this.ctx = null; }
}
function ctxCreate(s) { try { s.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { s.ctx = null; } }

/* ---------------- Lane blueprint ---------------- */
const LANE_PLAN = [
  { z: 0, type: 'safe' },
  { z: 1, type: 'road', dir: 1, speed: 1.9, kind: 'car', n: 3 },
  { z: 2, type: 'road', dir: -1, speed: 2.3, kind: 'car', n: 3 },
  { z: 3, type: 'road', dir: 1, speed: 1.55, kind: 'truck', n: 2 },
  { z: 4, type: 'road', dir: -1, speed: 2.7, kind: 'car', n: 3 },
  { z: 5, type: 'safe' },
  { z: 6, type: 'river', dir: 1, speed: 1.5, kind: 'log', n: 3 },
  { z: 7, type: 'river', dir: -1, speed: 1.8, kind: 'croc', n: 3 },
  { z: 8, type: 'river', dir: 1, speed: 2.1, kind: 'log', n: 3 },
  { z: 9, type: 'river', dir: -1, speed: 1.4, kind: 'lily', n: 4 },
  { z: 10, type: 'goal' },
];
const CAR_COLORS = ['#F56565', '#4299E1', '#F6AD55', '#9F7AEA', '#48BB78', '#F687B3'];

export class BattleFrogGame {
  constructor(container, opts = {}) {
    this.container = container;
    this.rng = mulberry32(opts.seed ?? Date.now());
    this.onProgress = opts.onProgress;
    this.onCombo = opts.onCombo;
    this.onComboAttack = opts.onComboAttack;
    this.onWin = opts.onWin;
    this.sfx = new FrogSfx();

    this.goals = 0;
    this.bestRow = 0;
    this.penalty = 0;
    this.progress = 0;
    this.combo = 0;
    this.lives = 3;
    this.run = 1;
    this.speedMul = 1;
    this.runTime = RUN_SECONDS;
    this.state = 'play';        // play | hop | dead | goal | won
    this.stateT = 0;
    this.destroyed = false;
    this.finished = false;

    this.frog = { x: 0, z: 0, fx: 0, fz: 0, tx: 0, tz: 0, hopT: 0, face: 0, blink: 0 };
    this.camZ = -3.2;
    this.shake = 0; this.shakeX = 0; this.shakeY = 0;
    this.time = 0;
    this.particles = [];
    this.homes = [false, false, false];
    this.bufferedHop = null;

    this.buildLanes();
    this.buildDecor();
    this.ensureStyles();
    this.buildDOM();
    this.bindInput();
    this.resize();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(this.stageEl);
    this.toast('🐸 Seberangkan 3 katak ke rumah! 🏠', 'good', 2200);
    this.last = performance.now();
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
  }

  /* ---------------- Setup ---------------- */
  ensureStyles() {
    if (document.querySelector('link[data-frog-css]')) return;
    const l = document.createElement('link');
    l.rel = 'stylesheet'; l.href = 'css/frog.css'; l.dataset.frogCss = '1';
    document.head.appendChild(l);
  }

  buildLanes() {
    this.lanes = LANE_PLAN.map((p) => {
      const lane = { ...p, objects: [] };
      if (p.type === 'road' || p.type === 'river') {
        const span = EDGE * 2;
        const spacing = span / p.n;
        const off = this.rng() * span;
        for (let i = 0; i < p.n; i++) {
          let kind = p.kind;
          if (p.kind === 'croc') kind = i === 1 ? 'croc' : 'log';
          if (p.kind === 'lily') kind = i % 2 === 0 ? 'lily' : 'log';
          const len = kind === 'truck' ? 2.4 : kind === 'car' ? 1.5 : kind === 'croc' ? 2.6 : kind === 'lily' ? 0.95 : 2.5 + this.rng() * 0.9;
          lane.objects.push({
            x: -EDGE + ((off + i * spacing + (this.rng() - 0.5) * 1.2) % span + span) % span,
            len, kind,
            color: CAR_COLORS[Math.floor(this.rng() * CAR_COLORS.length)],
            static: kind === 'lily',
            wobble: this.rng() * Math.PI * 2,
          });
        }
      }
      return lane;
    });
  }

  buildDecor() {
    this.decor = [];
    for (let z = 0; z <= 10; z++) {
      for (const side of [-1, 1]) {
        if (this.rng() < 0.72) {
          this.decor.push({
            x: side * (ROAD_HALF + 0.7 + this.rng() * 1.1),
            z: z + (this.rng() - 0.5) * 0.4,
            kind: this.rng() < 0.5 ? 'tree' : 'bush',
            h: 0.7 + this.rng() * 0.6,
            hue: this.rng() < 0.5 ? '#2F855A' : '#38A169',
          });
        }
      }
    }
    this.stars = Array.from({ length: 42 }, () => ({ x: this.rng(), y: this.rng() * 0.55, p: this.rng() * 6 }));
    this.clouds = Array.from({ length: 4 }, (_, i) => ({ x: this.rng(), y: 0.08 + this.rng() * 0.2, s: 0.6 + this.rng() * 0.8, v: 0.004 + this.rng() * 0.006 }));
  }

  buildDOM() {
    this.container.innerHTML = `
      <div class="fg-scene">
        <div class="fg-hud">
          <span class="fg-title">🐸 FROGGER RIVER DASH</span>
          <span class="fg-chip" data-lives></span>
          <span class="fg-chip" data-run></span>
          <span class="fg-chip" data-combo></span>
          <button class="fg-mute" data-mute title="Suara"></button>
        </div>
        <div class="fg-timer" data-timerwrap><i data-timer></i></div>
        <div class="fg-stage">
          <canvas class="fg-canvas" data-vfx-card></canvas>
          <div class="fg-flash" data-flash></div>
          <div class="fg-toast" data-toast></div>
        </div>
        <div class="fg-controls">
          <div class="fg-hint">Swipe / <b>←↑↓→</b><br>WASD juga bisa!<br>5 lompatan aman = <b>⚡ Serang</b></div>
          <div class="fg-pad">
            <button class="fg-btn fg-up" data-dir="up">⬆️</button>
            <button class="fg-btn amber fg-left" data-dir="left">⬅️</button>
            <button class="fg-btn amber fg-down" data-dir="down">⬇️</button>
            <button class="fg-btn amber fg-right" data-dir="right">➡️</button>
          </div>
          <div class="fg-hint">Jalur mobil = <b>mati</b><br>Sungai: naik <b>log 🪵</b><br>Hindari 🐊 & air!</div>
        </div>
      </div>`;
    this.stageEl = this.container.querySelector('.fg-stage');
    this.canvas = this.container.querySelector('.fg-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.flashEl = this.container.querySelector('[data-flash]');
    this.toastEl = this.container.querySelector('[data-toast]');
    this.livesEl = this.container.querySelector('[data-lives]');
    this.runEl = this.container.querySelector('[data-run]');
    this.comboEl = this.container.querySelector('[data-combo]');
    this.timerEl = this.container.querySelector('[data-timer]');
    this.timerWrap = this.container.querySelector('[data-timerwrap]');
    this.muteBtn = this.container.querySelector('[data-mute]');
    this.syncMute();
    this.muteBtn.addEventListener('click', () => {
      this.sfx.on = !this.sfx.on;
      localStorage.setItem('battleegg_frog_sound', this.sfx.on ? 'on' : 'off');
      this.syncMute();
      if (this.sfx.on) this.sfx.tick();
    });
    this.updateHUD();
  }

  syncMute() {
    this.muteBtn.textContent = this.sfx.on ? '🔊' : '🔇';
    this.muteBtn.classList.toggle('off', !this.sfx.on);
    this.muteBtn.title = this.sfx.on ? 'Suara ON — klik untuk mute' : 'Suara OFF — klik untuk nyalakan';
  }

  bindInput() {
    const dirs = { up: [0, 1], down: [0, -1], left: [-1, 0], right: [1, 0] };
    this.container.querySelectorAll('[data-dir]').forEach((b) => {
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        b.classList.add('press');
        setTimeout(() => b.classList.remove('press'), 120);
        this.tryHop(...dirs[b.dataset.dir]);
      });
    });
    this.onKey = (e) => {
      if (this.destroyed || /INPUT|TEXTAREA/.test(e.target?.tagName || '')) return;
      const map = {
        ArrowUp: [0, 1], KeyW: [0, 1], ArrowDown: [0, -1], KeyS: [0, -1],
        ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], Space: [0, 1],
      };
      const d = map[e.code];
      if (d) { e.preventDefault(); this.tryHop(...d); }
    };
    window.addEventListener('keydown', this.onKey);
    let px = 0, py = 0;
    this.canvas.addEventListener('pointerdown', (e) => { px = e.clientX; py = e.clientY; this.sfx.ac(); });
    this.canvas.addEventListener('pointerup', (e) => {
      const dx = e.clientX - px, dy = e.clientY - py;
      if (Math.hypot(dx, dy) < 22) { this.tryHop(0, 1); return; }
      if (Math.abs(dx) > Math.abs(dy)) this.tryHop(dx > 0 ? 1 : -1, 0);
      else this.tryHop(0, dy < 0 ? 1 : -1);
    });
  }

  resize() {
    const r = this.stageEl.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = Math.max(200, r.width);
    this.h = Math.max(180, r.height);
    this.canvas.width = Math.round(this.w * dpr);
    this.canvas.height = Math.round(this.h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const sNear = (this.w * 0.46) / ROAD_HALF;
    this.FOCAL = sNear * 3.2;
    const s0 = this.FOCAL / 3.2, s10 = this.FOCAL / 13.2;
    this.CAM_H = (0.74 * this.h - 0.26 * this.h) / (s0 - s10);
    this.HORIZON = 0.74 * this.h - this.CAM_H * s0;
  }

  /* ---------------- Gameplay ---------------- */
  tryHop(dx, dz) {
    if (this.finished || this.state === 'dead' || this.state === 'goal' || this.state === 'won') return;
    if (this.state === 'hop') { this.bufferedHop = [dx, dz]; return; }
    const f = this.frog;
    const col = clamp(Math.round(f.x / X_SP) + dx, -COLS, COLS);
    const nz = clamp(Math.round(f.z) + dz, 0, 10);
    if (col * X_SP === f.x && nz === f.z && dx !== 0) { /* still hop in place edge */ }
    f.fx = f.x; f.fz = f.z;
    f.tx = col * X_SP; f.tz = nz;
    f.hopT = 0;
    f.face = dx !== 0 ? dx : f.face;
    this.state = 'hop';
    this.hopDz = dz;
    this.sfx.hop();
    this.puff(f.x, f.z, 5, '#9AE6B4');
  }

  landHop() {
    const f = this.frog;
    f.x = f.tx; f.z = f.tz;
    this.state = 'play';
    this.sfx.land();
    this.puff(f.x, f.z, 4, '#C6F6D5');
    if (this.hopDz > 0) {
      this.combo += 1;
      this.onCombo?.(this.combo, 5);
      if (this.combo >= 5) {
        this.combo = 0;
        this.onCombo?.(0, 5);
        this.onComboAttack?.();
        this.sfx.combo();
        this.toast('⚡ COMBO! SERANG LAWAN!', 'good', 1100);
        this.ring(f.x, f.z, '#F6E05E');
      }
      const row = Math.round(f.z);
      if (row > this.bestRow && row < 10) {
        this.bestRow = row;
        this.floatText(f.x, f.z, '+2%', '#9AE6B4');
        this.recalc();
      }
    }
    if (Math.round(f.z) === 10) this.reachGoal();
    else this.checkStanding(true);
    if (this.bufferedHop) {
      const b = this.bufferedHop; this.bufferedHop = null;
      this.tryHop(...b);
    }
  }

  reachGoal() {
    this.state = 'goal';
    this.stateT = 0;
    const slot = this.homes.findIndex((h) => !h);
    if (slot >= 0) this.homes[slot] = true;
    this.goals += 1;
    this.bestRow = 0;
    this.recalc();
    this.sfx.goal();
    this.fireworks();
    this.shake = Math.max(this.shake, 0.35);
    this.toast(`🏠 HOME! Katak ${this.goals}/${GOALS_TO_WIN} selamat!`, 'good', 1500);
    this.updateHUD();
  }

  nextRunOrWin() {
    if (this.progress >= 100 || this.goals >= GOALS_TO_WIN) {
      this.state = 'won';
      this.finished = true;
      this.sfx.win();
      this.fireworks(); this.fireworks();
      this.toast('🏆 SEMUA KATAK PULANG! MENANG!', 'good', 1600);
      setTimeout(() => { if (!this.destroyed) this.onWin?.(); }, 900);
      return;
    }
    this.run += 1;
    this.speedMul = 1 + (this.run - 1) * 0.16;
    this.runTime = RUN_SECONDS;
    this.respawn();
    this.toast(`🚦 RONDE ${this.run}! Lalu lintas makin cepat!`, '', 1400);
  }

  die(reason) {
    if (this.state === 'dead' || this.finished) return;
    this.state = 'dead';
    this.stateT = 0;
    this.deathReason = reason;
    this.combo = 0;
    this.onCombo?.(0, 5);
    this.lives -= 1;
    this.bestRow = 0;
    this.shake = 0.7;
    this.flashEl.classList.add('on');
    setTimeout(() => this.flashEl?.classList.remove('on'), 160);
    if (reason === 'water' || reason === 'croc' || reason === 'swept') {
      this.sfx.splash();
      this.splash(this.frog.x, this.frog.z);
      this.toast(reason === 'croc' ? '🐊 NYAM! Dimakan buaya!' : reason === 'swept' ? '🌊 Terseret arus!' : '💦 SPLASH! Katak basah!', 'bad', 1300);
    } else if (reason === 'time') {
      this.sfx.life();
      this.toast('⏰ Waktu habis!', 'bad', 1300);
    } else {
      this.sfx.crash();
      this.crashStars(this.frog.x, this.frog.z);
      this.toast('🚗 CRASH! Tertabrak!', 'bad', 1300);
    }
    this.recalc();
    this.updateHUD();
  }

  afterDeath() {
    if (this.lives <= 0) {
      this.lives = 3;
      this.penalty += 5;
      this.sfx.life();
      this.toast('💀 GAME OVER — Katak baru datang! (-5%)', 'bad', 1700);
      this.recalc();
    }
    this.runTime = RUN_SECONDS;
    this.respawn();
    this.updateHUD();
  }

  respawn() {
    const f = this.frog;
    f.x = 0; f.z = 0; f.fx = 0; f.fz = 0; f.tx = 0; f.tz = 0; f.face = 0;
    this.state = 'play';
    this.bufferedHop = null;
  }

  recalc() {
    const p = clamp(this.goals * 35 + this.bestRow * 2 - this.penalty, 0, 100);
    if (p !== this.progress) {
      this.progress = p;
      this.onProgress?.(p);
    }
    this.updateHUD();
  }

  checkStanding(onLand = false) {
    const f = this.frog;
    const z = Math.round(f.z);
    const lane = this.lanes[z];
    if (!lane) return;
    if (lane.type === 'road') {
      for (const o of lane.objects) {
        if (Math.abs(o.x - f.x) < o.len / 2 + 0.26) { this.die('car'); return; }
      }
    } else if (lane.type === 'river') {
      let platform = null;
      for (const o of lane.objects) {
        if (Math.abs(o.x - f.x) < o.len / 2 + 0.18) { platform = o; break; }
      }
      if (!platform) { this.die('water'); return; }
      if (platform.kind === 'croc') { this.die('croc'); return; }
      this.carrier = platform;
    } else {
      this.carrier = null;
    }
  }

  shuffleBoard() {
    if (this.destroyed || this.finished) return;
    for (const lane of this.lanes) {
      if (!lane.objects.length) continue;
      lane.speed *= 0.85 + this.rng() * 0.4;
      if (this.rng() < 0.4) lane.dir *= -1;
      for (const o of lane.objects) o.x = ((o.x + this.rng() * 6 + EDGE) % (EDGE * 2)) - EDGE;
    }
    this.ring(this.frog.x, this.frog.z, '#9F7AEA');
    this.toast('🌀 ARUS & LALU LINTAS DIACAK!', 'bad', 1200);
  }

  /* ---------------- Simulation ---------------- */
  loop(now) {
    if (this.destroyed) return;
    const dt = clamp((now - this.last) / 1000, 0, 0.05);
    this.last = now;
    this.time += dt;
    this.update(dt);
    this.render();
    this.raf = requestAnimationFrame(this.loop);
  }

  update(dt) {
    const f = this.frog;
    // traffic
    for (const lane of this.lanes) {
      for (const o of lane.objects) {
        if (o.static) continue;
        o.x += lane.dir * lane.speed * this.speedMul * dt;
        const span = EDGE * 2;
        o.x = ((o.x + EDGE) % span + span) % span - EDGE;
      }
    }
    // camera follow + shake
    const camTarget = clamp(f.z - 3.2, -3.2, 6.4);
    this.camZ = lerp(this.camZ, camTarget, Math.min(1, dt * 5));
    this.shake = Math.max(0, this.shake - dt * 1.6);
    this.shakeX = (Math.random() - 0.5) * this.shake * 14;
    this.shakeY = (Math.random() - 0.5) * this.shake * 10;
    f.blink = (f.blink + dt) % 3.4;

    if (this.state === 'hop') {
      f.hopT += dt / HOP_TIME;
      const t = Math.min(1, f.hopT);
      const e = t * t * (3 - 2 * t);
      f.x = lerp(f.fx, f.tx, e);
      f.z = lerp(f.fz, f.tz, e);
      if (t >= 1) this.landHop();
    } else if (this.state === 'play') {
      // carried by log
      const z = Math.round(f.z);
      const lane = this.lanes[z];
      if (lane?.type === 'river' && this.carrier && !this.carrier.static) {
        f.x += lane.dir * lane.speed * this.speedMul * dt;
        if (Math.abs(f.x) > COLS * X_SP + 0.55) { this.die('swept'); }
      }
      if (this.state === 'play') this.checkStanding();
      // run timer
      if (this.state === 'play') {
        const prev = Math.ceil(this.runTime);
        this.runTime -= dt;
        if (Math.ceil(this.runTime) !== prev && this.runTime <= 5 && this.runTime > 0) this.sfx.tick();
        if (this.runTime <= 0) this.die('time');
        this.timerEl.style.width = `${clamp(this.runTime / RUN_SECONDS, 0, 1) * 100}%`;
        this.timerWrap.classList.toggle('low', this.runTime <= 6);
      }
    } else if (this.state === 'dead') {
      this.stateT += dt;
      if (this.stateT > 0.95) this.afterDeath();
    } else if (this.state === 'goal') {
      this.stateT += dt;
      if (this.stateT > 1.1) this.nextRunOrWin();
    }

    // particles
    for (const p of this.particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += (p.g || 0) * dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const c of this.clouds) { c.x = (c.x + c.v * dt) % 1.2; }
  }

  /* ---------------- Particles ---------------- */
  puff(x, z, n, color) {
    const p = this.proj(x, z);
    for (let i = 0; i < n; i++) {
      this.particles.push({ x: p.x + (Math.random() - 0.5) * 14, y: p.y, vx: (Math.random() - 0.5) * 60, vy: -30 - Math.random() * 50, g: 160, life: 0.4 + Math.random() * 0.2, size: 3 + Math.random() * 3, color });
    }
  }
  splash(x, z) {
    const p = this.proj(x, z);
    for (let i = 0; i < 22; i++) {
      const a = Math.random() * Math.PI * 2;
      this.particles.push({ x: p.x, y: p.y, vx: Math.cos(a) * (40 + Math.random() * 90), vy: -60 - Math.random() * 120, g: 320, life: 0.6 + Math.random() * 0.3, size: 3 + Math.random() * 4, color: i % 3 ? '#63B3ED' : '#BEE3F8' });
    }
  }
  crashStars(x, z) {
    const p = this.proj(x, z);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      this.particles.push({ x: p.x, y: p.y - 10, vx: Math.cos(a) * 110, vy: Math.sin(a) * 80 - 40, g: 200, life: 0.55, size: 5, color: i % 2 ? '#F6E05E' : '#F56565', text: i % 4 === 0 ? '✦' : null });
    }
  }
  ring(x, z, color) {
    const p = this.proj(x, z);
    this.particles.push({ x: p.x, y: p.y, vx: 0, vy: 0, life: 0.5, size: 10, color, ring: true });
  }
  floatText(x, z, text, color) {
    const p = this.proj(x, z);
    this.particles.push({ x: p.x, y: p.y - 26, vx: 0, vy: -46, life: 0.8, size: 13, color, text });
  }
  fireworks() {
    for (let k = 0; k < 3; k++) {
      const cx = this.w * (0.25 + Math.random() * 0.5), cy = this.h * (0.15 + Math.random() * 0.25);
      const hue = ['#F6E05E', '#F687B3', '#9AE6B4', '#63B3ED', '#F6AD55'][k % 5];
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        this.particles.push({ x: cx, y: cy, vx: Math.cos(a) * (70 + Math.random() * 60), vy: Math.sin(a) * (70 + Math.random() * 60), g: 90, life: 0.8 + Math.random() * 0.3, size: 3.5, color: hue });
      }
    }
  }

  /* ---------------- HUD / toast ---------------- */
  updateHUD() {
    this.livesEl.innerHTML = '❤️ <b>'.concat('🐸'.repeat(Math.max(0, this.lives)) || '—', '</b>');
    this.runEl.innerHTML = `RUN <b>${this.run}</b> · 🏠 ${this.homes.map((h) => (h ? '🟢' : '⚪')).join('')}`;
    this.comboEl.innerHTML = `⚡ <b>${this.combo}/5</b>`;
  }
  toast(msg, tone = '', ms = 1400) {
    clearTimeout(this._toastT);
    this.toastEl.textContent = msg;
    this.toastEl.className = `fg-toast show ${tone}`;
    this._toastT = setTimeout(() => this.toastEl?.classList.remove('show'), ms);
  }

  /* ---------------- Projection ---------------- */
  proj(x, z) {
    const dz = Math.max(0.9, z - this.camZ);
    const s = this.FOCAL / dz;
    return { x: this.w / 2 + x * s + this.shakeX, y: this.HORIZON + this.CAM_H * s + this.shakeY, s };
  }

  /* ---------------- Render ---------------- */
  render() {
    const c = this.ctx;
    c.clearRect(0, 0, this.w, this.h);
    this.drawSky(c);
    this.drawGround(c);
    // depth-sorted renderables
    const items = [];
    for (const d of this.decor) items.push({ z: d.z, draw: () => this.drawDecor(c, d) });
    for (const lane of this.lanes) {
      for (const o of lane.objects) items.push({ z: lane.z, draw: () => this.drawObject(c, lane, o) });
    }
    if (this.state !== 'dead' || this.stateT < 0.25) items.push({ z: this.frog.z + 0.01, draw: () => this.drawFrog(c) });
    items.sort((a, b) => b.z - a.z);
    for (const it of items) it.draw();
    this.drawParticles(c);
  }

  drawSky(c) {
    const hz = this.HORIZON + this.CAM_H * (this.FOCAL / 40);
    const g = c.createLinearGradient(0, 0, 0, hz + 30);
    g.addColorStop(0, '#2A1B5E');
    g.addColorStop(0.45, '#553C9A');
    g.addColorStop(0.75, '#D53F8C');
    g.addColorStop(1, '#F6AD55');
    c.fillStyle = g;
    c.fillRect(0, 0, this.w, hz + 30);
    // stars
    for (const s of this.stars) {
      const a = 0.35 + 0.4 * Math.abs(Math.sin(this.time * 1.4 + s.p));
      c.fillStyle = `rgba(255,255,255,${a * (1 - s.y)})`;
      c.fillRect(s.x * this.w, s.y * hz, 2, 2);
    }
    // sun
    const sx = this.w * 0.72, sy = hz - 14, sr = Math.min(this.w, this.h) * 0.11;
    const sg = c.createRadialGradient(sx, sy, 2, sx, sy, sr * 2.4);
    sg.addColorStop(0, 'rgba(254,240,138,.95)');
    sg.addColorStop(0.4, 'rgba(246,173,85,.55)');
    sg.addColorStop(1, 'rgba(246,173,85,0)');
    c.fillStyle = sg;
    c.beginPath(); c.arc(sx, sy, sr * 2.4, 0, 7); c.fill();
    c.fillStyle = '#FEF08A';
    c.beginPath(); c.arc(sx, sy, sr, 0, 7); c.fill();
    c.fillStyle = 'rgba(213,63,140,.5)';
    for (let i = 0; i < 4; i++) c.fillRect(sx - sr, sy + sr * (0.15 + i * 0.24), sr * 2, 2.5);
    // hills
    c.fillStyle = '#3B2A6B';
    c.beginPath();
    c.moveTo(0, hz + 8);
    for (let x = 0; x <= this.w; x += 24) c.lineTo(x, hz + 8 - Math.abs(Math.sin(x * 0.013 + 2)) * 26);
    c.lineTo(this.w, hz + 30); c.lineTo(0, hz + 30); c.fill();
    c.fillStyle = '#2A1B4E';
    c.beginPath();
    c.moveTo(0, hz + 16);
    for (let x = 0; x <= this.w; x += 24) c.lineTo(x, hz + 16 - Math.abs(Math.sin(x * 0.02)) * 16);
    c.lineTo(this.w, hz + 34); c.lineTo(0, hz + 34); c.fill();
    // clouds
    c.fillStyle = 'rgba(255,246,229,.28)';
    for (const cl of this.clouds) {
      const cx = (cl.x - 0.1) * this.w, cy = cl.y * hz, s = cl.s * 18;
      c.beginPath();
      c.ellipse(cx, cy, s * 1.6, s * 0.6, 0, 0, 7);
      c.ellipse(cx + s, cy - s * 0.3, s, s * 0.5, 0, 0, 7);
      c.fill();
    }
  }

  stripQuad(c, z, half, fill) {
    const a = this.proj(-half, z + 0.5), b = this.proj(half, z + 0.5);
    const d = this.proj(-half, z - 0.5), e = this.proj(half, z - 0.5);
    c.fillStyle = fill;
    c.beginPath();
    c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.lineTo(e.x, e.y); c.lineTo(d.x, d.y);
    c.closePath(); c.fill();
    return { a, b, d, e };
  }

  drawGround(c) {
    // far grass backdrop below horizon
    const far = this.proj(0, 12);
    c.fillStyle = '#276749';
    c.fillRect(0, far.y - 2, this.w, this.h - far.y + 2);
    for (let z = 11; z >= -1; z--) {
      const lane = this.lanes[clamp(z, 0, 10)];
      const half = ROAD_HALF + 1.9;
      if (z === 11 || z === -1 || lane.type === 'safe' || lane.type === 'goal') {
        this.stripQuad(c, z, half, z % 2 ? '#38A169' : '#48BB78');
      } else if (lane.type === 'road') {
        this.stripQuad(c, z, ROAD_HALF + 0.35, '#4A5568');
        this.stripQuad(c, z, ROAD_HALF, z % 2 ? '#3C4454' : '#414A5C');
        // dashed center line
        const p1 = this.proj(-ROAD_HALF, z + 0.5), p2 = this.proj(ROAD_HALF, z + 0.5);
        c.strokeStyle = 'rgba(246,224,94,.75)';
        c.lineWidth = Math.max(1.5, p1.s * 0.045);
        c.setLineDash([p1.s * 0.34, p1.s * 0.26]);
        c.beginPath(); c.moveTo(p1.x, p1.y); c.lineTo(p2.x, p2.y); c.stroke();
        c.setLineDash([]);
      } else if (lane.type === 'river') {
        const q = this.stripQuad(c, z, ROAD_HALF + 0.35, z % 2 ? '#2B6CB0' : '#2C5FA8');
        // animated wave highlights
        c.save();
        c.beginPath();
        c.moveTo(q.a.x, q.a.y); c.lineTo(q.b.x, q.b.y); c.lineTo(q.e.x, q.e.y); c.lineTo(q.d.x, q.d.y);
        c.closePath(); c.clip();
        c.strokeStyle = 'rgba(190,227,248,.4)';
        c.lineWidth = Math.max(1, q.a.s * 0.035);
        for (let i = 0; i < 3; i++) {
          const t = ((this.time * 0.35 + i * 0.33 + z * 0.17) % 1);
          const wx = lerp(q.a.x, q.b.x, t);
          const wy = lerp(q.a.y, q.e.y, 0.3 + i * 0.22);
          c.beginPath();
          c.moveTo(wx - q.a.s * 0.4, wy);
          c.quadraticCurveTo(wx, wy - q.a.s * 0.06, wx + q.a.s * 0.4, wy);
          c.stroke();
        }
        c.restore();
      }
    }
    // start & goal markings
    const st = this.proj(0, 0);
    c.fillStyle = 'rgba(255,253,247,.85)';
    c.font = `700 ${Math.max(9, st.s * 0.16)}px Fredoka, sans-serif`;
    c.textAlign = 'center';
    c.fillText('START', st.x, st.y + st.s * 0.1);
    // goal homes
    for (let i = 0; i < 3; i++) {
      const hx = (i - 1) * 2.4;
      const p = this.proj(hx, 10);
      const r = p.s * 0.42;
      c.fillStyle = '#276749';
      c.beginPath(); c.ellipse(p.x, p.y, r * 1.15, r * 0.5, 0, 0, 7); c.fill();
      c.fillStyle = this.homes[i] ? '#68D391' : '#48BB78';
      c.strokeStyle = INK; c.lineWidth = Math.max(1.5, p.s * 0.035);
      c.beginPath(); c.ellipse(p.x, p.y - r * 0.12, r, r * 0.42, 0, 0, 7); c.fill(); c.stroke();
      c.fillStyle = '#276749';
      c.beginPath(); c.moveTo(p.x, p.y - r * 0.12); c.lineTo(p.x + r, p.y - r * 0.3); c.lineTo(p.x + r, p.y + r * 0.05); c.closePath(); c.fill();
      if (this.homes[i]) {
        c.font = `${Math.max(10, r * 0.9)}px sans-serif`;
        c.fillText('🐸', p.x, p.y + r * 0.12);
        c.font = `${Math.max(9, r * 0.7)}px sans-serif`;
        c.fillText('🚩', p.x + r * 0.9, p.y - r * 0.5);
      }
    }
    const gl = this.proj(0, 10.6);
    c.fillStyle = 'rgba(254,240,138,.95)';
    c.font = `700 ${Math.max(9, gl.s * 0.2)}px Fredoka, sans-serif`;
    c.fillText('🏠 HOME', gl.x, gl.y);
  }

  drawDecor(c, d) {
    const p = this.proj(d.x, d.z);
    const s = p.s * d.h;
    c.fillStyle = 'rgba(0,0,0,.22)';
    c.beginPath(); c.ellipse(p.x, p.y, s * 0.3, s * 0.09, 0, 0, 7); c.fill();
    if (d.kind === 'tree') {
      c.fillStyle = '#7B4B2A';
      c.fillRect(p.x - s * 0.05, p.y - s * 0.3, s * 0.1, s * 0.3);
      c.fillStyle = d.hue; c.strokeStyle = INK; c.lineWidth = Math.max(1, s * 0.03);
      c.beginPath();
      c.moveTo(p.x, p.y - s * 0.95);
      c.lineTo(p.x + s * 0.3, p.y - s * 0.28);
      c.lineTo(p.x - s * 0.3, p.y - s * 0.28);
      c.closePath(); c.fill(); c.stroke();
    } else {
      c.fillStyle = d.hue; c.strokeStyle = INK; c.lineWidth = Math.max(1, s * 0.03);
      c.beginPath(); c.ellipse(p.x, p.y - s * 0.14, s * 0.26, s * 0.18, 0, 0, 7); c.fill(); c.stroke();
    }
  }

  box3d(c, x, z, len, h, top, side, front) {
    const p = this.proj(x, z);
    const w = len * p.s, hh = h * p.s;
    const x0 = p.x - w / 2, y0 = p.y - hh;
    c.fillStyle = 'rgba(0,0,0,.28)';
    c.beginPath(); c.ellipse(p.x, p.y + hh * 0.06, w * 0.55, hh * 0.22, 0, 0, 7); c.fill();
    c.strokeStyle = INK; c.lineWidth = Math.max(1.2, p.s * 0.035);
    c.fillStyle = side;
    c.fillRect(x0, y0 + hh * 0.28, w, hh * 0.72);
    c.strokeRect(x0, y0 + hh * 0.28, w, hh * 0.72);
    c.fillStyle = top;
    c.beginPath();
    c.moveTo(x0, y0 + hh * 0.28);
    c.lineTo(x0 + w * 0.08, y0);
    c.lineTo(x0 + w * 0.92, y0);
    c.lineTo(x0 + w, y0 + hh * 0.28);
    c.closePath(); c.fill(); c.stroke();
    c.fillStyle = front;
    c.fillRect(x0 + w * 0.06, y0 + hh * 0.34, w * 0.88, hh * 0.3);
    return { p, w, hh, x0, y0 };
  }

  drawObject(c, lane, o) {
    if (Math.abs(o.x) > EDGE + 1) return;
    if (o.kind === 'car' || o.kind === 'truck') {
      const h = o.kind === 'truck' ? 0.78 : 0.56;
      const { p, w, hh, x0, y0 } = this.box3d(c, o.x, lane.z, o.len, h, o.color, shade(o.color, -28), shade(o.color, -12));
      // windows
      c.fillStyle = '#BEE3F8';
      const ww = w * (o.kind === 'truck' ? 0.22 : 0.3);
      const wx = lane.dir > 0 ? x0 + w * 0.62 : x0 + w * 0.16;
      c.fillRect(wx, y0 + hh * 0.36, ww, hh * 0.24);
      c.strokeStyle = INK; c.lineWidth = Math.max(1, p.s * 0.025);
      c.strokeRect(wx, y0 + hh * 0.36, ww, hh * 0.24);
      if (o.kind === 'truck') {
        c.fillStyle = '#E2E8F0';
        c.fillRect(lane.dir > 0 ? x0 + w * 0.06 : x0 + w * 0.42, y0 + hh * 0.05, w * 0.52, hh * 0.24);
        c.strokeRect(lane.dir > 0 ? x0 + w * 0.06 : x0 + w * 0.42, y0 + hh * 0.05, w * 0.52, hh * 0.24);
      }
      // wheels
      c.fillStyle = '#1A202C';
      for (const fx of [0.2, 0.8]) {
        c.beginPath(); c.arc(x0 + w * fx, p.y, hh * 0.16, 0, 7); c.fill();
        c.fillStyle = '#718096';
        c.beginPath(); c.arc(x0 + w * fx, p.y, hh * 0.07, 0, 7); c.fill();
        c.fillStyle = '#1A202C';
      }
      // headlight
      c.fillStyle = '#FEF08A';
      const hx = lane.dir > 0 ? x0 + w - 3 : x0 + 3;
      c.beginPath(); c.arc(hx, y0 + hh * 0.55, Math.max(1.5, hh * 0.08), 0, 7); c.fill();
    } else if (o.kind === 'log') {
      const { p, w, hh, x0, y0 } = this.box3d(c, o.x, lane.z, o.len, 0.3, '#B7791F', '#8B5A2B', '#9C6B33');
      c.strokeStyle = 'rgba(66,32,6,.55)'; c.lineWidth = Math.max(1, p.s * 0.02);
      for (let i = 1; i < 4; i++) {
        c.beginPath();
        c.moveTo(x0 + w * (i / 4), y0 + hh * 0.32);
        c.lineTo(x0 + w * (i / 4) + w * 0.04, p.y - hh * 0.08);
        c.stroke();
      }
      c.fillStyle = '#D69E2E'; c.strokeStyle = INK;
      c.beginPath(); c.ellipse(lane.dir > 0 ? x0 + w : x0, y0 + hh * 0.62, hh * 0.3, hh * 0.36, 0, 0, 7); c.fill(); c.stroke();
    } else if (o.kind === 'croc') {
      const bob = Math.sin(this.time * 3 + o.wobble) * 0.02;
      const { p, w, hh, x0, y0 } = this.box3d(c, o.x, lane.z + bob, o.len, 0.3, '#48BB78', '#2F855A', '#38A169');
      // eyes
      const ex = lane.dir > 0 ? x0 + w * 0.86 : x0 + w * 0.14;
      c.fillStyle = '#F6E05E'; c.strokeStyle = INK; c.lineWidth = Math.max(1, p.s * 0.025);
      for (const dy of [-0.02, 0.1]) {
        c.beginPath(); c.arc(ex, y0 + hh * (0.1 + dy), hh * 0.16, 0, 7); c.fill(); c.stroke();
        c.fillStyle = '#C53030';
        c.beginPath(); c.arc(ex, y0 + hh * (0.1 + dy), hh * 0.07, 0, 7); c.fill();
        c.fillStyle = '#F6E05E';
      }
      // teeth
      c.fillStyle = '#FFFDF7';
      const tx = lane.dir > 0 ? x0 + w * 0.94 : x0 + w * 0.06;
      for (let i = 0; i < 3; i++) {
        c.beginPath();
        c.moveTo(tx - 4 + i * 4, y0 + hh * 0.5);
        c.lineTo(tx - 2 + i * 4, y0 + hh * 0.72);
        c.lineTo(tx + i * 4, y0 + hh * 0.5);
        c.closePath(); c.fill();
      }
      // back spikes
      c.fillStyle = '#276749';
      for (let i = 0; i < 4; i++) {
        const sx = x0 + w * (0.2 + i * 0.16);
        c.beginPath(); c.moveTo(sx, y0); c.lineTo(sx + w * 0.05, y0 - hh * 0.22); c.lineTo(sx + w * 0.1, y0); c.closePath(); c.fill();
      }
    } else if (o.kind === 'lily') {
      const p = this.proj(o.x, lane.z);
      const r = p.s * o.len * 0.5;
      c.fillStyle = 'rgba(0,0,0,.2)';
      c.beginPath(); c.ellipse(p.x, p.y + r * 0.1, r * 1.05, r * 0.4, 0, 0, 7); c.fill();
      c.fillStyle = '#68D391'; c.strokeStyle = INK; c.lineWidth = Math.max(1.2, p.s * 0.03);
      c.beginPath(); c.ellipse(p.x, p.y - r * 0.08, r, r * 0.42, 0, 0, 7); c.fill(); c.stroke();
      c.fillStyle = '#2B6CB0';
      c.beginPath(); c.moveTo(p.x, p.y - r * 0.08); c.lineTo(p.x + r, p.y - r * 0.28); c.lineTo(p.x + r, p.y + r * 0.08); c.closePath(); c.fill();
      c.fillStyle = '#F687B3';
      c.beginPath(); c.arc(p.x - r * 0.3, p.y - r * 0.22, r * 0.14, 0, 7); c.fill();
    }
  }

  drawFrog(c) {
    const f = this.frog;
    const lift = this.state === 'hop' ? Math.sin(Math.min(1, f.hopT) * Math.PI) * 0.5 : 0;
    const idle = this.state === 'play' ? Math.abs(Math.sin(this.time * 4)) * 0.03 : 0;
    const p = this.proj(f.x, f.z);
    const s = p.s;
    const r = s * 0.3;
    const bodyY = p.y - (0.32 + lift + idle) * s;
    const squash = this.state === 'hop' ? 1 + Math.sin(Math.min(1, f.hopT) * Math.PI) * 0.12 : 1;
    // shadow
    c.fillStyle = `rgba(0,0,0,${0.3 - lift * 0.25})`;
    c.beginPath(); c.ellipse(p.x, p.y, r * (1 - lift * 0.4), r * 0.32 * (1 - lift * 0.4), 0, 0, 7); c.fill();
    c.save();
    c.translate(p.x, bodyY);
    c.scale(1 / squash, squash);
    c.lineWidth = Math.max(1.4, s * 0.035);
    c.strokeStyle = INK;
    // legs
    c.fillStyle = '#38A169';
    for (const side of [-1, 1]) {
      c.beginPath(); c.ellipse(side * r * 0.85, r * 0.45, r * 0.42, r * 0.26, side * 0.5, 0, 7); c.fill(); c.stroke();
    }
    // body
    const bg = c.createRadialGradient(-r * 0.3, -r * 0.4, r * 0.2, 0, 0, r * 1.3);
    bg.addColorStop(0, '#9AE6B4');
    bg.addColorStop(1, '#48BB78');
    c.fillStyle = bg;
    c.beginPath(); c.ellipse(0, 0, r, r * 0.82, 0, 0, 7); c.fill(); c.stroke();
    // belly
    c.fillStyle = '#C6F6D5';
    c.beginPath(); c.ellipse(0, r * 0.3, r * 0.55, r * 0.38, 0, 0, 7); c.fill();
    // eyes
    const blink = f.blink > 3.2 ? 0.15 : 1;
    const ex = f.face * r * 0.12;
    for (const side of [-1, 1]) {
      const exx = side * r * 0.5 + ex, eyy = -r * 0.78;
      c.fillStyle = '#48BB78';
      c.beginPath(); c.arc(exx, eyy, r * 0.34, 0, 7); c.fill(); c.stroke();
      c.fillStyle = '#FFFDF7';
      c.beginPath(); c.ellipse(exx, eyy, r * 0.24, r * 0.24 * blink, 0, 0, 7); c.fill();
      c.fillStyle = '#1A202C';
      c.beginPath(); c.ellipse(exx + f.face * r * 0.06, eyy, r * 0.12, r * 0.12 * blink, 0, 0, 7); c.fill();
      c.fillStyle = '#FFF';
      c.beginPath(); c.arc(exx + r * 0.06, eyy - r * 0.08, r * 0.05, 0, 7); c.fill();
    }
    // smile + cheeks
    c.strokeStyle = INK; c.lineWidth = Math.max(1.2, s * 0.028);
    c.beginPath(); c.arc(ex * 0.5, -r * 0.12, r * 0.3, 0.25, Math.PI - 0.25); c.stroke();
    c.fillStyle = 'rgba(246,135,179,.6)';
    for (const side of [-1, 1]) {
      c.beginPath(); c.ellipse(side * r * 0.62, -r * 0.05, r * 0.16, r * 0.1, 0, 0, 7); c.fill();
    }
    c.restore();
  }

  drawParticles(c) {
    for (const p of this.particles) {
      const a = clamp(p.life / 0.5, 0, 1);
      if (p.ring) {
        c.strokeStyle = p.color;
        c.globalAlpha = a;
        c.lineWidth = 3;
        c.beginPath(); c.arc(p.x, p.y, p.size + (0.5 - p.life) * 120, 0, 7); c.stroke();
        c.globalAlpha = 1;
        continue;
      }
      if (p.text) {
        c.globalAlpha = a;
        c.fillStyle = p.color;
        c.font = `700 ${p.size}px Fredoka, sans-serif`;
        c.textAlign = 'center';
        c.strokeStyle = 'rgba(26,32,44,.8)';
        c.lineWidth = 3;
        c.strokeText(p.text, p.x, p.y);
        c.fillText(p.text, p.x, p.y);
        c.globalAlpha = 1;
        continue;
      }
      c.globalAlpha = a;
      c.fillStyle = p.color;
      c.beginPath(); c.arc(p.x, p.y, p.size, 0, 7); c.fill();
      c.globalAlpha = 1;
    }
  }

  destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    this.ro?.disconnect();
    window.removeEventListener('keydown', this.onKey);
    clearTimeout(this._toastT);
    this.sfx.close();
    this.particles.length = 0;
    this.container.innerHTML = '';
  }
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp((n >> 16) + amt, 0, 255);
  const g = clamp(((n >> 8) & 255) + amt, 0, 255);
  const b = clamp((n & 255) + amt, 0, 255);
  return `rgb(${r},${g},${b})`;
}