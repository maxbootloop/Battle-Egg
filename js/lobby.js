// ============================================================================
// BattleEgg Portal - Lobby & Room (SERVER SAJA, tanpa mode demo)
// Undangan memakai deep link Telegram bila berjalan di Mini App.
// ============================================================================
import { getSupabase, EGG_SKINS, BET_TIERS } from './config.js';
import { getCurrentProfile, ensureProfileRow, isServerProfile } from './auth.js';
import { getEvolutionInfo } from './egg.js';
import { getEggSVG } from './assets/eggs.js';
import { isTelegram, haptic, shareInvite, parseRoomFromStartParam } from './telegram.js';
import { notify } from './server-status.js';

let selectedGame = 'balloon';
let selectedMode = 'ffa';
let selectedTier = 'easy';
let activeRoom = null;
let isHost = false;
let isReady = true;
let realtimeChannel = null;
let onMatchStartCallback = null;
let onRealtimeEventCallback = null;

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 4; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

export function initLobby({ onMatchStart, onRealtimeEvent }) {
  onMatchStartCallback = onMatchStart;
  onRealtimeEventCallback = onRealtimeEvent;

  const fromTelegram = parseRoomFromStartParam();
  const fromQuery = new URLSearchParams(window.location.search).get('room');
  const inviteCode = (fromTelegram || fromQuery || '').toUpperCase().slice(0, 4);
  if (inviteCode) {
    const input = document.getElementById('input-room-code');
    if (input) input.value = inviteCode;
    setTimeout(() => { if (getCurrentProfile()) joinRoomByInput(); }, 700);
  }

  document.querySelectorAll('.game-select-card').forEach((card) => {
    card.addEventListener('click', () => {
      selectedGame = card.dataset.game;
      haptic('select');
      document.querySelectorAll('.game-select-card').forEach((c) => {
        const on = c.dataset.game === selectedGame;
        c.classList.toggle('ring-4', on);
        c.classList.toggle('ring-amber-400', on);
      });
    });
  });

  document.querySelectorAll('.bet-tier-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedTier = btn.dataset.tier;
      haptic('select');
      document.querySelectorAll('.bet-tier-btn').forEach((b) => {
        const on = b.dataset.tier === selectedTier;
        b.classList.toggle('ring-4', on);
        b.classList.toggle('ring-amber-400', on);
      });
    });
  });

  document.querySelectorAll('.mode-toggle-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedMode = btn.dataset.mode;
      haptic('select');
      document.querySelectorAll('.mode-toggle-btn').forEach((b) => {
        const on = b.dataset.mode === selectedMode;
        b.classList.toggle('bg-amber-300', on);
        b.classList.toggle('text-slate-600', !on);
      });
    });
  });

  document.getElementById('btn-quick-play')?.addEventListener('click', () => {
    const profile = getCurrentProfile();
    if (!profile) { notify('Masuk dulu untuk bermain.', 'bad'); return; }
    const tier = BET_TIERS[selectedTier] || BET_TIERS.easy;
    if ((profile.coins ?? 0) < tier.betAmount) {
      haptic('warning');
      notify(`🪙 Koin kurang untuk taruhan ${tier.betAmount}. Pilih tier lebih rendah atau klaim bantuan.`, 'bad');
      return;
    }
    haptic('medium');
    onMatchStartCallback?.({
      isBotMatch: true, gameType: selectedGame, mode: selectedMode,
      betAmount: tier.betAmount, botDifficulty: tier.id,
      seed: Math.floor(Math.random() * 1000000),
      players: [toRacer(profile, selectedMode === '2v2' ? 'red' : null), ...generateBotRacers(selectedMode)],
    });
  });

  document.getElementById('btn-create-room')?.addEventListener('click', createRoom);
  document.getElementById('btn-join-room')?.addEventListener('click', joinRoomByInput);
  document.getElementById('btn-leave-room')?.addEventListener('click', leaveRoom);
  document.getElementById('btn-start-room')?.addEventListener('click', startHostedRoom);
  document.getElementById('btn-toggle-ready')?.addEventListener('click', toggleReadyState);
  document.getElementById('btn-copy-invite')?.addEventListener('click', copyInviteLink);
}

function toRacer(profile, team = null, isBot = false) {
  const coins = profile.coins ?? 250;
  return {
    id: profile.id, username: profile.username, coins,
    egg_stage: getEvolutionInfo(coins).stage,
    skin: profile.equipped_egg_skin || 'classic',
    attackFx: profile.equipped_attack_fx || 'freeze',
    team, ready: isBot ? true : isReady, progress: 0, isBot,
  };
}

function generateBotRacers(mode) {
  const t = [
    { id: 'bot-1', username: 'KokoBot', coins: 650, equipped_egg_skin: 'cyber_mint', equipped_attack_fx: 'smoke' },
    { id: 'bot-2', username: 'DinoRex', coins: 4200, equipped_egg_skin: 'golden_shell', equipped_attack_fx: 'freeze' },
    { id: 'bot-3', username: 'MochiEgg', coins: 1800, equipped_egg_skin: 'sakura_blush', equipped_attack_fx: 'shuffle' },
  ];
  if (mode === '2v2') return [toRacer(t[0], 'red', true), toRacer(t[1], 'blue', true), toRacer(t[2], 'blue', true)];
  return [toRacer(t[0], null, true), toRacer(t[1], null, true)];
}

function requireServerProfile() {
  const profile = getCurrentProfile();
  if (!profile || !isServerProfile()) {
    haptic('error');
    notify('Profil server belum siap. Muat ulang aplikasi lalu masuk kembali.', 'bad');
    return null;
  }
  if (!getSupabase()) {
    haptic('error');
    notify('Server tidak terjangkau. Periksa koneksi lalu tekan Coba Lagi pada indikator server.', 'bad');
    return null;
  }
  return profile;
}

async function createRoom() {
  const profile = requireServerProfile();
  if (!profile) return;
  const tier = BET_TIERS[selectedTier] || BET_TIERS.easy;
  if ((profile.coins ?? 0) < tier.betAmount) {
    haptic('warning');
    notify(`🪙 Koin kurang untuk meja ${tier.betAmount} Koin.`, 'bad');
    return;
  }

  const btn = document.getElementById('btn-create-room');
  if (btn) { btn.disabled = true; btn.textContent = '⏳ Membuat…'; }

  try {
    if (!(await ensureProfileRow(profile))) throw new Error('Baris profil belum siap di server.');
    const supabase = getSupabase();
    const code = generateRoomCode();
    const gameSeed = Math.floor(Math.random() * 1000000);
    const payload = {
      code, host_id: profile.id, game_type: selectedGame, mode: selectedMode,
      max_players: selectedMode === '2v2' ? 4 : 5, seed: String(gameSeed), status: 'waiting',
    };
    let { data: room, error } = await supabase.from('rooms').insert(payload).select().single();
    if (error && error.code === '23503') {
      await ensureProfileRow(profile);
      ({ data: room, error } = await supabase.from('rooms').insert({ ...payload, code: generateRoomCode() }).select().single());
    }
    if (error) throw new Error(error.message);

    isHost = true; isReady = true;
    haptic('success');
    enterWaitingRoom({ ...room, betAmount: tier.betAmount, botDifficulty: tier.id });
    notify(`🌐 Room ${room.code} aktif di server. Bagikan undangan!`, 'good');
  } catch (err) {
    haptic('error');
    notify('Gagal membuat room: ' + (err?.message || err), 'bad');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '➕ Buat Room'; }
  }
}

async function joinRoomByInput() {
  const code = document.getElementById('input-room-code')?.value.trim().toUpperCase();
  if (!code) { notify('Masukkan kode room 4 huruf.', 'bad'); return; }
  const profile = requireServerProfile();
  if (!profile) return;

  const btn = document.getElementById('btn-join-room');
  if (btn) { btn.disabled = true; btn.textContent = '⏳'; }
  try {
    await ensureProfileRow(profile);
    const supabase = getSupabase();
    const { data: room, error } = await supabase.from('rooms').select('*').eq('code', code).maybeSingle();
    if (error) throw new Error(error.message);
    if (!room) { haptic('warning'); notify(`Room ${code} tidak ditemukan.`, 'bad'); return; }
    if (room.status && room.status !== 'waiting') { haptic('warning'); notify('Room itu sudah mulai bermain.', 'bad'); return; }

    isHost = room.host_id === profile.id;
    isReady = true;
    const tier = BET_TIERS[selectedTier] || BET_TIERS.easy;
    haptic('success');
    enterWaitingRoom({ ...room, betAmount: tier.betAmount, botDifficulty: tier.id });
    notify(`🌐 Bergabung ke room ${code}`, 'good');
  } catch (err) {
    haptic('error');
    notify('Gagal bergabung: ' + (err?.message || err), 'bad');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Gabung'; }
  }
}

function enterWaitingRoom(room) {
  activeRoom = room;
  document.getElementById('evolution-guide-panel')?.classList.add('hidden');
  document.getElementById('room-waiting-panel')?.classList.remove('hidden');
  document.getElementById('waiting-room-code').textContent = room.code;
  document.getElementById('btn-start-room')?.classList.toggle('hidden', !isHost);
  const readyBtn = document.getElementById('btn-toggle-ready');
  if (readyBtn) {
    readyBtn.textContent = '✓ Siap';
    readyBtn.classList.add('bg-emerald-300');
    readyBtn.classList.remove('bg-white');
  }
  const inviteBtn = document.getElementById('btn-copy-invite');
  if (inviteBtn) inviteBtn.textContent = isTelegram() ? '📤 Undang Teman' : '🔗 Salin Link';
  subscribeRoomChannel(room);
}

function subscribeRoomChannel(room) {
  const supabase = getSupabase();
  const profile = getCurrentProfile();
  if (!supabase || !profile) return;
  if (realtimeChannel) supabase.removeChannel(realtimeChannel);

  realtimeChannel = supabase.channel(`room:${room.code}`, { config: { presence: { key: profile.id } } });
  realtimeChannel
    .on('presence', { event: 'sync' }, () => renderWaitingPlayers(Object.values(realtimeChannel.presenceState()).flat()))
    .on('broadcast', { event: 'game_start' }, ({ payload }) => onMatchStartCallback?.(payload))
    .on('broadcast', { event: 'progress_update' }, ({ payload }) => onRealtimeEventCallback?.('progress_update', payload))
    .on('broadcast', { event: 'player_attack' }, ({ payload }) => onRealtimeEventCallback?.('player_attack', payload))
    .on('broadcast', { event: 'table_event' }, ({ payload }) => onRealtimeEventCallback?.('table_event', payload))
    .on('broadcast', { event: 'match_win' }, ({ payload }) => onRealtimeEventCallback?.('match_win', payload))
    .subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        const team = room.mode === '2v2' ? (isHost ? 'red' : 'blue') : null;
        await realtimeChannel.track(toRacer(profile, team));
      }
    });
}

async function toggleReadyState() {
  if (!realtimeChannel || !activeRoom) return;
  isReady = !isReady;
  haptic('select');
  const profile = getCurrentProfile();
  const team = activeRoom.mode === '2v2' ? (isHost ? 'red' : 'blue') : null;
  await realtimeChannel.track(toRacer(profile, team));
  const btn = document.getElementById('btn-toggle-ready');
  if (btn) {
    btn.textContent = isReady ? '✓ Siap' : '⏸ Belum Siap';
    btn.classList.toggle('bg-emerald-300', isReady);
    btn.classList.toggle('bg-white', !isReady);
  }
}

async function copyInviteLink() {
  if (!activeRoom) return;
  const res = await shareInvite(activeRoom.code, activeRoom.betAmount || 50);
  haptic('light');
  if (res === 'shared') notify('📤 Jendela berbagi Telegram dibuka.', 'good');
  else if (res === 'copied') notify('🔗 Link undangan disalin.', 'good');
  else notify(String(res), 'gold');
}

function renderWaitingPlayers(members) {
  const list = document.getElementById('waiting-players-list');
  if (!list) return;
  if (!members.length) {
    list.innerHTML = '<div class="text-xs font-bold text-slate-500 p-2">Menunggu pemain… bagikan undangan.</div>';
    return;
  }
  list.innerHTML = members.map((m) => {
    const skin = EGG_SKINS[m.skin] || EGG_SKINS.classic;
    const teamBadge = m.team === 'red'
      ? '<span class="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-rose-200 border border-slate-800">Tim Merah</span>'
      : m.team === 'blue'
        ? '<span class="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-sky-200 border border-slate-800">Tim Biru</span>' : '';
    return `<div class="flex items-center gap-2 p-1.5 rounded-xl bg-amber-50 border-2 border-slate-800">
      <div class="w-7 h-7">${getEggSVG(m.egg_stage || 1, skin.shell, skin.accent)}</div>
      <span class="font-bold flex-1 truncate text-xs">${m.username}</span>${teamBadge}
      <span class="text-[10px] font-extrabold ${m.ready ? 'text-emerald-600' : 'text-slate-400'}">${m.ready ? 'READY' : 'WAIT'}</span>
    </div>`;
  }).join('');
}

async function startHostedRoom() {
  if (!activeRoom || !realtimeChannel || !isHost) return;
  const members = Object.values(realtimeChannel.presenceState()).flat();
  if (members.length < 2) {
    haptic('warning');
    notify('Butuh minimal 2 pemain. Undang teman lewat tombol undangan.', 'bad');
    return;
  }
  const tier = BET_TIERS[selectedTier] || BET_TIERS.easy;
  const players = members.map((m, i) => ({
    ...m, progress: 0, stunnedUntil: 0,
    team: activeRoom.mode === '2v2' ? (i % 2 === 0 ? 'red' : 'blue') : null,
  }));
  const payload = {
    isBotMatch: false, roomId: activeRoom.id,
    gameType: activeRoom.game_type || selectedGame, mode: activeRoom.mode,
    betAmount: activeRoom.betAmount || tier.betAmount,
    botDifficulty: activeRoom.botDifficulty || tier.id,
    seed: Math.floor(Math.random() * 1000000), players,
  };
  try { await getSupabase()?.from('rooms').update({ status: 'playing' }).eq('id', activeRoom.id); } catch { /* noop */ }
  haptic('medium');
  await realtimeChannel.send({ type: 'broadcast', event: 'game_start', payload });
  onMatchStartCallback?.(payload);
}

export async function leaveRoom() {
  const supabase = getSupabase();
  if (realtimeChannel && supabase) {
    await supabase.removeChannel(realtimeChannel);
    realtimeChannel = null;
  }
  if (activeRoom && isHost && supabase) {
    try { await supabase.from('rooms').update({ status: 'closed' }).eq('id', activeRoom.id); } catch { /* noop */ }
  }
  activeRoom = null; isHost = false;
  document.getElementById('room-waiting-panel')?.classList.add('hidden');
  document.getElementById('evolution-guide-panel')?.classList.remove('hidden');
}

export function broadcastArenaEvent(event, payload) {
  realtimeChannel?.send({ type: 'broadcast', event, payload });
}