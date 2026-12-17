// ============================================================================
// BattleEgg Portal - WebAudio SFX Synth (tanpa file audio, semua terikat aksi)
// ============================================================================
const KEY = 'battleegg_sound_v1';
let enabled = localStorage.getItem(KEY) !== 'off';
let ctx = null;

function ac() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!ctx) ctx = new AC();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function tone({ f = 440, t = 0, d = 0.12, type = 'square', v = 0.14, slide = 0 } = {}) {
  const c = ac();
  if (!c || !enabled) return;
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
function noise({ t = 0, d = 0.15, v = 0.1, hp = 1000 } = {}) {
  const c = ac();
  if (!c || !enabled) return;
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
const SFX = {
  tap: () => tone({ f: 520, d: 0.06, type: 'triangle', v: 0.08 }),
  pop: () => { tone({ f: 660, d: 0.07, v: 0.13, slide: 320 }); noise({ d: 0.05, v: 0.05, hp: 1500 }); },
  bad: () => tone({ f: 180, d: 0.2, type: 'sawtooth', v: 0.12, slide: -90 }),
  jump: () => tone({ f: 380, d: 0.12, type: 'triangle', v: 0.13, slide: 260 }),
  splash: () => noise({ d: 0.25, v: 0.11, hp: 400 }),
  card: () => noise({ d: 0.06, v: 0.07, hp: 2000 }),
  coin: () => { tone({ f: 988, d: 0.08, v: 0.11 }); tone({ f: 1319, t: 0.07, d: 0.14, v: 0.11 }); },
  attack: () => tone({ f: 1200, d: 0.3, type: 'sawtooth', v: 0.09, slide: -900 }),
  freeze: () => { tone({ f: 1600, d: 0.25, type: 'triangle', v: 0.11, slide: -600 }); tone({ f: 2200, t: 0.05, d: 0.2, type: 'sine', v: 0.07, slide: -800 }); },
  smoke: () => noise({ d: 0.35, v: 0.1, hp: 300 }),
  shuffle: () => { tone({ f: 500, d: 0.14, type: 'sawtooth', v: 0.08, slide: 400 }); tone({ f: 900, t: 0.12, d: 0.14, type: 'sawtooth', v: 0.08, slide: -500 }); },
  win: () => { [523, 659, 784, 1047].forEach((f, i) => tone({ f, t: i * 0.11, d: 0.16, v: 0.13 })); tone({ f: 1319, t: 0.44, d: 0.3, v: 0.13 }); },
  lose: () => [392, 330, 262].forEach((f, i) => tone({ f, t: i * 0.14, d: 0.18, type: 'triangle', v: 0.12 })),
  evolve: () => [523, 659, 784, 988, 1319].forEach((f, i) => tone({ f, t: i * 0.08, d: 0.14, type: 'triangle', v: 0.12 })),
  buy: () => { tone({ f: 784, d: 0.08, v: 0.11 }); tone({ f: 1047, t: 0.07, d: 0.12, v: 0.11 }); },
  error: () => tone({ f: 140, d: 0.18, v: 0.11 }),
};
export function play(name) { try { SFX[name]?.(); } catch { /* audio optional */ } }
export function isSoundOn() { return enabled; }
export function setSound(on) {
  enabled = on;
  localStorage.setItem(KEY, on ? 'on' : 'off');
  syncButtons();
  if (on) play('tap');
}
function syncButtons() {
  document.querySelectorAll('.btn-sound').forEach((b) => {
    b.textContent = enabled ? '🔊' : '🔇';
    b.title = enabled ? 'Suara: ON (klik untuk mute)' : 'Suara: OFF (klik untuk nyalakan)';
    b.setAttribute('aria-pressed', String(enabled));
    b.classList.toggle('sound-off', !enabled);
  });
}
export function initSound() {
  document.querySelectorAll('.btn-sound').forEach((b) => b.addEventListener('click', () => setSound(!enabled)));
  document.addEventListener('pointerdown', () => ac(), { once: true });
  document.addEventListener('click', (e) => { if (e.target.closest('.cutout-btn')) play('tap'); }, true);
  syncButtons();
}