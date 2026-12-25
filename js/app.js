// js/app.js
// ============================================================================
// BattleEgg Portal - Application Controller.
//
// Perubahan terbaru:
//  - Mendukung dua mode permainan: race (balloon, mole, frog) dan turn_based
//    (blackjack, poker). Mode dideklarasikan di js/games/registry.js.
//  - Turn-based memakai TurnManager untuk urutan giliran, timer per-giliran,
//    dan resolusi pemenang berdasarkan skor tertinggi.
//  - Feature detection: jika game ditandai turn_based tapi class-nya belum
//    punya `static supportsTurnBased = true`, app.js fallback ke race.
//  - FIX: keluar dari arena tidak melakukan refreshProfile buta (bug koin 255).
// ============================================================================
import { initAuth, isTelegramMiniApp, loginWithGoogle, loginAsGuest, logout, getCurrentProfile, updateProfileStats, retryConnection, startOfflinePractice, isOfflinePractice, refreshProfile } from './auth.js';
import * as CFG from './config.js';
import { getEvolutionInfo } from './egg.js';
import { triggerAttackVFX } from './assets/vfx.js';
import { initLobby, broadcastArenaEvent, leaveRoom, ensureLobbySocial } from './lobby.js';
import { processMatchCompletion } from './progression.js';
import { initServerStatus, refreshServerChips, notify, openServerPanel } from './server-status.js';
import { initTelegram, haptic, setBackButton, setClosingConfirmation } from './telegram.js';
import { BOT_PACING, PLAYER_STUN_IMMUNITY_MS, PROGRESS_BROADCAST_MS, FX } from './tuning.js';
import { placeBet, forfeitBet, claimBailout } from './economy.js';
import { myEgg, racerEgg, eggSVG } from './pet.js';
import { getGameMeta, GAME_MODES, gameSupportsTurnBased } from './games/registry.js';
import { TurnManager } from './turn-manager.js';

const RT = (typeof window !== 'undefined' && window.BATTLEEGG_RUNTIME) || {};
const EGG_SKINS = CFG.EGG_SKINS || RT.eggSkins || { classic: { shell: '#FFFDF7', accent: '#FF8A65' } };
const BET_TIERS = CFG.BET_TIERS || RT.betTiers;
const EVOLUTION_STAGES = CFG.EVOLUTION_STAGES || RT.evolutionStages;
const FEATURES = CFG.FEATURES || RT.features || { googleLogin: false };
const boot = window.BattleEggBoot || { ready() {}, fail() {}, stage() {} };
const pct = (v) => Math.round(Number(v) || 0);

const viewAuth = document.getElementById('view-auth');
const viewLobby = document.getElementById('view-lobby');
const viewArena = document.getElementById('view-arena');
const authConnecting = document.getElementById('auth-connecting');
const authReady = document.getElementById('auth-ready');
const authError = document.getElementById('auth-error');

let currentMatch = null;
let activeGameInstance = null;
let botTimer = null;
let matchClockTimer = null;
let turnManager = null;         // aktif hanya untuk mode turn_based
let matchMode = 'race';         // 'race' | 'turn_based'
let remainingSeconds = 180;
let matchStartTime = 0;
let fitRaf = null;
let lastProgressBroadcast = 0;
let botAttackCooldownUntil = 0;
let playerImmuneUntil = 0;

const setText = (id, t) => { const el = document.getElementById(id); if (el) el.textContent = t; };

// ---------- Auth UI ----------
function setAuthState(state, info = {}) {
  authConnecting?.classList.toggle('hidden', state !== 'connecting');
  authReady?.classList.toggle('hidden', state !== 'ready');
  authError?.classList.toggle('hidden', state !== 'error');
  if (state === 'error') {
    setText('auth-error-title', '⛔ ' + (info.title || 'Server belum terjangkau'));
    setText('auth-error-msg', info.detail || 'Server tidak merespons.');
    setText('auth-error-advice', info.advice || 'Tekan Coba Lagi atau buka Diagnosis Jaringan.');
  }
}

// ---------- Layout / viewport ----------
function fitArena() {
  if (!viewArena || viewArena.classList.contains('hidden')) return;
  const tg = window.Telegram?.WebApp;
  const vh = Math.round(tg?.viewportStableHeight || window.innerHeight);
  viewArena.style.setProperty('--arena-vh', `${Math.max(320, vh)}px`);
}
function scheduleFit() {
  if (fitRaf) cancelAnimationFrame(fitRaf);
  fitRaf = requestAnimationFrame(() => { fitRaf = null; fitArena(); });
}
window.addEventListener('resize', scheduleFit);
window.addEventListener('orientationchange', scheduleFit);
try {
  window.Telegram?.WebApp?.onEvent?.('viewportChanged', scheduleFit);
  window.Telegram?.WebApp?.onEvent?.('fullscreenChanged', scheduleFit);
} catch { }

// ---------- Sound ----------
function syncSoundButtons() {
  const m = Boolean(window.BattleEggAudio?.isMuted());
  document.querySelectorAll('.btn-sound').forEach((b) => {
    b.textContent = m ? '🔇' : '🔊';
    b.title = m ? 'Suara mati — klik untuk nyalakan' : 'Suara aktif — klik untuk matikan';
    b.setAttribute('aria-pressed', String(m));
    b.classList.toggle('sound-off', m);
  });
}
function bindSoundButtons() {
  document.querySelectorAll('.btn-sound').forEach((b) => {
    if (b.dataset.bound) return;
    b.dataset.bound = '1';
    b.addEventListener('click', () => {
      window.BattleEggAudio?.toggle();
      syncSoundButtons();
      if (!window.BattleEggAudio?.isMuted()) haptic('select');
    });
  });
  window.addEventListener('battleegg:audio', syncSoundButtons);
  syncSoundButtons();
}

// ---------- Offline gating ----------
function applyOfflineGating() {
  const off = isOfflinePractice();
  ['btn-create-room', 'btn-join-room', 'input-room-code', 'btn-start-match'].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.disabled = off;
    el.classList.toggle('opacity-50', off);
    el.classList.toggle('cursor-not-allowed', off);
    el.title = off ? 'Room multiplayer butuh server.' : '';
  });
  document.getElementById('lobby-offline-badge')?.classList.toggle('hidden', !off);
}

// ---------- Bootstrap ----------
async function bootstrap() {
  boot.stage('Menyiapkan tampilan…');
  initTelegram();
  bindSoundButtons();
  try { document.fonts?.load('600 16px Fredoka'); document.fonts?.load('800 12px Nunito'); } catch { }
  try { initServerStatus(); } catch (e) { console.warn('Server status gagal:', e); }

  const hero = document.getElementById('auth-hero-egg');
  if (hero) { hero.innerHTML = eggSVG(2, 'classic', 'classic'); hero.classList.add('egg-anim-idle'); }
  const dA = document.getElementById('auth-deco-a'); const dB = document.getElementById('auth-deco-b');
  if (dA) dA.innerHTML = eggSVG(1, 'classic', 'classic');
  if (dB) dB.innerHTML = eggSVG(5, 'golden_shell', 'classic');
  const badge = document.getElementById('auth-platform-badge');
  if (badge) {
    badge.textContent = isTelegramMiniApp() ? '✈️ Telegram Mini App — masuk otomatis' : '🌐 Web Browser — pengujian Guest';
    badge.className = 'chip ' + (isTelegramMiniApp() ? 'bg-sky-200' : 'bg-amber-100');
  }
  const g = document.getElementById('btn-login-google'); if (g && !FEATURES.googleLogin) g.classList.add('hidden');
  const gb = document.getElementById('btn-login-guest'); if (gb && isTelegramMiniApp()) gb.classList.add('hidden');

  renderEvolutionGuide();
  bindAuthEvents();

  boot.stage('Memuat toko kosmetik…');
  try {
    const mod = await import('./shop.js');
    mod.initShop(refreshLobbyProfile);
  } catch (e) {
    console.warn('shop.js tidak tersedia:', e);
    const msg = () => notify('🛍️ Toko belum tersedia pada build ini.', 'gold');
    ['btn-open-shop', 'btn-topup', 'btn-shop-topup'].forEach((id) => document.getElementById(id)?.addEventListener('click', msg));
  }

  try {
    initLobby({ onMatchStart: startMatch, onRealtimeEvent: handleRealtimeEvent });
  } catch (e) { console.warn('Lobby gagal diinisialisasi:', e); }

  document.getElementById('btn-arena-exit')?.addEventListener('click', exitArenaToLobby);
  document.getElementById('arena-board-container')?.addEventListener('pointerdown', () => haptic('light'));

  document.getElementById('btn-claim-coins')?.addEventListener('click', async () => {
    const r = await claimBailout();
    if (r.ok) { haptic('success'); notify('🎁 +100 Koin bantuan masuk!', 'gold'); }
    else if (r.reason === 'cooldown') { haptic('warning'); notify('⏳ Bantuan masih cooldown. Coba lagi nanti.', 'gold'); }
    else { haptic('warning'); notify('Bantuan hanya saat koin < 50.', 'gold'); }
    refreshLobbyProfile();
  });

  window.addEventListener('battleegg:reconnected', () => {
    if (getCurrentProfile()) showLobby(); else { setAuthState('ready'); showView('auth'); }
  });
  window.addEventListener('battleegg:offline', () => { showLobby(); });

  boot.stage('Menghubungkan ke server…');
  setAuthState('connecting');
  try {
    const p = await initAuth();
    if (p) { haptic('success'); showLobby(); } else { setAuthState('ready'); showView('auth'); }
  } catch (e) {
    setAuthState('error', { title: e?.title, detail: e?.message, advice: e?.hint });
    showView('auth');
    haptic('error');
  }
  refreshServerChips();
  bindSoundButtons();
}

// ---------- Evolution guide ----------
function renderEvolutionGuide() {
  const guide = document.getElementById('evolution-guide-stages');
  if (!guide || !EVOLUTION_STAGES) return;
  guide.innerHTML = EVOLUTION_STAGES.map((s, i) => `
    <div class="flex flex-col items-center gap-1 pop-in" style="animation-delay:${i * 70}ms">
      <div class="w-14 h-14 sm:w-16 sm:h-16 egg-anim-idle">${eggSVG(s.stage, 'classic', 'classic')}</div>
      <div class="text-[10px] font-extrabold text-center leading-tight">Stage ${s.stage}<br>${s.name}</div>
      <div class="text-[9px] font-bold text-slate-500">${s.minCoins.toLocaleString('id-ID')}${s.maxCoins === Infinity ? '+' : '–' + s.maxCoins.toLocaleString('id-ID')} 🪙</div>
    </div>`).join('');
}

// ---------- Auth events ----------
function bindAuthEvents() {
  const sm = document.getElementById('auth-status-msg');
  document.getElementById('btn-login-google')?.addEventListener('click', async () => {
    try { if (sm) sm.textContent = 'Menghubungkan ke Google...'; await loginWithGoogle(); }
    catch (e) { if (sm) sm.textContent = e.message; haptic('error'); }
  });
  document.getElementById('btn-login-guest')?.addEventListener('click', async () => {
    const b = document.getElementById('btn-login-guest');
    if (b) { b.disabled = true; b.textContent = '⏳ Menyiapkan…'; }
    if (sm) sm.textContent = 'Membuat akun Guest di server...';
    try { await loginAsGuest(); haptic('success'); showLobby(); }
    catch (e) { setAuthState('error', { title: e?.title, detail: e?.message, advice: e?.hint }); haptic('error'); }
    finally { if (b) { b.disabled = false; b.textContent = '🐣 Main sebagai Guest'; } }
  });
  document.getElementById('btn-auth-retry')?.addEventListener('click', async () => {
    setAuthState('connecting');
    try { const p = await retryConnection(); if (p) { haptic('success'); showLobby(); } else setAuthState('ready'); }
    catch (e) { setAuthState('error', { title: e?.title, detail: e?.message, advice: e?.hint }); haptic('error'); }
    refreshServerChips();
  });
  document.getElementById('btn-auth-diagnose')?.addEventListener('click', () => { haptic('select'); openServerPanel(true); });
  document.getElementById('btn-offline-practice')?.addEventListener('click', () => {
    startOfflinePractice(); haptic('select'); showLobby();
    notify('🎮 Latihan Offline aktif. Progres tidak disimpan ke server.', 'gold');
  });
  document.getElementById('btn-logout')?.addEventListener('click', async () => {
    await logout(); setAuthState('ready'); showView('auth'); refreshServerChips();
  });
}

// ---------- View switching ----------
function showView(name) {
  viewAuth?.classList.toggle('hidden', name !== 'auth');
  viewLobby?.classList.toggle('hidden', name !== 'lobby');
  viewArena?.classList.toggle('hidden', name !== 'arena');
  document.documentElement.classList.toggle('in-arena', name === 'arena');
  document.body.classList.toggle('in-arena', name === 'arena');
  setBackButton(name === 'arena', exitArenaToLobby);
  bindSoundButtons();
  if (name === 'arena') scheduleFit();
  window.scrollTo({ top: 0 });
}
function showLobby() {
  refreshLobbyProfile(); showView('lobby'); refreshServerChips(); applyOfflineGating();
  try { ensureLobbySocial(); } catch (e) { console.warn('Social lobby gagal:', e); }
}
function refreshLobbyProfile() {
  const p = getCurrentProfile(); if (!p) return;
  const coins = p.coins ?? 250; const evo = getEvolutionInfo(coins);
  setText('lobby-username', p.username); setText('lobby-coins', coins.toLocaleString('id-ID')); setText('lobby-gems', String(p.gems));
  setText('lobby-stage-badge', `Stage ${evo.stage}`); setText('lobby-stage-name', evo.name);
  setText('lobby-coins-bar-text', evo.nextCoins === 'MAX' ? `${coins.toLocaleString('id-ID')} 🪙 (MAX)` : `${coins.toLocaleString('id-ID')} / ${evo.nextCoins.toLocaleString('id-ID')} 🪙`);
  const bar = document.getElementById('lobby-exp-bar'); if (bar) bar.style.width = `${evo.progressPct}%`;
  document.getElementById('lobby-shield-badge')?.classList.toggle('hidden', !p.shield_active);
  document.getElementById('btn-claim-coins')?.classList.toggle('hidden', coins >= 50);
  const av = document.getElementById('lobby-egg-avatar');
  if (av) { av.className = 'w-14 h-14 shrink-0 egg-anim-idle'; av.innerHTML = myEgg(evo.stage); }
  applyOfflineGating();
}

// ---------- Arena UI ----------
function updateClockBadge() {
  const m = String(Math.floor(Math.max(0, remainingSeconds) / 60)).padStart(2, '0');
  const s = String(Math.max(0, remainingSeconds) % 60).padStart(2, '0');
  const el = document.getElementById('arena-timer-badge');
  if (el) {
    el.textContent = `⏱️ ${m}:${s}`;
    el.classList.toggle('timer-danger', remainingSeconds <= 30);
  }
}
function updateTurnIndicator(playerId, remainingSec) {
  const el = document.getElementById('arena-turn-indicator');
  if (!el) return;
  const profile = getCurrentProfile();
  const p = currentMatch?.players.find((r) => r.id === playerId);
  const isMe = playerId === profile?.id;
  el.classList.toggle('hidden', !playerId);
  if (!playerId) return;
  const name = p?.username || 'Pemain';
  el.innerHTML = `<span class="turn-name">${isMe ? '👑 Giliranmu' : `⏳ ${name}`}</span>` +
    `<span class="turn-timer" id="arena-turn-timer">${remainingSec}s</span>`;
}
function updateTurnTimerBadge(sec) {
  const el = document.getElementById('arena-turn-timer');
  if (el) { el.textContent = `${Math.max(0, sec)}s`; el.classList.toggle('turn-danger', sec <= 5); }
}
function setArenaModeUI(modeId) {
  const raceUI = document.getElementById('race-track-layer');
  const turnUI = document.getElementById('arena-turn-indicator');
  const actionLog = document.getElementById('arena-action-log');
  const meta = GAME_MODES[modeId] || GAME_MODES.race;
  raceUI?.classList.toggle('hidden', !meta.ui.raceTrack);
  turnUI?.classList.toggle('hidden', !meta.ui.turnIndicator);
  actionLog?.classList.toggle('hidden', !meta.ui.actionLog);
}

// ---------- Match: entry ----------
async function startMatch(matchConfig) {
  stopMatchTimers();
  const meta = getGameMeta(matchConfig.gameType);
  if (!meta || !meta.cls) {
    notify('🎮 Game belum tersedia.', 'bad');
    exitArenaToLobby();
    return;
  }

  const modeId = meta.modeConfig?.id || 'race';
  const useTurnBased = modeId === 'turn_based' && gameSupportsTurnBased(matchConfig.gameType);
  if (modeId === 'turn_based' && !useTurnBased) {
    console.warn(`[app] ${matchConfig.gameType} ditandai turn_based tapi class belum mendukung — fallback ke race.`);
  }
  matchMode = useTurnBased ? 'turn_based' : 'race';

  const matchKey = matchConfig.roomId ? `room:${matchConfig.roomId}` : `bot:${matchConfig.seed}`;
  currentMatch = { ...matchConfig, matchKey, finished: false, modeId: matchMode };
  remainingSeconds = meta.modeConfig?.durationSec || 180;
  matchStartTime = Date.now();
  lastProgressBroadcast = 0;
  botAttackCooldownUntil = 0;
  playerImmuneUntil = 0;

  showView('arena');
  setClosingConfirmation(true);
  setArenaModeUI(matchMode);

  const bet = matchConfig.betAmount || 50;
  const esc = await placeBet(matchKey, bet);
  if (!esc.ok) { notify('🪙 Koin tidak cukup untuk meja ini.', 'bad'); exitArenaToLobby(); return; }
  refreshLobbyProfile();

  const tier = BET_TIERS[matchConfig.botDifficulty || 'easy'] || BET_TIERS.easy;
  setText('arena-game-title', meta.title);
  setText('arena-seed-badge', `Bet: ${bet} 🪙 · ${tier.label}`);
  if (matchMode === 'race') setText('arena-combo-badge', `Combo: 0/${meta.comboTarget || 5}`);
  else setText('arena-combo-badge', '');

  const mc = document.getElementById('arena-main-card');
  mc?.classList.remove('board-locked');
  mc?.querySelectorAll('.vfx-overlay').forEach((el) => el.remove());

  updateClockBadge();
  if (matchMode === 'race') { renderRaceTrack(); renderOpponentsStrip(); }
  else { renderOpponentsStrip(); }
  scheduleFit();

  const profile = getCurrentProfile();
  const boardEl = document.getElementById('arena-board-container');

  if (matchMode === 'turn_based') {
    startTurnBasedMatch({ meta, boardEl, profile, bet });
  } else {
    startRaceMatch({ meta, boardEl, profile, bet });
  }
}

// ---------- Race pipeline (existing) ----------
function startRaceMatch({ meta, boardEl, profile, bet }) {
  let lastPct = 0;
  activeGameInstance = new meta.cls(boardEl, {
    seed: currentMatch.seed,
    cardBack: profile?.equipped_card_back || 'classic',
    players: currentMatch.players,
    meId: profile.id,
    isBotMatch: Boolean(currentMatch.isBotMatch),
    isRace: true,
    mode: currentMatch.mode,
    betAmount: bet,
    onProgress: (p) => {
      if (p > lastPct) haptic('light');
      else if (p < lastPct) haptic('warning');
      lastPct = p;
      updatePlayerProgress(profile.id, p);
      broadcastProgress(p);
    },
    onCombo: (c, t) => setText('arena-combo-badge', `Combo: ${c}/${t}`),
    onComboAttack: () => { haptic('heavy'); triggerOutgoingSabotage(); },
    onWin: () => finishMatch(profile.id),
    onEmote: (p) => broadcastArenaEvent('table_event', { type: 'emote', ...p }),
    onGift: (p) => broadcastArenaEvent('table_event', { type: 'gift', ...p }),
  });
  startMatchClock();
  if (currentMatch.isBotMatch || currentMatch.players.some((p) => p.isBot)) startBotSimulation();
  scheduleFit();
}

// ---------- Turn-based pipeline (baru) ----------
function startTurnBasedMatch({ meta, boardEl, profile, bet }) {
  const modeCfg = meta.modeConfig;
  const turnSec = meta.turnSec || modeCfg.perTurnSec || 30;
  const totalSec = modeCfg.durationSec || 300;

  // Game class — opts sama seperti race, plus onTurnEnd.
  activeGameInstance = new meta.cls(boardEl, {
    seed: currentMatch.seed,
    cardBack: profile?.equipped_card_back || 'classic',
    players: currentMatch.players,
    meId: profile.id,
    isBotMatch: Boolean(currentMatch.isBotMatch),
    isRace: false,
    mode: currentMatch.mode,
    betAmount: bet,
    onTurnEnd: (payload) => {
      // payload = { playerId, score, action }
      const { playerId, score, action } = payload || {};
      if (!playerId) return;
      // Terapkan lokal
      turnManager?.endTurn(playerId, { score, action });
      // Sinkron ke client lain (jika bukan bot — bot dikelola lokal)
      const isBot = currentMatch.players.find((p) => p.id === playerId)?.isBot;
      if (!isBot) {
        broadcastArenaEvent('turn_end', { playerId, score, action });
      }
    },
    onEmote: (p) => broadcastArenaEvent('table_event', { type: 'emote', ...p }),
    onGift: (p) => broadcastArenaEvent('table_event', { type: 'gift', ...p }),
  });

  // TurnManager
  turnManager = new TurnManager({
    players: currentMatch.players,
    turnSec,
    totalSec,
    onTurnStart: (playerId, remain) => {
      updateTurnIndicator(playerId, remain);
      // Beri tahu game class supaya ia menampilkan giliran pemain ini
      try { activeGameInstance?.startTurn?.(playerId); } catch (e) { console.error('[turn] startTurn error:', e); }
    },
    onTurnEnd: (playerId, { score, action }) => {
      updateTurnIndicator(null, 0);
      try { activeGameInstance?.syncPlayers?.(turnManager.getState().players); } catch { }
    },
    onTick: ({ type, remaining }) => {
      if (type === 'turn') updateTurnTimerBadge(remaining);
      else if (type === 'total') { remainingSeconds = remaining; updateClockBadge(); }
    },
    onTimeout: (playerId) => {
      try { activeGameInstance?.handleTimeout?.(playerId); }
      catch (e) { console.warn('[turn] timeout handler error:', e); }
      // Pastikan giliran berakhir meski game tidak memanggil onTurnEnd
      turnManager?.endTurn(playerId, { score: 0, action: 'timeout' });
    },
    onMatchEnd: (winnerId, { scores, reason }) => {
      if (currentMatch?.finished) return;
      // Broadcast kemenangan — hanya jika bukan bot match (agar tidak double)
      if (!currentMatch.isBotMatch) broadcastArenaEvent('match_win', { winnerId, scores, reason });
      finishMatch(winnerId);
    },
  });

  turnManager.start();
  scheduleFit();
}

// ---------- Race-specific helpers ----------
function startMatchClock() {
  matchClockTimer = setInterval(() => {
    if (!currentMatch || currentMatch.finished) return;
    remainingSeconds -= 1;
    updateClockBadge();
    if (remainingSeconds <= 0) {
      const l = [...currentMatch.players].sort((a, b) => b.progress - a.progress)[0];
      finishMatch(l?.id);
    }
  }, 1000);
}
function updatePlayerProgress(uid, p) {
  if (!currentMatch) return;
  const pl = currentMatch.players.find((r) => r.id === uid);
  if (pl) { pl.progress = Math.min(100, Math.max(0, pct(p))); renderRaceTrack(); renderOpponentsStrip(); }
}
function renderRaceTrack() {
  const layer = document.getElementById('race-runners-layer');
  const track = document.getElementById('race-track');
  if (!layer || !track || !currentMatch) return;
  const players = currentMatch.players; const profile = getCurrentProfile(); const n = players.length;
  const topFor = (i) => (n === 1 ? 50 : i % 2 === 0 ? 32 : 68);
  const maxP = Math.max(...players.map((p) => p.progress || 0));
  const sig = players.map((p) => p.id).join('|');
  if (layer.dataset.sig !== sig) {
    layer.dataset.sig = sig;
    layer.innerHTML = players.map((p, i) => {
      const mine = p.id === profile?.id;
      return `<div class="race-runner" data-rid="${p.id}" style="left:4%;top:${topFor(i)}%;z-index:${mine ? 8 : 5}"><span class="race-crown hidden" data-crown>👑</span><div class="egg-anim-idle drop-shadow">${racerEgg(p)}</div><span class="font-extrabold ${mine ? 'bg-amber-300' : 'bg-white/90'} rounded border border-slate-800 leading-tight truncate">${p.username}</span></div>`;
    }).join('');
  }
  players.forEach((p, i) => {
    const el = layer.querySelector(`[data-rid="${p.id}"]`); if (!el) return;
    el.style.left = `${4 + ((p.progress || 0) / 100) * 90}%`;
    el.style.top = `${topFor(i)}%`;
    el.querySelector('[data-crown]').classList.toggle('hidden', !(p.progress > 0 && p.progress === maxP));
  });
}
function renderOpponentsStrip() {
  const strip = document.getElementById('arena-opponents-strip');
  const profile = getCurrentProfile();
  if (!strip || !currentMatch || !profile) return;
  const others = currentMatch.players.filter((p) => p.id !== profile.id);
  const sig = others.map((p) => p.id).join('|');
  if (strip.dataset.sig !== sig) {
    strip.dataset.sig = sig;
    strip.innerHTML = others.map((o) => {
      const bar = o.team === 'red' ? 'bg-rose-400' : o.team === 'blue' ? 'bg-sky-400' : 'bg-amber-400';
      const tc = o.team === 'red' ? '<span class="chip !text-[8px] !px-1 bg-rose-200">MERAH</span>'
        : o.team === 'blue' ? '<span class="chip !text-[8px] !px-1 bg-sky-200">BIRU</span>' : '';
      return `<div id="opp-card-${o.id}" data-opp="${o.id}" class="cutout-card-sm bg-white flex items-center gap-2">
        <div class="w-9 h-9 shrink-0 egg-anim-idle">${racerEgg(o)}</div>
        <div class="min-w-0 flex-1">
          <div class="flex items-center justify-between gap-1 text-[11px] font-bold">
            <span class="truncate">${o.username}</span>
            <span data-pct>0%</span>
          </div>
          <div class="h-2 bg-slate-200 border border-slate-800 rounded-full overflow-hidden mt-1">
            <div data-bar class="h-full ${bar} transition-all duration-300" style="width:0%"></div>
          </div>
          <div class="flex gap-1 mt-1" data-stun>${tc}</div>
        </div>
      </div>`;
    }).join('');
  }
  others.forEach((o) => {
    const c = strip.querySelector(`[data-opp="${o.id}"]`); if (!c) return;
    c.querySelector('[data-pct]').textContent = `${pct(o.progress || 0)}%`;
    c.querySelector('[data-bar]').style.width = `${pct(o.progress || 0)}%`;
    const st = o.stunnedUntil && o.stunnedUntil > Date.now();
    c.classList.toggle('opp-stunned', Boolean(st));
    const tc = o.team === 'red' ? '<span class="chip !text-[8px] !px-1 bg-rose-200">MERAH</span>'
      : o.team === 'blue' ? '<span class="chip !text-[8px] !px-1 bg-sky-200">BIRU</span>' : '';
    c.querySelector('[data-stun]').innerHTML = tc + (st ? `<span class="chip !text-[8px] !px-1 bg-sky-100">❄️ ${Math.ceil((o.stunnedUntil - Date.now()) / 1000)}s</span>` : '');
  });
  activeGameInstance?.syncPlayers?.(currentMatch.players);
}

// ---------- Sabotage (race only) ----------
function broadcastProgress(p, force = false) {
  const pr = getCurrentProfile(); if (!pr || !currentMatch) return;
  const now = Date.now();
  if (!force && now - lastProgressBroadcast < PROGRESS_BROADCAST_MS) return;
  lastProgressBroadcast = now;
  const myTeam = currentMatch.players.find((x) => x.id === pr.id)?.team || null;
  broadcastArenaEvent('progress_update', { userId: pr.id, progress: pct(p), team: myTeam });
}
function triggerOutgoingSabotage() {
  const profile = getCurrentProfile(); if (!profile || !currentMatch || currentMatch.finished) return;
  const at = FX[profile.equipped_attack_fx] ? profile.equipped_attack_fx : 'freeze';
  const myTeam = currentMatch.players.find((p) => p.id === profile.id)?.team;
  const opps = currentMatch.players.filter((p) => p.id !== profile.id && (!myTeam || p.team !== myTeam));
  if (!opps.length) return;
  const target = currentMatch.mode === '2v2'
    ? opps[Math.floor(Math.random() * opps.length)]
    : [...opps].sort((a, b) => b.progress - a.progress)[0];
  setText('arena-combo-badge', `⚡ SERANG ${target.username}!`);
  broadcastArenaEvent('player_attack', { fromId: profile.id, fromName: profile.username, targetId: target.id, attackType: at });
  if (currentMatch.isBotMatch && target.isBot) {
    target.stunnedUntil = Date.now() + FX[at].lockMs;
    if (FX[at].progressDelta) target.progress = Math.max(0, target.progress + FX[at].progressDelta);
    notify(`⚡ ${FX[at].label}! ${target.username} terhambat!`, 'gold');
    renderRaceTrack(); renderOpponentsStrip();
  }
}
function applyIncomingSabotage(at, fromId) {
  const mc = document.getElementById('arena-main-card');
  if (!mc || !currentMatch || currentMatch.finished) return;
  haptic('heavy');
  activeGameInstance?.notifyAttack?.(fromId);
  const d = FX[at]?.progressDelta || 0;
  if (d) activeGameInstance?.applySabotageDelta?.(d);
  triggerAttackVFX(mc, at, {
    sourceElement: fromId ? document.getElementById(`opp-card-${fromId}`) : null,
    onShuffle: () => activeGameInstance?.shuffleBoard?.(),
  });
}

// ---------- Realtime handler ----------
function handleRealtimeEvent(ev, payload) {
  const p = getCurrentProfile();
  if (!currentMatch || !p) return;

  if (matchMode === 'turn_based') {
    if (ev === 'turn_end') {
      // Sinkronisasi giliran dari client lain (abaikan jika sudah diproses).
      turnManager?.applyRemoteTurnEnd({
        playerId: payload.playerId,
        score: payload.score,
        action: payload.action,
      });
    } else if (ev === 'table_event') {
      activeGameInstance?.handleTableEvent?.(payload);
    } else if (ev === 'match_win') {
      finishMatch(payload.winnerId);
    }
    return;
  }

  // Race events (existing)
  if (ev === 'progress_update') updatePlayerProgress(payload.userId, payload.progress);
  else if (ev === 'player_attack' && payload.targetId === p.id) applyIncomingSabotage(payload.attackType, payload.fromId);
  else if (ev === 'table_event') activeGameInstance?.handleTableEvent?.(payload);
  else if (ev === 'match_win') finishMatch(payload.winnerId);
}

// ---------- Bot simulation (race only) ----------
function startBotSimulation() {
  if (matchMode !== 'race') return;
  const tier = BOT_PACING[currentMatch.botDifficulty || 'easy'] || BOT_PACING.easy;
  const now0 = Date.now();
  for (const p of currentMatch.players) {
    if (!p.isBot) continue;
    p._botTarget = tier.finishSec * 1000 * (1 + (Math.random() * 2 - 1) * tier.variance);
    p._botElapsed = 0; p._botPauseUntil = 0; p._botNextAttack = now0 + 4000 + Math.random() * 4000;
  }
  let lastTick = now0;
  botTimer = setInterval(() => {
    if (!currentMatch || currentMatch.finished) return;
    const now = Date.now(); const dt = now - lastTick; lastTick = now;
    const profile = getCurrentProfile();
    const myTeam = currentMatch.players.find((r) => r.id === profile.id)?.team;
    for (const p of currentMatch.players) {
      if (!p.isBot) continue;
      const stunned = p.stunnedUntil && p.stunnedUntil > now;
      if (!stunned) {
        if (now >= (p._botPauseUntil || 0)) {
          p._botElapsed += dt;
          if (Math.random() < 0.004) p._botPauseUntil = now + 500 + Math.random() * 700;
        }
        p.progress = Math.min(100, Math.round((p._botElapsed / p._botTarget) * 100));
      }
      if (!stunned && now >= p._botNextAttack && now >= botAttackCooldownUntil && now >= playerImmuneUntil && (!myTeam || p.team !== myTeam)) {
        p._botNextAttack = now + tier.attackCooldownMs * (0.8 + Math.random() * 0.4);
        botAttackCooldownUntil = now + tier.attackCooldownMs;
        const t = ['freeze', 'smoke', 'shuffle'][Math.floor(Math.random() * 3)];
        playerImmuneUntil = now + FX[t].lockMs + PLAYER_STUN_IMMUNITY_MS;
        applyIncomingSabotage(t, p.id);
      }
      if (p.progress >= 100) { finishMatch(p.id); return; }
    }
    renderRaceTrack(); renderOpponentsStrip();
  }, 250);
}

// ---------- Finish ----------
async function finishMatch(winnerId) {
  if (!currentMatch || currentMatch.finished) return;
  currentMatch.finished = true;
  stopMatchTimers();
  setClosingConfirmation(false);

  const profile = getCurrentProfile();
  const winner = currentMatch.players.find((p) => p.id === winnerId);
  const myTeam = currentMatch.players.find((p) => p.id === profile.id)?.team;
  const iWin = winnerId === profile.id || (currentMatch.mode === '2v2' && winner?.team && winner.team === myTeam);
  haptic(iWin ? 'success' : 'error');

  document.getElementById('arena-main-card')?.classList.add('board-locked');

  const durationSeconds = Math.max(1, Math.round((Date.now() - matchStartTime) / 1000));
  const me = currentMatch.players.find((p) => p.id === profile.id);
  if (matchMode === 'race' && me) broadcastProgress(me.progress || 0, true);
  if (winnerId === profile.id && !currentMatch.isBotMatch && matchMode === 'race') {
    broadcastArenaEvent('match_win', { winnerId });
  }

  await processMatchCompletion({
    matchConfig: currentMatch,
    winnerId,
    durationSeconds,
    onBackToLobby: exitArenaToLobby,
    onReplay: () => startMatch({
      ...currentMatch,
      seed: Math.floor(Math.random() * 1000000),
      players: currentMatch.players.map((p) => ({ ...p, progress: 0, stunnedUntil: 0 })),
    }),
  });
  refreshLobbyProfile();
  refreshServerChips();
}
function stopMatchTimers() {
  clearInterval(botTimer);
  clearInterval(matchClockTimer);
  botTimer = null;
  matchClockTimer = null;
  if (turnManager) {
    try { turnManager.stop(); } catch { }
    turnManager = null;
  }
  try { activeGameInstance?.destroy?.(); } catch { }
  activeGameInstance = null;
}

// ---------- Exit ----------
async function exitArenaToLobby() {
  const unfinished = currentMatch && !currentMatch.finished;
  const key = currentMatch?.matchKey;
  stopMatchTimers();
  setClosingConfirmation(false);

  const mc = document.getElementById('arena-main-card');
  mc?.querySelectorAll('.vfx-overlay').forEach((el) => el.remove());
  mc?.classList.remove('board-locked');
  document.getElementById('modal-result')?.classList.add('hidden');
  document.getElementById('modal-evolution')?.classList.add('hidden');
  updateTurnIndicator(null, 0);
  leaveRoom();

  if (unfinished && key) {
    await forfeitBet(key);
    notify('🏳️ Keluar mid-match: taruhan hangus.', 'gold');
  }
  currentMatch = null;
  showLobby();
}

bootstrap().catch((e) => {
  console.error('Bootstrap gagal:', e);
  setAuthState('error', {
    title: 'Aplikasi gagal dimulai',
    detail: String(e?.message || e),
    advice: 'Buka Diagnosis Jaringan atau muat ulang halaman.',
  });
  showView('auth');
}).finally(() => boot.ready());