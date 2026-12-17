// js/app.js
// ============================================================================
// BattleEgg Portal - Application Controller. FASE 3a: escrow di awal match,
// forfeit bila keluar mid-match, bailout via RPC ber-cooldown.
// ============================================================================
import {
  initAuth, isTelegramMiniApp, loginWithGoogle, loginAsGuest, logout,
  getCurrentProfile, updateProfileStats, retryConnection, startOfflinePractice, isOfflinePractice, refreshProfile,
} from './auth.js';
import * as CFG from './config.js';
import { getEvolutionInfo } from './egg.js';
import { getEggSVG } from './assets/eggs.js';
import { triggerAttackVFX } from './assets/vfx.js';
import { initLobby, broadcastArenaEvent, leaveRoom, ensureLobbySocial } from './lobby.js';
import { processMatchCompletion } from './progression.js';
import { initServerStatus, refreshServerChips, notify, openServerPanel } from './server-status.js';
import { initTelegram, haptic, setBackButton, setClosingConfirmation } from './telegram.js';
import { BOT_PACING, PLAYER_STUN_IMMUNITY_MS, PROGRESS_BROADCAST_MS, FX } from './tuning.js';
import { placeBet, forfeitBet, claimBailout } from './economy.js';
import { BattleBalloonGame } from './games/balloon.js';
import { BattleMoleGame } from './games/mole.js';
import { BattleFrogGame } from './games/frog.js';
import { BattleBlackjackGame } from './games/blackjack.js';
import { BattlePokerGame } from './games/poker.js';

const RT = (typeof window !== 'undefined' && window.BATTLEEGG_RUNTIME) || {};
const EGG_SKINS = CFG.EGG_SKINS || RT.eggSkins || { classic: { shell: '#FFFDF7', accent: '#FF8A65' } };
const BET_TIERS = CFG.BET_TIERS || RT.betTiers;
const EVOLUTION_STAGES = CFG.EVOLUTION_STAGES || RT.evolutionStages;
const FEATURES = CFG.FEATURES || RT.features || { googleLogin: false };
const boot = window.BattleEggBoot || { ready() {}, fail() {}, stage() {} };
const pct = (v) => Math.round(Number(v) || 0);

const GAME_CLASSES = {
  balloon: { cls: BattleBalloonGame, title: '🎈 Adu Pecah Balon', comboTarget: 5 },
  mole: { cls: BattleMoleGame, title: '🔨 Whack-a-Mole', comboTarget: 4 },
  frog: { cls: BattleFrogGame, title: '🐸 Frog Jump Race', comboTarget: 5 },
  blackjack: { cls: BattleBlackjackGame, title: '♠️ Speed Blackjack', comboTarget: 3 },
  poker: { cls: BattlePokerGame, title: '🃏 Speed Video Poker', comboTarget: 2 },
};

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
let remainingSeconds = 180;
let matchStartTime = 0;
let fitRaf = null;
let lastProgressBroadcast = 0;
let botAttackCooldownUntil = 0;
let playerImmuneUntil = 0;

const setText = (id, text) => { const el = document.getElementById(id); if (el) el.textContent = text; };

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
} catch { /* noop */ }

function syncSoundButtons() {
  const muted = Boolean(window.BattleEggAudio?.isMuted());
  document.querySelectorAll('.btn-sound').forEach((b) => {
    b.textContent = muted ? '🔇' : '🔊';
    b.title = muted ? 'Suara mati — klik untuk nyalakan' : 'Suara aktif — klik untuk matikan';
    b.setAttribute('aria-pressed', String(muted));
    b.classList.toggle('sound-off', muted);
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

async function bootstrap() {
  boot.stage('Menyiapkan tampilan…');
  initTelegram();
  bindSoundButtons();
  try { document.fonts?.load('600 16px Fredoka'); document.fonts?.load('800 12px Nunito'); } catch { /* noop */ }
  try { initServerStatus(); } catch (err) { console.warn('Server status gagal:', err); }

  const hero = document.getElementById('auth-hero-egg');
  if (hero) { hero.innerHTML = getEggSVG(2, '#FFFDF7', '#FF8A65'); hero.classList.add('egg-anim-idle'); }
  const decoA = document.getElementById('auth-deco-a');
  const decoB = document.getElementById('auth-deco-b');
  if (decoA) decoA.innerHTML = getEggSVG(1, '#FFFDF7', '#FF8A65');
  if (decoB) decoB.innerHTML = getEggSVG(5, '#FDE047', '#CA8A04');

  const badge = document.getElementById('auth-platform-badge');
  if (badge) {
    badge.textContent = isTelegramMiniApp() ? '✈️ Telegram Mini App — masuk otomatis' : '🌐 Web Browser — pengujian Guest';
    badge.className = 'chip ' + (isTelegramMiniApp() ? 'bg-sky-200' : 'bg-amber-100');
  }
  const googleBtn = document.getElementById('btn-login-google');
  if (googleBtn && !FEATURES.googleLogin) googleBtn.classList.add('hidden');
  const guestBtn = document.getElementById('btn-login-guest');
  if (guestBtn && isTelegramMiniApp()) guestBtn.classList.add('hidden');

  renderEvolutionGuide();
  bindAuthEvents();

  boot.stage('Memuat toko kosmetik…');
  try { const mod = await import('./shop.js'); mod.initShop(refreshLobbyProfile); }
  catch (err) {
    console.warn('shop.js tidak tersedia:', err);
    const msg = () => notify('🛍️ Toko belum tersedia pada build ini.', 'gold');
    ['btn-open-shop', 'btn-topup', 'btn-shop-topup'].forEach((id) => document.getElementById(id)?.addEventListener('click', msg));
  }

  try { initLobby({ onMatchStart: startMatch, onRealtimeEvent: handleRealtimeEvent }); }
  catch (err) { console.warn('Lobby gagal diinisialisasi:', err); }

  document.getElementById('btn-arena-exit')?.addEventListener('click', exitArenaToLobby);
  document.getElementById('arena-board-container')?.addEventListener('pointerdown', () => haptic('light'));
  document.getElementById('btn-claim-coins')?.addEventListener('click', async () => {
    const res = await claimBailout();
    if (res.ok) { haptic('success'); notify('🎁 +100 Koin bantuan masuk!', 'gold'); }
    else if (res.reason === 'cooldown') { haptic('warning'); notify('⏳ Bantuan masih cooldown. Coba lagi nanti.', 'gold'); }
    else { haptic('warning'); notify('Bantuan hanya saat koin < 50.', 'gold'); }
    await refreshProfile();
    refreshLobbyProfile();
  });

  window.addEventListener('battleegg:reconnected', () => {
    if (getCurrentProfile()) showLobby();
    else { setAuthState('ready'); showView('auth'); }
  });
  window.addEventListener('battleegg:offline', () => { showLobby(); });

  boot.stage('Menghubungkan ke server…');
  setAuthState('connecting');
  try {
    const profile = await initAuth();
    if (profile) { haptic('success'); showLobby(); }
    else { setAuthState('ready'); showView('auth'); }
  } catch (err) {
    setAuthState('error', { title: err?.title, detail: err?.message, advice: err?.hint });
    showView('auth');
    haptic('error');
  }
  refreshServerChips();
  bindSoundButtons();
}

function renderEvolutionGuide() {
  const guide = document.getElementById('evolution-guide-stages');
  if (!guide || !EVOLUTION_STAGES) return;
  guide.innerHTML = EVOLUTION_STAGES.map((s, i) => `
    <div class="flex flex-col items-center gap-1 pop-in" style="animation-delay:${i * 70}ms">
      <div class="w-14 h-14 sm:w-16 sm:h-16 egg-anim-idle">${getEggSVG(s.stage, '#FFFDF7', '#FF8A65')}</div>
      <div class="text-[10px] font-extrabold text-center leading-tight">Stage ${s.stage}<br>${s.name}</div>
      <div class="text-[9px] font-bold text-slate-500">${s.minCoins.toLocaleString('id-ID')}${s.maxCoins === Infinity ? '+' : '–' + s.maxCoins.toLocaleString('id-ID')} 🪙</div>
    </div>`).join('');
}

function bindAuthEvents() {
  const statusMsg = document.getElementById('auth-status-msg');
  document.getElementById('btn-login-google')?.addEventListener('click', async () => {
    try { if (statusMsg) statusMsg.textContent = 'Menghubungkan ke Google...'; await loginWithGoogle(); }
    catch (err) { if (statusMsg) statusMsg.textContent = err.message; haptic('error'); }
  });
  document.getElementById('btn-login-guest')?.addEventListener('click', async () => {
    const btn = document.getElementById('btn-login-guest');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Menyiapkan…'; }
    if (statusMsg) statusMsg.textContent = 'Membuat akun Guest di server...';
    try { await loginAsGuest(); haptic('success'); showLobby(); }
    catch (err) { setAuthState('error', { title: err?.title, detail: err?.message, advice: err?.hint }); haptic('error'); }
    finally { if (btn) { btn.disabled = false; btn.textContent = '🐣 Main sebagai Guest'; } }
  });
  document.getElementById('btn-auth-retry')?.addEventListener('click', async () => {
    setAuthState('connecting');
    try { const profile = await retryConnection(); if (profile) { haptic('success'); showLobby(); } else setAuthState('ready'); }
    catch (err) { setAuthState('error', { title: err?.title, detail: err?.message, advice: err?.hint }); haptic('error'); }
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
  try { ensureLobbySocial(); } catch (err) { console.warn('Social lobby gagal:', err); }
}

function refreshLobbyProfile() {
  const profile = getCurrentProfile();
  if (!profile) return;
  const coins = profile.coins ?? 250;
  const evo = getEvolutionInfo(coins);
  const skin = EGG_SKINS[profile.equipped_egg_skin] || EGG_SKINS.classic;
  setText('lobby-username', profile.username);
  setText('lobby-coins', coins.toLocaleString('id-ID'));
  setText('lobby-gems', String(profile.gems));
  setText('lobby-stage-badge', `Stage ${evo.stage}`);
  setText('lobby-stage-name', evo.name);
  setText('lobby-coins-bar-text', evo.nextCoins === 'MAX' ? `${coins.toLocaleString('id-ID')} 🪙 (MAX)` : `${coins.toLocaleString('id-ID')} / ${evo.nextCoins.toLocaleString('id-ID')} 🪙`);
  const bar = document.getElementById('lobby-exp-bar');
  if (bar) bar.style.width = `${evo.progressPct}%`;
  document.getElementById('lobby-shield-badge')?.classList.toggle('hidden', !profile.shield_active);
  document.getElementById('btn-claim-coins')?.classList.toggle('hidden', coins >= 50);
  const avatarEl = document.getElementById('lobby-egg-avatar');
  if (avatarEl) { avatarEl.className = 'w-14 h-14 shrink-0 egg-anim-idle'; avatarEl.innerHTML = getEggSVG(evo.stage, skin.shell, skin.accent); }
  applyOfflineGating();
}

// ============================================================================
// ARENA
// ============================================================================
function broadcastProgress(p, force = false) {
  const profile = getCurrentProfile();
  if (!profile || !currentMatch) return;
  const now = Date.now();
  if (!force && now - lastProgressBroadcast < PROGRESS_BROADCAST_MS) return;
  lastProgressBroadcast = now;
  const myTeam = currentMatch.players.find((x) => x.id === profile.id)?.team || null;
  broadcastArenaEvent('progress_update', { userId: profile.id, progress: pct(p), team: myTeam });
}

async function startMatch(matchConfig) {
  stopMatchTimers();
  const matchKey = matchConfig.roomId ? `room:${matchConfig.roomId}` : `bot:${matchConfig.seed}`;
  currentMatch = { ...matchConfig, matchKey, finished: false };
  remainingSeconds = 180;
  matchStartTime = Date.now();
  lastProgressBroadcast = 0;
  botAttackCooldownUntil = 0;
  playerImmuneUntil = 0;
  showView('arena');
  setClosingConfirmation(true);

  const bet = matchConfig.betAmount || 50;
  const esc = await placeBet(matchKey, bet);
  if (!esc.ok) {
    notify('🪙 Koin tidak cukup untuk meja ini.', 'bad');
    exitArenaToLobby();
    return;
  }
  refreshLobbyProfile();

  const meta = GAME_CLASSES[matchConfig.gameType] || GAME_CLASSES.balloon;
  const tier = BET_TIERS[matchConfig.botDifficulty || 'easy'] || BET_TIERS.easy;
  setText('arena-game-title', meta.title);
  setText('arena-seed-badge', `Bet: ${bet} 🪙 · ${tier.label}`);
  setText('arena-combo-badge', `Combo: 0/${meta.comboTarget}`);
  const mainCard = document.getElementById('arena-main-card');
  mainCard?.classList.remove('board-locked');
  mainCard?.querySelectorAll('.vfx-overlay').forEach((el) => el.remove());
  updateClockBadge();
  renderRaceTrack();
  renderOpponentsStrip();
  scheduleFit();

  const profile = getCurrentProfile();
  const boardEl = document.getElementById('arena-board-container');
  let lastPct = 0;

  activeGameInstance = new meta.cls(boardEl, {
    seed: matchConfig.seed,
    cardBack: profile?.equipped_card_back || 'classic',
    players: currentMatch.players,
    meId: profile.id,
    isBotMatch: Boolean(matchConfig.isBotMatch),
    isRace: !matchConfig.isBotMatch,
    mode: matchConfig.mode,
    betAmount: bet,
    onProgress: (p) => {
      if (p > lastPct) haptic('light'); else if (p < lastPct) haptic('warning');
      lastPct = p;
      updatePlayerProgress(profile.id, p);
      broadcastProgress(p);
    },
    onCombo: (count, target) => setText('arena-combo-badge', `Combo: ${count}/${target}`),
    onComboAttack: () => { haptic('heavy'); triggerOutgoingSabotage(); },
    onWin: () => finishMatch(profile.id),
    onEmote: (p) => broadcastArenaEvent('table_event', { type: 'emote', ...p }),
    onGift: (p) => broadcastArenaEvent('table_event', { type: 'gift', ...p }),
  });

  startMatchClock();
  if (matchConfig.isBotMatch || currentMatch.players.some((p) => p.isBot)) startBotSimulation();
  scheduleFit();
}

function updateClockBadge() {
  const mins = String(Math.floor(remainingSeconds / 60)).padStart(2, '0');
  const secs = String(remainingSeconds % 60).padStart(2, '0');
  const el = document.getElementById('arena-timer-badge');
  if (el) { el.textContent = `⏱️ ${mins}:${secs}`; el.classList.toggle('timer-danger', remainingSeconds <= 30); }
}
function startMatchClock() {
  matchClockTimer = setInterval(() => {
    if (!currentMatch || currentMatch.finished) return;
    remainingSeconds -= 1;
    updateClockBadge();
    if (remainingSeconds <= 0) {
      const leader = [...currentMatch.players].sort((a, b) => b.progress - a.progress)[0];
      finishMatch(leader?.id);
    }
  }, 1000);
}

function updatePlayerProgress(userId, p) {
  if (!currentMatch) return;
  const pl = currentMatch.players.find((r) => r.id === userId);
  if (pl) { pl.progress = Math.min(100, Math.max(0, pct(p))); renderRaceTrack(); renderOpponentsStrip(); }
}

function renderRaceTrack() {
  const layer = document.getElementById('race-runners-layer');
  const track = document.getElementById('race-track');
  if (!layer || !track || !currentMatch) return;
  const players = currentMatch.players;
  const profile = getCurrentProfile();
  const n = players.length;
  const topFor = (i) => (n === 1 ? 50 : i % 2 === 0 ? 32 : 68);
  const maxP = Math.max(...players.map((p) => p.progress));
  const sig = players.map((p) => p.id).join('|');
  if (layer.dataset.sig !== sig) {
    layer.dataset.sig = sig;
    layer.innerHTML = players.map((p, i) => {
      const skin = EGG_SKINS[p.skin] || EGG_SKINS.classic;
      const stage = p.egg_stage || getEvolutionInfo(p.coins ?? 250).stage;
      const mine = p.id === profile?.id;
      return `<div class="race-runner" data-rid="${p.id}" style="left:4%;top:${topFor(i)}%;z-index:${mine ? 8 : 5}">
        <span class="race-crown hidden" data-crown>👑</span>
        <div class="egg-anim-idle drop-shadow">${getEggSVG(stage, skin.shell, skin.accent)}</div>
        <span class="font-extrabold ${mine ? 'bg-amber-300' : 'bg-white/90'} rounded border border-slate-800 leading-tight truncate">${p.username}</span>
      </div>`;
    }).join('');
  }
  players.forEach((p, i) => {
    const el = layer.querySelector(`[data-rid="${p.id}"]`);
    if (!el) return;
    el.style.left = `${4 + (p.progress / 100) * 90}%`;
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
    strip.innerHTML = others.map((opp) => {
      const skin = EGG_SKINS[opp.skin] || EGG_SKINS.classic;
      const stage = opp.egg_stage || getEvolutionInfo(opp.coins ?? 250).stage;
      const barColor = opp.team === 'red' ? 'bg-rose-400' : opp.team === 'blue' ? 'bg-sky-400' : 'bg-amber-400';
      const teamChip = opp.team === 'red' ? '<span class="chip !text-[8px] !px-1 bg-rose-200">MERAH</span>' : opp.team === 'blue' ? '<span class="chip !text-[8px] !px-1 bg-sky-200">BIRU</span>' : '';
      return `<div id="opp-card-${opp.id}" data-opp="${opp.id}" class="cutout-card-sm bg-white flex items-center gap-2">
        <div class="w-9 h-9 shrink-0 egg-anim-idle">${getEggSVG(stage, skin.shell, skin.accent)}</div>
        <div class="min-w-0 flex-1">
          <div class="flex items-center justify-between gap-1 text-[11px] font-bold"><span class="truncate">${opp.username}</span><span data-pct>0%</span></div>
          <div class="h-2 bg-slate-200 border border-slate-800 rounded-full overflow-hidden mt-1"><div data-bar class="h-full ${barColor} transition-all duration-300" style="width:0%"></div></div>
          <div class="flex gap-1 mt-1" data-stun>${teamChip}</div>
        </div></div>`;
    }).join('');
  }
  others.forEach((opp) => {
    const card = strip.querySelector(`[data-opp="${opp.id}"]`);
    if (!card) return;
    card.querySelector('[data-pct]').textContent = `${pct(opp.progress)}%`;
    card.querySelector('[data-bar]').style.width = `${pct(opp.progress)}%`;
    const stunned = opp.stunnedUntil && opp.stunnedUntil > Date.now();
    card.classList.toggle('opp-stunned', Boolean(stunned));
    const teamChip = opp.team === 'red' ? '<span class="chip !text-[8px] !px-1 bg-rose-200">MERAH</span>' : opp.team === 'blue' ? '<span class="chip !text-[8px] !px-1 bg-sky-200">BIRU</span>' : '';
    card.querySelector('[data-stun]').innerHTML = teamChip + (stunned ? `<span class="chip !text-[8px] !px-1 bg-sky-100">❄️ ${Math.ceil((opp.stunnedUntil - Date.now()) / 1000)}s</span>` : '');
  });
  activeGameInstance?.syncPlayers?.(currentMatch.players);
}

function triggerOutgoingSabotage() {
  const profile = getCurrentProfile();
  if (!profile || !currentMatch || currentMatch.finished) return;
  const attackType = FX[profile.equipped_attack_fx] ? profile.equipped_attack_fx : 'freeze';
  const myTeam = currentMatch.players.find((p) => p.id === profile.id)?.team;
  const opponents = currentMatch.players.filter((p) => p.id !== profile.id && (!myTeam || p.team !== myTeam));
  if (!opponents.length) return;
  const target = currentMatch.mode === '2v2' ? opponents[Math.floor(Math.random() * opponents.length)] : [...opponents].sort((a, b) => b.progress - a.progress)[0];
  setText('arena-combo-badge', `⚡ SERANG ${target.username}!`);
  broadcastArenaEvent('player_attack', { fromId: profile.id, fromName: profile.username, targetId: target.id, attackType });
  if (currentMatch.isBotMatch && target.isBot) {
    target.stunnedUntil = Date.now() + FX[attackType].lockMs;
    if (FX[attackType].progressDelta) target.progress = Math.max(0, target.progress + FX[attackType].progressDelta);
    notify(`⚡ ${FX[attackType].label}! ${target.username} terhambat!`, 'gold');
    renderRaceTrack(); renderOpponentsStrip();
  }
}

function applyIncomingSabotage(attackType, fromId) {
  const mainCard = document.getElementById('arena-main-card');
  if (!mainCard || !currentMatch || currentMatch.finished) return;
  haptic('heavy');
  activeGameInstance?.notifyAttack?.(fromId);
  const delta = FX[attackType]?.progressDelta || 0;
  if (delta) activeGameInstance?.applySabotageDelta?.(delta);
  triggerAttackVFX(mainCard, attackType, {
    sourceElement: fromId ? document.getElementById(`opp-card-${fromId}`) : null,
    onShuffle: () => activeGameInstance?.shuffleBoard?.(),
  });
}

function handleRealtimeEvent(event, payload) {
  const profile = getCurrentProfile();
  if (!currentMatch || !profile) return;
  if (event === 'progress_update') updatePlayerProgress(payload.userId, payload.progress);
  else if (event === 'player_attack' && payload.targetId === profile.id) applyIncomingSabotage(payload.attackType, payload.fromId);
  else if (event === 'table_event') activeGameInstance?.handleTableEvent?.(payload);
  else if (event === 'match_win') finishMatch(payload.winnerId);
}

function startBotSimulation() {
  const tier = BOT_PACING[currentMatch.botDifficulty || 'easy'] || BOT_PACING.easy;
  const now0 = Date.now();
  for (const p of currentMatch.players) {
    if (!p.isBot) continue;
    p._botTarget = tier.finishSec * 1000 * (1 + (Math.random() * 2 - 1) * tier.variance);
    p._botElapsed = 0; p._botPauseUntil = 0;
    p._botNextAttack = now0 + 4000 + Math.random() * 4000;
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
        const type = ['freeze', 'smoke', 'shuffle'][Math.floor(Math.random() * 3)];
        playerImmuneUntil = now + FX[type].lockMs + PLAYER_STUN_IMMUNITY_MS;
        applyIncomingSabotage(type, p.id);
      }
      if (p.progress >= 100) { finishMatch(p.id); return; }
    }
    renderRaceTrack(); renderOpponentsStrip();
  }, 250);
}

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
  if (me) broadcastProgress(me.progress, true);
  if (winnerId === profile.id && !currentMatch.isBotMatch) broadcastArenaEvent('match_win', { winnerId });
  await processMatchCompletion({
    matchConfig: currentMatch, winnerId, durationSeconds,
    onBackToLobby: exitArenaToLobby,
    onReplay: () => startMatch({ ...currentMatch, seed: Math.floor(Math.random() * 1000000), players: currentMatch.players.map((p) => ({ ...p, progress: 0, stunnedUntil: 0 })) }),
  });
  refreshLobbyProfile();
  refreshServerChips();
}

function stopMatchTimers() {
  clearInterval(botTimer); clearInterval(matchClockTimer);
  botTimer = null; matchClockTimer = null;
  activeGameInstance?.destroy?.();
  activeGameInstance = null;
}

async function exitArenaToLobby() {
  const unfinished = currentMatch && !currentMatch.finished;
  const key = currentMatch?.matchKey;
  stopMatchTimers();
  setClosingConfirmation(false);
  const mainCard = document.getElementById('arena-main-card');
  mainCard?.querySelectorAll('.vfx-overlay').forEach((el) => el.remove());
  mainCard?.classList.remove('board-locked');
  document.getElementById('modal-result')?.classList.add('hidden');
  document.getElementById('modal-evolution')?.classList.add('hidden');
  leaveRoom();
  if (unfinished && key) { await forfeitBet(key); notify('🏳️ Keluar mid-match: taruhan hangus.', 'gold'); }
  currentMatch = null;
  await refreshProfile();
  showLobby();
}

bootstrap()
  .catch((err) => {
    console.error('Bootstrap gagal:', err);
    setAuthState('error', { title: 'Aplikasi gagal dimulai', detail: String(err?.message || err), advice: 'Buka Diagnosis Jaringan atau muat ulang halaman.' });
    showView('auth');
  })
  .finally(() => boot.ready());