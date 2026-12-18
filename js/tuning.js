// js/tuning.js
// ============================================================================
// BattleEgg Portal - Tuning Sheet (satu sumber angka + copy gameplay).
// ============================================================================

export const BOT_PACING = {
  easy:   { finishSec: 80, variance: 0.12, attackCooldownMs: 8000 },
  normal: { finishSec: 55, variance: 0.12, attackCooldownMs: 7000 },
  hard:   { finishSec: 40, variance: 0.10, attackCooldownMs: 6000 },
};

export const PLAYER_STUN_IMMUNITY_MS = 2000;
export const PROGRESS_BROADCAST_MS = 220;

export const FX = {
  freeze:  { label: '❄️ BEKU', lockMs: 1500, progressDelta: 0,  wipeable: false,
    desc: 'Membekukan papan lawan 1,5 detik. Tidak bisa dilawan.' },
  smoke:   { label: '💨 ASAP', lockMs: 2500, progressDelta: 0,  wipeable: true,
    desc: 'Menutupi papan 2,5 detik. Lawan bisa mengusap asap untuk mempercepat.' },
  shuffle: { label: '🌀 ACAK', lockMs: 800,  progressDelta: -4, wipeable: false,
    desc: 'Mengacak papan lawan 0,8 detik dan mengurangi progres 4%.' },
};

export const GAME_TUNING = {
  balloon: {
    gain: 4, bomb: -6,
    diffs: [
      { label: 'Santai', spawnMs: 900, speedMul: 0.8,  bomb: 0.10 },
      { label: 'Normal', spawnMs: 760, speedMul: 1.0,  bomb: 0.14 },
      { label: 'Gila',   spawnMs: 560, speedMul: 1.25, bomb: 0.18 },
    ],
  },
  mole: {
    gain: 3, gold: 8, hedgehog: -6,
    diffs: [
      { label: 'Santai', spawnMs: 980, stay: 1.5,  double: 0.08 },
      { label: 'Normal', spawnMs: 820, stay: 1.25, double: 0.15 },
      { label: 'Gila',   spawnMs: 640, stay: 1.0,  double: 0.30 },
    ],
  },
  poker: {
    roundSeconds: 10,
    gains: { strong: 55, trips: 35, twoPair: 22, onePair: 12 },
  },
  blackjack: { win: 18, blackjack: 30, push: 6 },
  frog: { goalsToWin: 2, goalValue: 45, runSeconds: 32 },
};