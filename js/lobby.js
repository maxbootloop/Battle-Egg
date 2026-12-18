// js/lobby.js
// ============================================================================
// BattleEgg Portal - Lobby & Room + Social.
// FIX akar masalah "balon tidak bisa mulai / tombol start & add bot hilang":
// quickMatch sebelumnya men-join room WAITING yang sudah ditinggalkan hostnya
// (room basi), sehingga joiner terkunci "Menunggu host…" selamanya.
// Kini: (1) quickMatch hanya join room yang masih segar (<90 detik);
//       (2) bila host tidak hadir dan kita sendirian, kita boleh mulai
//           (Start Game! / Isi Bot & Mulai muncul) sebagai pengambil-alih meja.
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
let lobbyChannel = null;
let onMatchStartCallback = null;
let onRealtimeEventCallback = null;
let countdownTimer = null;
let countdownLeft = 0;
let lastChatAt = 0;
let socialBound = false;
let lastMembers = [];

const MATCH_WAIT_SEC = 8;
const ROOM_FRESH_MS = 90000;
const CHAT_MAX = 40;
const REPAIR_HINT = 'Jalankan supabase/repair_profiles_rooms.sql di Supabase SQL Editor (sekali), lalu masuk ulang.';

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 4; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}
function teamFor(mode, index) { return mode === '2v2' ? (index % 2 === 0 ? 'red' : 'blue') : null; }
function amHost() {
  const p = getCurrentProfile();
  return Boolean(activeRoom && p && activeRoom.host_id === p.id);
}
function hostPresent() {
  return lastMembers.some((m) => m.id === activeRoom?.host_id);
}
function canStart() {
  if (amHost()) return true;
  // Pengambil-alih: host tidak hadir dan kita sendirian di meja.
  return lastMembers.length <= 1 && !hostPresent();
}

function syncHostControls() {
  isHost = amHost();
  const allow = canStart();
  const readyBtn = document.getElementById('btn-toggle-ready');
  const row = readyBtn?.parentElement;
  let start = document.getElementById('btn-start-room');
  let fill = document.getElementById('btn-fill-bots');
  const leave = document.getElementById('btn-leave-room');
  if (!start && row) {
    start = document.createElement('button');
    start.id = 'btn-start-room';
    start.className = 'cutout-btn px-4 py-2 bg-amber-400 text-sm';
    start.textContent = 'Start Game!';
    start.addEventListener('click', () => startHostedRoom(false));
    row.insertBefore(start, leave || null);
  }
  if (!fill && row) {
    fill = document.createElement('button');
    fill.id = 'btn-fill-bots';
    fill.className = 'cutout-btn px-4 py-2 bg-purple-300 text-sm';
    fill.textContent = '🤖 Isi Bot & Mulai';
    fill.addEventListener('click', () => startHostedRoom(true));
    row.insertBefore(fill, leave || null);
  }
  start?.classList.toggle('hidden', !allow);
  fill?.classList.toggle('hidden', !allow);
  if (start) start.title = amHost() ? 'Mulai sebagai host' : 'Host tidak hadir — ambil alih meja';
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
      selectedGame = card.dataset.game; haptic('select');
      document.querySelectorAll('.game-select-card').forEach((c) => {
        const on = c.dataset.game === selectedGame;
        c.classList.toggle('ring-4', on); c.classList.toggle('ring-amber-400', on);
      });
    });
  });
  document.querySelectorAll('.bet-tier-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedTier = btn.dataset.tier; haptic('select');
      document.querySelectorAll('.bet-tier-btn').forEach((b) => {
        const on = b.dataset.tier === selectedTier;
        b.classList.toggle('ring-4', on); b.classList.toggle('ring-amber-400', on);
      });
    });
  });
  document.querySelectorAll('.mode-toggle-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedMode = btn.dataset.mode; haptic('select');
      document.querySelectorAll('.mode-toggle-btn').forEach((b) => {
        const on = b.dataset.mode === selectedMode;
        b.classList.toggle('bg-amber-300', on); b.classList.toggle('text-slate-600', !on);
      });
    });
  });

  document.getElementById('btn-start-match')?.addEventListener('click', quickMatch);
  document.getElementById('btn-quick-play')?.addEventListener('click', () => {
    const profile = getCurrentProfile();
    if (!profile) { notify('Masuk dulu untuk bermain.', 'bad'); return; }
    const tier = BET_TIERS[selectedTier] || BET_TIERS.easy;
    if ((profile.coins ?? 0) < tier.betAmount) { haptic('warning'); notify(`🪙 Koin kurang untuk taruhan ${tier.betAmount}.`, 'bad'); return; }
    haptic('medium');
    onMatchStartCallback?.({
      isBotMatch: true, gameType: selectedGame, mode: selectedMode,
      betAmount: tier.betAmount, botDifficulty: tier.id,
      seed: Math.floor(Math.random() * 1000000),
      players: [toRacer(profile, teamFor(selectedMode, 0)), ...generateBotRacers(selectedMode)],
    });
  });

  document.getElementById('btn-create-room')?.addEventListener('click', () => createRoom(false));
  document.getElementById('btn-join-room')?.addEventListener('click', joinRoomByInput);
  document.getElementById('btn-leave-room')?.addEventListener('click', leaveRoom);
  document.getElementById('btn-start-room')?.addEventListener('click', () => startHostedRoom(false));
  document.getElementById('btn-fill-bots')?.addEventListener('click', () => startHostedRoom(true));
  document.getElementById('btn-toggle-ready')?.addEventListener('click', toggleReadyState);
  document.getElementById('btn-copy-invite')?.addEventListener('click', copyInviteLink);
  bindSocialUI();
}

function bindSocialUI() {
  if (socialBound) return;
  socialBound = true;
  const panel = document.getElementById('lobby-social');
  const toggle = document.getElementById('btn-social-toggle');
  try { if (localStorage.getItem('battleegg_social_min') === '1') panel?.classList.add('minimized'); } catch { /* noop */ }
  toggle?.addEventListener('click', () => {
    const min = panel?.classList.toggle('minimized');
    try { localStorage.setItem('battleegg_social_min', min ? '1' : '0'); } catch { /* noop */ }
    haptic('select');
  });
  document.getElementById('chat-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const input = document.getElementById('chat-input');
    const text = (input?.value || '').trim().slice(0, 120);
    if (!text) return;
    const now = Date.now();
    if (now - lastChatAt < 1500) { notify('Pelan-pelan 🙂 tunggu sebentar sebelum kirim lagi.', 'gold'); return; }
    lastChatAt = now;
    const p = getCurrentProfile();
    const msg = { id: p?.id || 'local', name: p?.username || 'Kamu', text, ts: now };
    if (lobbyChannel) lobbyChannel.send({ type: 'broadcast', event: 'lobby_chat', payload: msg });
    appendChat(msg, true);
    if (input) input.value = '';
    haptic('light');
  });
}

export function ensureLobbySocial() {
  bindSocialUI();
  const sb = getSupabase();
  const profile = getCurrentProfile();
  const dot = document.querySelector('#lobby-social .ls-dot');
  if (!sb || !profile || !isServerProfile()) { dot?.classList.add('off'); setOnlineCount(null); renderOnlineList([]); return; }
  dot?.classList.remove('off');
  if (lobbyChannel) return;
  lobbyChannel = sb.channel('lobby:global', { config: { presence: { key: profile.id } } });
  lobbyChannel
    .on('presence', { event: 'sync' }, () => {
      const members = Object.values(lobbyChannel.presenceState()).flat();
      setOnlineCount(members.length); renderOnlineList(members);
    })
    .on('broadcast', { event: 'lobby_chat' }, ({ payload }) => { if (payload && payload.id !== profile.id) appendChat(payload, false); })
    .subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        await lobbyChannel.track({ id: profile.id, username: profile.username, coins: profile.coins ?? 250, stage: getEvolutionInfo(profile.coins ?? 250).stage });
        appendChat({ sys: true, text: 'Kamu masuk ke lobby. Sapa pemain lain! 👋' }, false);
      }
    });
}
function setOnlineCount(n) { const el = document.getElementById('online-count'); if (el) el.textContent = n === null ? '—' : String(n); }
function renderOnlineList(members) {
  const list = document.getElementById('online-list');
  if (!list) return;
  const me = getCurrentProfile();
  list.innerHTML = '';
  if (!members.length) {
    const d = document.createElement('span'); d.className = 'ls-empty';
    d.textContent = 'Belum ada pemain online terlihat. Undang teman lewat room!';
    list.appendChild(d); return;
  }
  members.slice(0, 30).forEach((m) => {
    const chip = document.createElement('span');
    chip.className = 'ls-player' + (m.id === me?.id ? ' me' : '');
    const name = document.createElement('span'); name.textContent = m.username || 'Pemain';
    const st = document.createElement('span'); st.className = 'st'; st.textContent = `S${m.stage || 1}`;
    chip.append(name, st); list.appendChild(chip);
  });
}
function appendChat(msg, mine) {
  const log = document.getElementById('chat-log');
  if (!log) return;
  const row = document.createElement('div');
  row.className = 'ls-msg' + (msg.sys ? ' sys' : '') + (mine ? ' me' : '');
  if (msg.sys) row.textContent = msg.text;
  else {
    const b = document.createElement('b'); b.textContent = (msg.name || 'Pemain') + ': ';
    const t = document.createElement('span'); t.textContent = msg.text;
    row.append(b, t);
  }
  log.appendChild(row);
  while (log.children.length > CHAT_MAX) log.firstChild.remove();
  log.scrollTop = log.scrollHeight;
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
  if (!profile || !isServerProfile()) { haptic('error'); notify('Profil server belum siap. Muat ulang aplikasi lalu masuk kembali.', 'bad'); return null; }
  if (!getSupabase()) { haptic('error'); notify('Server tidak terjangkau. Periksa koneksi lalu tekan Coba Lagi.', 'bad'); return null; }
  return profile;
}
async function requireVerifiedProfile() {
  const profile = requireServerProfile();
  if (!profile) return null;
  const ok = await ensureProfileRow(profile);
  if (!ok) { haptic('error'); notify('Profil belum terdaftar di server. ' + REPAIR_HINT, 'bad'); return null; }
  return profile;
}

async function quickMatch() {
  const profile = getCurrentProfile();
  if (!profile) { notify('Masuk dulu untuk bermain.', 'bad'); return; }
  const tier = BET_TIERS[selectedTier] || BET_TIERS.easy;
  if ((profile.coins ?? 0) < tier.betAmount) { haptic('warning'); notify(`🪙 Koin kurang untuk meja ${tier.betAmount}.`, 'bad'); return; }
  const sb = getSupabase();
  if (!sb || !isServerProfile()) { notify('Server tidak terjangkau — mulai latihan bot.', 'gold'); document.getElementById('btn-quick-play')?.click(); return; }
  const btn = document.getElementById('btn-start-match');
  if (btn) { btn.disabled = true; btn.textContent = '⏳ Mencari lawan…'; }
  try {
    const verified = await requireVerifiedProfile();
    if (!verified) return;
    const freshSince = new Date(Date.now() - ROOM_FRESH_MS).toISOString();
    const { data: rooms } = await sb.from('rooms').select('*')
      .eq('status', 'waiting').eq('game_type', selectedGame).eq('mode', selectedMode)
      .eq('bet_amount', tier.betAmount).gte('created_at', freshSince)
      .order('created_at', { ascending: false }).limit(1);
    if (rooms && rooms.length) { await joinRoom(rooms[0]); notify(`🌐 Digabungkan ke meja ${rooms[0].code} (${tier.betAmount} 🪙). Menunggu host…`, 'good'); }
    else await createRoom(true);
  } catch (err) { notify('Gagal mencari lawan: ' + (err?.message || err), 'bad'); }
  finally { if (btn) { btn.disabled = false; btn.textContent = '▶ START — Cari Lawan'; } }
}
function startCountdown() {
  stopCountdown();
  countdownLeft = MATCH_WAIT_SEC;
  const chip = document.getElementById('match-countdown');
  chip?.classList.remove('hidden');
  const tick = () => {
    if (chip) chip.textContent = `⏳ Mulai dalam ${countdownLeft}s`;
    if (countdownLeft <= 0) { stopCountdown(); startHostedRoom(true); return; }
    countdownLeft -= 1;
  };
  tick();
  countdownTimer = setInterval(tick, 1000);
}
function stopCountdown() { clearInterval(countdownTimer); countdownTimer = null; document.getElementById('match-countdown')?.classList.add('hidden'); }

async function createRoom(viaQuick) {
  const profile = await requireVerifiedProfile();
  if (!profile) return;
  const tier = BET_TIERS[selectedTier] || BET_TIERS.easy;
  if ((profile.coins ?? 0) < tier.betAmount) { haptic('warning'); notify(`🪙 Koin kurang untuk meja ${tier.betAmount} Koin.`, 'bad'); return; }
  const btn = document.getElementById('btn-create-room');
  if (btn) { btn.disabled = true; btn.textContent = '⏳ Membuat…'; }
  try {
    const supabase = getSupabase();
    const payload = {
      code: generateRoomCode(), host_id: profile.id, game_type: selectedGame, mode: selectedMode,
      max_players: selectedMode === '2v2' ? 4 : 5, seed: String(Math.floor(Math.random() * 1000000)),
      status: 'waiting', bet_amount: tier.betAmount,
    };
    let { data: room, error } = await supabase.from('rooms').insert(payload).select().single();
    if (error && error.code === '23503') {
      const repaired = await ensureProfileRow(profile);
      if (!repaired) throw new Error('Profil belum terdaftar di server. ' + REPAIR_HINT);
      ({ data: room, error } = await supabase.from('rooms').insert({ ...payload, code: generateRoomCode() }).select().single());
    }
    if (error) { if (error.code === '23503') throw new Error('FK profil masih menolak. ' + REPAIR_HINT); throw new Error(error.message); }
    isHost = true; isReady = true;
    haptic('success');
    enterWaitingRoom({ ...room, botDifficulty: tier.id });
    notify(`🌐 Room ${room.code} aktif · meja ${tier.betAmount} 🪙. Bagikan undangan!`, 'good');
    if (viaQuick) startCountdown();
  } catch (err) { haptic('error'); notify('Gagal membuat room: ' + (err?.message || err), 'bad'); }
  finally { if (btn) { btn.disabled = false; btn.textContent = '➕ Buat Room'; } }
}
async function joinRoomByInput() {
  const code = document.getElementById('input-room-code')?.value.trim().toUpperCase();
  if (!code) { notify('Masukkan kode room 4 huruf.', 'bad'); return; }
  const profile = await requireVerifiedProfile();
  if (!profile) return;
  const btn = document.getElementById('btn-join-room');
  if (btn) { btn.disabled = true; btn.textContent = '⏳'; }
  try {
    const supabase = getSupabase();
    const { data: room, error } = await supabase.from('rooms').select('*').eq('code', code).maybeSingle();
    if (error) throw new Error(error.message);
    if (!room) { haptic('warning'); notify(`Room ${code} tidak ditemukan.`, 'bad'); return; }
    if (room.status && room.status !== 'waiting') { haptic('warning'); notify('Room itu sudah mulai bermain.', 'bad'); return; }
    await joinRoom(room);
  } catch (err) { haptic('error'); notify('Gagal bergabung: ' + (err?.message || err), 'bad'); }
  finally { if (btn) { btn.disabled = false; btn.textContent = 'Gabung'; } }
}
async function joinRoom(room) {
  const profile = getCurrentProfile();
  isHost = room.host_id === profile.id;
  isReady = true;
  lastMembers = [];
  const tier = BET_TIERS[selectedTier] || BET_TIERS.easy;
  haptic('success');
  enterWaitingRoom({ ...room, botDifficulty: tier.id });
  if (!isHost) notify(`🌐 Bergabung ke room ${room.code} · meja ${room.bet_amount ?? 50} 🪙 (stake host).`, 'good');
}
function enterWaitingRoom(room) {
  activeRoom = room;
  document.getElementById('evolution-guide-panel')?.classList.add('hidden');
  document.getElementById('room-waiting-panel')?.classList.remove('hidden');
  document.getElementById('waiting-room-code').textContent = room.code;
  const stake = document.getElementById('waiting-stake');
  if (stake) stake.textContent = `🪙 Meja ${room.bet_amount ?? 50}`;
  syncHostControls();
  const readyBtn = document.getElementById('btn-toggle-ready');
  if (readyBtn) { readyBtn.textContent = '✓ Siap'; readyBtn.classList.add('bg-emerald-300'); readyBtn.classList.remove('bg-white'); }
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
    .on('presence', { event: 'sync' }, () => {
      lastMembers = Object.values(realtimeChannel.presenceState()).flat();
      renderWaitingPlayers(lastMembers);
      syncHostControls();
    })
    .on('broadcast', { event: 'game_start' }, ({ payload }) => { stopCountdown(); onMatchStartCallback?.(payload); })
    .on('broadcast', { event: 'progress_update' }, ({ payload }) => onRealtimeEventCallback?.('progress_update', payload))
    .on('broadcast', { event: 'player_attack' }, ({ payload }) => onRealtimeEventCallback?.('player_attack', payload))
    .on('broadcast', { event: 'table_event' }, ({ payload }) => onRealtimeEventCallback?.('table_event', payload))
    .on('broadcast', { event: 'match_win' }, ({ payload }) => onRealtimeEventCallback?.('match_win', payload))
    .subscribe(async (status) => {
      if (status === 'SUBSCRIBED') { await realtimeChannel.track(toRacer(profile, null)); syncHostControls(); }
    });
}
async function toggleReadyState() {
  if (!realtimeChannel || !activeRoom) return;
  isReady = !isReady; haptic('select');
  const profile = getCurrentProfile();
  await realtimeChannel.track(toRacer(profile, null));
  const btn = document.getElementById('btn-toggle-ready');
  if (btn) { btn.textContent = isReady ? '✓ Siap' : '⏸ Belum Siap'; btn.classList.toggle('bg-emerald-300', isReady); btn.classList.toggle('bg-white', !isReady); }
}
async function copyInviteLink() {
  if (!activeRoom) return;
  const res = await shareInvite(activeRoom.code, activeRoom.bet_amount || 50);
  haptic('light');
  if (res === 'shared') notify('📤 Jendela berbagi Telegram dibuka.', 'good');
  else if (res === 'copied') notify('🔗 Link undangan disalin.', 'good');
  else notify(String(res), 'gold');
}
function renderWaitingPlayers(members) {
  const list = document.getElementById('waiting-players-list');
  if (!list) return;
  if (!members.length) { list.innerHTML = '<div class="text-xs font-bold text-slate-500 p-2">Menunggu pemain… bagikan undangan.</div>'; return; }
  const mode = activeRoom?.mode || selectedMode;
  list.innerHTML = members.map((m, i) => {
    const team = teamFor(mode, i);
    const skin = EGG_SKINS[m.skin] || EGG_SKINS.classic;
    const teamBadge = team === 'red'
      ? '<span class="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-rose-200 border border-slate-800">Tim Merah</span>'
      : team === 'blue'
        ? '<span class="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-sky-200 border border-slate-800">Tim Biru</span>'
        : '';
    return `<div class="flex items-center gap-2 p-1.5 rounded-xl bg-amber-50 border-2 border-slate-800">
      <div class="w-7 h-7">${getEggSVG(m.egg_stage || 1, skin.shell, skin.accent)}</div>
      <span class="font-bold flex-1 truncate text-xs">${m.username}</span>${teamBadge}
      <span class="text-[10px] font-extrabold ${m.ready ? 'text-emerald-600' : 'text-slate-400'}">${m.ready ? 'READY' : 'WAIT'}</span>
    </div>`;
  }).join('');
}
async function startHostedRoom(fillBots) {
  if (!activeRoom || !realtimeChannel || !canStart()) return;
  stopCountdown();
  let members = Object.values(realtimeChannel.presenceState()).flat();
  lastMembers = members;
  if (members.length < 2 && !fillBots) { haptic('warning'); notify('Butuh minimal 2 pemain. Undang teman atau tekan "Isi Bot & Mulai".', 'bad'); return; }
  const tier = BET_TIERS[selectedTier] || BET_TIERS.easy;
  const stake = activeRoom.bet_amount ?? tier.betAmount;
  let players = members.map((m, i) => ({ ...m, progress: 0, stunnedUntil: 0, team: teamFor(activeRoom.mode, i) }));
  if (fillBots && players.length < 2) {
    const bots = generateBotRacers(activeRoom.mode);
    players = [...players, ...bots].slice(0, activeRoom.mode === '2v2' ? 4 : 5);
    notify('🤖 Pemain kurang — bot mengisi meja.', 'gold');
  }
  const payload = {
    isBotMatch: false, roomId: activeRoom.id,
    gameType: activeRoom.game_type || selectedGame, mode: activeRoom.mode,
    betAmount: stake, botDifficulty: activeRoom.botDifficulty || tier.id,
    seed: Math.floor(Math.random() * 1000000), players,
  };
  if (amHost()) { try { await getSupabase()?.from('rooms').update({ status: 'playing' }).eq('id', activeRoom.id); } catch { /* noop */ } }
  haptic('medium');
  await realtimeChannel.send({ type: 'broadcast', event: 'game_start', payload });
  onMatchStartCallback?.(payload);
}
export async function leaveRoom() {
  stopCountdown();
  const supabase = getSupabase();
  if (realtimeChannel && supabase) { await supabase.removeChannel(realtimeChannel); realtimeChannel = null; }
  if (activeRoom && amHost() && supabase) { try { await supabase.from('rooms').update({ status: 'closed' }).eq('id', activeRoom.id); } catch { /* noop */ } }
  activeRoom = null; isHost = false; lastMembers = [];
  document.getElementById('room-waiting-panel')?.classList.add('hidden');
  document.getElementById('evolution-guide-panel')?.classList.remove('hidden');
}
export function broadcastArenaEvent(event, payload) { realtimeChannel?.send({ type: 'broadcast', event, payload }); }