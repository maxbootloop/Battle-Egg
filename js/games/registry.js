// js/games/registry.js
// ============================================================================
// BattleEgg Portal - Game & Mode Registry
// Mendeklarasikan mode permainan dan game yang tersedia.
// app.js membaca registry ini untuk memilih pipeline (race vs turn_based).
// ============================================================================
import { BattleBalloonGame } from './balloon.js';
import { BattleMoleGame } from './mole.js';
import { BattleFrogGame } from './frog.js';
import { BattleBlackjackGame } from './blackjack.js';
import { BattlePokerGame } from './poker.js';

// ---------- Definisi Mode ----------
export const GAME_MODES = {
  race: {
    id: 'race',
    label: 'Race',
    minPlayers: 2, maxPlayers: 5,
    durationSec: 180,
    perTurnSec: null,
    progressModel: 'percent',
    sabotageEnabled: true,
    comboEnabled: true,
    winResolver: 'first_to_100',
    realtimeEvents: ['progress_update', 'player_attack', 'table_event', 'match_win'],
    ui: { raceTrack: true, turnIndicator: false, actionLog: false },
  },
  turn_based: {
    id: 'turn_based',
    label: 'Turn-Based',
    minPlayers: 2, maxPlayers: 5,
    durationSec: 300,
    perTurnSec: 30,
    progressModel: 'turn_count',
    sabotageEnabled: false,
    comboEnabled: false,
    winResolver: 'highest_score',
    realtimeEvents: ['turn_start', 'turn_end', 'table_event', 'match_win'],
    ui: { raceTrack: false, turnIndicator: true, actionLog: true },
  },
  // Reserved — belum dipakai, hanya deklarasi untuk roadmap
  social: {
    id: 'social',
    label: 'Social Deduction',
    minPlayers: 6, maxPlayers: 12,
    durationSec: 1200,
    perTurnSec: null,
    progressModel: 'phase_state',
    sabotageEnabled: false,
    comboEnabled: false,
    winResolver: 'faction_victory',
    realtimeEvents: ['phase_change', 'role_action', 'vote', 'match_win'],
    ui: { raceTrack: false, turnIndicator: true, actionLog: true, chat: true },
  },
};

// ---------- Registry Game ----------
// mode: harus cocok dengan GAME_MODES.
// title: judul yang tampil di arena.
// comboTarget: dipakai race mode saja.
// turnSec: opsional, override per-giliran.
// status: 'active' | 'planned' | 'disabled'.
export const GAME_REGISTRY = new Map([
  ['balloon', {
    cls: BattleBalloonGame,
    mode: 'race',
    title: '🎈 Adu Pecah Balon',
    comboTarget: 5,
    status: 'active',
  }],
  ['mole', {
    cls: BattleMoleGame,
    mode: 'race',
    title: '🔨 Whack-a-Mole',
    comboTarget: 4,
    status: 'active',
  }],
  ['frog', {
    cls: BattleFrogGame,
    mode: 'race',
    title: '🐸 Frog Jump Race',
    comboTarget: 5,
    status: 'active',
  }],
  ['blackjack', {
    cls: BattleBlackjackGame,
    mode: 'turn_based',
    title: '♠️ Speed Blackjack',
    turnSec: 30,
    status: 'active',
  }],
  ['poker', {
    cls: BattlePokerGame,
    mode: 'turn_based',
    title: '🃏 Speed Video Poker',
    turnSec: 30,
    status: 'active',
  }],

  // --- roadmap (class belum ada) ---
  ['snakes', {
    cls: null,
    mode: 'turn_based',
    title: '🐍 Ular Tangga',
    status: 'planned',
  }],
  ['domino', {
    cls: null,
    mode: 'turn_based',
    title: '🁫 Domino',
    status: 'planned',
  }],
  ['werewolf', {
    cls: null,
    mode: 'social',
    title: '🐺 Werewolf',
    status: 'planned',
  }],
]);

/**
 * Ambil metadata lengkap untuk sebuah game.
 * Mengembalikan null jika tidak terdaftar.
 */
export function getGameMeta(gameType) {
  const entry = GAME_REGISTRY.get(gameType);
  if (!entry) return null;
  const mode = GAME_MODES[entry.mode] || GAME_MODES.race;
  return { ...entry, modeConfig: mode };
}

/**
 * Daftar game aktif untuk UI (lobby / pilihan game).
 */
export function listActiveGames() {
  return [...GAME_REGISTRY.entries()]
    .filter(([, v]) => v.status === 'active' && v.cls)
    .map(([id, v]) => ({ id, ...v }));
}

/**
 * Apakah class game mendukung turn-based?
 * Class wajib punya `static supportsTurnBased = true` untuk dipakai
 * dalam pipeline turn_based. Jika belum, app.js fallback ke race.
 */
export function gameSupportsTurnBased(gameType) {
  const entry = GAME_REGISTRY.get(gameType);
  return Boolean(entry?.cls?.supportsTurnBased);
}