// js/auth.js
// ============================================================================
// BattleEgg Portal - Auth Telegram-first + ekonomi server + jalur pet.
// FIX "koin kembali ke 255":
//  - refreshProfile kini mempertahankan coins/gems lokal saat ada settlement
//    pending (belum confirmed server) atau saat ekonomi sedang local-only.
//  - Ekspor markCoinsPending/clearPendingCoins + markEconomyLocalOnly supaya
//    economy.js bisa memberi tahu lapisan auth tanpa import melingkar.
// ============================================================================
import * as CFG from './config.js';
import { isTelegram, getTelegramUser, initTelegram } from './telegram.js';

const R = () => (typeof window !== 'undefined' && window.BATTLEEGG_RUNTIME) || {};
const getClient = () => (typeof CFG.getSupabase === 'function' ? CFG.getSupabase() : null);
const CACHE_PROFILE_KEY = 'battleegg_local_profile_v2';
const CACHE_INVENTORY_KEY = 'battleegg_local_inventory_v2';
const DEFAULTS = {
  coins: 250, gems: 120, shield_active: false, wins: 0, matches_played: 0,
  equipped_egg_skin: 'classic', equipped_card_back: 'classic', equipped_attack_fx: 'freeze',
  equipped_pet_path: 'classic',
};
const CLIENT_WRITABLE = ['username', 'equipped_egg_skin', 'equipped_card_back', 'equipped_attack_fx', 'equipped_pet_path'];

let currentProfile = null;
let currentInventory = ['classic', 'freeze'];
let serverState = 'idle';
let lastError = ''; let lastAdvice = ''; let lastTitle = '';
let offlinePractice = false;

// ---- Guard ekonomi (dipakai economy.js lewat helper di bawah) ----
let localOnlyEconomy = false;      // true = RPC ekonomi hilang/rusak di sesi ini
let pendingCoinFloor  = 0;         // saldo lokal yang belum confirmed server
let pendingCoinUntil  = 0;         // TTL pending (ms epoch)

export function markEconomyLocalOnly() { localOnlyEconomy = true; }
export function clearEconomyLocalOnly() { localOnlyEconomy = false; }
export function isEconomyLocalOnly() { return localOnlyEconomy; }

export function markCoinsPending(floorValue, ttlMs = 60000) {
  if (typeof floorValue !== 'number' || !isFinite(floorValue)) return;
  pendingCoinFloor = Math.max(pendingCoinFloor, floorValue);
  pendingCoinUntil = Date.now() + ttlMs;
}
export function clearPendingCoins() { pendingCoinFloor = 0; pendingCoinUntil = 0; }

export class ServerError extends Error {
  constructor(message, hint = '', title = '') { super(message); this.name = 'ServerError'; this.hint = hint; this.title = title; }
}
function setServerState(state, err = '', advice = '', title = '') {
  serverState = state; lastError = err; lastAdvice = advice; lastTitle = title;
  try { window.dispatchEvent(new CustomEvent('battleegg:server', { detail: { state, error: err } })); } catch { /* noop */ }
}
export function getServerState() { return serverState; }
export function getServerError() { return lastError; }
export function getServerAdvice() { return lastAdvice; }
export function getServerTitle() { return lastTitle; }
export function isOfflinePractice() { return offlinePractice; }
export function isTelegramMiniApp() { return isTelegram(); }
export function isSupabaseConfigured() { return typeof CFG.isSupabaseConfigured === 'function' ? CFG.isSupabaseConfigured() : Boolean(R().configured); }
export { getTelegramUser };

export function describeError(err) {
  const raw = String((err && err.message) || err || '');
  const low = raw.toLowerCase();
  const status = Number(err && err.status) || 0;
  const code = String(err && err.code || '').toLowerCase();
  if (low.includes('failed to fetch') || low.includes('networkerror') || low.includes('load failed') || low.includes('err_name_not_resolved') || low.includes('err_internet_disconnected') || (err && err.name === 'TypeError'))
    return { title: 'Server tidak dapat dihubungi', detail: raw, advice: 'Project free-tier mungkin PAUSED — Restore di dashboard; atau internet/ad-block/DNS. Tekan Diagnosis Jaringan.' };
  if (code.includes('anonymous_provider_disabled') || (low.includes('anonymous') && (low.includes('disabled') || low.includes('not enabled'))))
    return { title: 'Anonymous sign-ins masih OFF', detail: raw, advice: 'Supabase → Authentication → Sign In / Providers → nyalakan "Allow anonymous sign-ins".' };
  if (status === 401 || status === 403 || low.includes('invalid api key') || low.includes('invalid jwt') || low.includes('jwt expired'))
    return { title: 'Anon key ditolak', detail: raw, advice: 'Salin ulang anon public key ke js/credentials.js.' };
  if (status === 429 || low.includes('rate limit') || low.includes('too many'))
    return { title: 'Terlalu banyak percobaan', detail: raw, advice: 'Tunggu ±1 menit lalu Coba Lagi.' };
  if (low.includes('relation') && low.includes('does not exist'))
    return { title: 'Tabel/fungsi belum dibuat', detail: raw, advice: 'Jalankan repair_profiles_rooms.sql, economy_authority.sql, fix_profile_bootstrap.sql, fix_telegram_identity.sql, pet_paths.sql.' };
  if (code === '23503' || low.includes('foreign key'))
    return { title: 'Profil belum terdaftar', detail: raw, advice: 'Jalankan supabase/repair_profiles_rooms.sql lalu masuk ulang.' };
  return { title: 'Gagal masuk', detail: raw, advice: 'Tekan Coba Lagi. Bila berulang, buka Diagnosis Jaringan.' };
}
function cacheProfile() {
  try {
    if (currentProfile) localStorage.setItem(CACHE_PROFILE_KEY, JSON.stringify(currentProfile));
    localStorage.setItem(CACHE_INVENTORY_KEY, JSON.stringify(currentInventory));
  } catch { /* quota */ }
}
function loadCachedInventory() {
  try { const inv = JSON.parse(localStorage.getItem(CACHE_INVENTORY_KEY) || 'null'); if (Array.isArray(inv) && inv.length) return inv.filter((x) => typeof x === 'string'); } catch { /* noop */ }
  return ['classic', 'freeze'];
}
function requireClient() {
  const sb = getClient();
  if (!sb) {
    const issue = R().keyIssue;
    const hint = !window.supabase ? 'Library Supabase gagal dimuat dari CDN.' : issue || 'Konfigurasi server tidak lengkap. Isi js/credentials.js.';
    setServerState('error', hint, hint, 'Konfigurasi belum siap');
    throw new ServerError(hint, hint, 'Konfigurasi belum siap');
  }
  return sb;
}
export async function initAuth() {
  offlinePractice = false; setServerState('connecting'); initTelegram();
  if (isTelegram()) {
    const u = getTelegramUser();
    return await loginWithTelegram(window.Telegram.WebApp.initData, u?.username || u?.first_name || 'TG_Egg', u?.id || null);
  }
  const sb = requireClient();
  try {
    const { data, error } = await sb.auth.getSession();
    if (error) throw error;
    if (data?.session?.user) return await ensureServerProfile(data.session.user);
    setServerState('online'); return null;
  } catch (err) { const d = describeError(err); setServerState('error', d.detail, d.advice, d.title); throw new ServerError(d.detail, d.advice, d.title); }
}
async function fetchCatalogIds(sb) { try { const { data } = await sb.from('cosmetic_items').select('id'); return Array.isArray(data) ? data.map((r) => r.id) : null; } catch { return null; } }
function identitySeed(user, extra = {}) {
  return {
    id: user.id,
    username: extra.username || user.user_metadata?.username || user.user_metadata?.full_name || user.email?.split('@')[0] || 'Player',
    auth_provider: extra.auth_provider || user.app_metadata?.provider || 'guest',
    telegram_id: extra.telegram_id ?? null,
  };
}
async function insertProfileVerified(sb, seed) {
  try { const { data, error } = await sb.rpc('ensure_my_profile'); if (!error && data && data.id) return data; } catch { /* noop */ }
  const { error: insErr } = await sb.from('profiles').insert(seed);
  if (insErr && insErr.code !== '23505') { const d = describeError(insErr); setServerState('error', d.detail, d.advice, d.title); throw new ServerError(d.detail, d.advice, d.title); }
  const { data: verified, error: verErr } = await sb.from('profiles').select('*').eq('id', seed.id).maybeSingle();
  if (verErr || !verified) { const advice = 'Baris profil tidak terbentuk. Jalankan supabase/fix_telegram_identity.sql di SQL Editor.'; setServerState('error', 'Profil tidak terbentuk', advice, 'Profil belum siap'); throw new ServerError('Profil tidak terbentuk', advice, 'Profil belum siap'); }
  return verified;
}
async function ensureServerProfile(user, extra = {}) {
  const sb = requireClient();
  let { data: profile, error } = await sb.from('profiles').select('*').eq('id', user.id).maybeSingle();
  if (error) { const d = describeError(error); setServerState('error', d.detail, d.advice, d.title); throw new ServerError(d.detail, d.advice, d.title); }
  if (!profile) profile = await insertProfileVerified(sb, identitySeed(user, extra));
  else if (extra.telegram_id && !profile.telegram_id) { await sb.from('profiles').update({ telegram_id: extra.telegram_id }).eq('id', user.id); profile.telegram_id = extra.telegram_id; }
  currentProfile = { ...DEFAULTS, ...profile };
  offlinePractice = false;
  // Setelah login baru, reset guard supaya sesi mulai bersih.
  clearPendingCoins(); clearEconomyLocalOnly();
  const catalog = await fetchCatalogIds(sb);
  const defaults = ['classic', 'freeze'].filter((id) => !catalog || catalog.includes(id));
  const { data: inv } = await sb.from('user_inventory').select('item_id').eq('user_id', user.id);
  if (inv && inv.length) currentInventory = inv.map((r) => r.item_id);
  else { currentInventory = defaults; if (defaults.length) await sb.from('user_inventory').upsert(defaults.map((item_id) => ({ user_id: user.id, item_id })), { onConflict: 'user_id,item_id', ignoreDuplicates: true }); }
  cacheProfile(); setServerState('online');
  return currentProfile;
}
export async function ensureProfileRow(profile = currentProfile) {
  const sb = getClient();
  if (!sb || !profile || String(profile.id).startsWith('local-')) return false;
  const { data: existing, error: selErr } = await sb.from('profiles').select('id').eq('id', profile.id).maybeSingle();
  if (selErr) return false;
  if (existing?.id) return true;
  try { const { data, error } = await sb.rpc('ensure_my_profile'); if (!error && data && data.id) return true; } catch { /* noop */ }
  const { error: insErr } = await sb.from('profiles').insert({ id: profile.id, username: profile.username || 'Player', auth_provider: profile.auth_provider || 'guest', telegram_id: profile.telegram_id ?? null });
  if (insErr && insErr.code !== '23505') return false;
  const { data: verified } = await sb.from('profiles').select('id').eq('id', profile.id).maybeSingle();
  return Boolean(verified?.id);
}
async function invokeTelegramAuth(sb, initData) {
  const { data, error } = await sb.functions.invoke('telegram-auth', { body: { initData } });
  if (error || !data?.session?.access_token) return null;
  const { error: setErr } = await sb.auth.setSession({ access_token: data.session.access_token, refresh_token: data.session.refresh_token });
  if (setErr) return null;
  const { data: userData } = await sb.auth.getUser();
  return userData?.user || null;
}
export async function loginWithTelegram(initData, displayName, telegramId) {
  const sb = requireClient();
  for (let attempt = 0; attempt < 2; attempt++) {
    try { const user = await invokeTelegramAuth(sb, initData); if (user) return await ensureServerProfile(user, { username: displayName, auth_provider: 'telegram', telegram_id: telegramId }); }
    catch (err) { const d = describeError(err); if (d.title === 'Server tidak dapat dihubungi') { setServerState('error', d.detail, d.advice, d.title); throw new ServerError(d.detail, d.advice, d.title); } }
  }
  const { data: sessionData } = await sb.auth.getSession();
  if (sessionData?.session?.user) return await ensureServerProfile(sessionData.session.user);
  const { data, error } = await sb.auth.signInAnonymously({ options: { data: { username: displayName, auth_provider: 'guest' } } });
  if (error || !data?.user) { const d = describeError(error || new Error('Tidak ada user')); setServerState('error', d.detail, d.advice, d.title); throw new ServerError(d.detail, d.advice, d.title); }
  return await ensureServerProfile(data.user);
}
export async function loginAsGuest() {
  const sb = requireClient(); setServerState('connecting');
  const { data, error } = await sb.auth.signInAnonymously({ options: { data: { username: 'Guest_' + Math.floor(1000 + Math.random() * 9000), auth_provider: 'guest' } } });
  if (error || !data?.user) { const d = describeError(error || new Error('Tidak ada user')); setServerState('error', d.detail, d.advice, d.title); throw new ServerError(d.detail, d.advice, d.title); }
  return await ensureServerProfile(data.user);
}
export function startOfflinePractice() {
  offlinePractice = true; currentInventory = loadCachedInventory();
  currentProfile = { id: 'local-' + Math.random().toString(36).slice(2, 10), username: 'Latihan_' + Math.floor(100 + Math.random() * 900), auth_provider: 'offline', telegram_id: getTelegramUser()?.id || null, ...DEFAULTS };
  cacheProfile();
  setServerState('offline', 'Server tidak terjangkau — mode latihan lokal aktif.', 'Progres latihan tidak disimpan ke server dan room multiplayer ditutup sampai server pulih.', 'Latihan Offline');
  return currentProfile;
}
export async function loginWithGoogle() {
  const sb = requireClient();
  const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin + window.location.pathname } });
  if (error) throw error;
}
export async function logout() {
  const sb = getClient();
  if (sb) { try { await sb.auth.signOut(); } catch { /* noop */ } }
  try { localStorage.removeItem(CACHE_PROFILE_KEY); localStorage.removeItem(CACHE_INVENTORY_KEY); } catch { /* noop */ }
  currentProfile = null; currentInventory = ['classic', 'freeze']; offlinePractice = false; setServerState('online');
  clearPendingCoins(); clearEconomyLocalOnly();
}
export function getCurrentProfile() { return currentProfile; }
export function getInventory() { return currentInventory; }
export function isServerProfile() { return Boolean(currentProfile && !String(currentProfile.id).startsWith('local-')); }
export function setLocalBalances(patch) { if (!currentProfile) return null; currentProfile = { ...currentProfile, ...patch }; cacheProfile(); return currentProfile; }

// ---------------------------------------------------------------------------
// refreshProfile — GUARD INTI anti "kembali ke 255".
// Aturan:
//  1. Kalau ekonomi sedang local-only (RPC hilang/rusak sesi ini),
//     JANGAN pernah timpa coins/gems dari server.
//  2. Kalau ada settlement lokal yang belum confirmed (pending) dan saldo
//     lokal != server, JANGAN timpa coins/gems. Field lain tetap di-merge.
//  3. Jika pending dan server sudah sama dengan lokal → clear pending, merge.
//  4. Jika tidak ada pending/localOnly → merge normal seperti biasa.
// ---------------------------------------------------------------------------
export async function refreshProfile() {
  const sb = getClient();
  if (!sb || !currentProfile || String(currentProfile.id).startsWith('local-')) return currentProfile;
  const { data } = await sb.from('profiles').select('*').eq('id', currentProfile.id).maybeSingle();
  if (!data) return currentProfile;

  const now        = Date.now();
  const isPending  = now < pendingCoinUntil;
  const localCoins = Number(currentProfile.coins) || 0;
  const serverCoins = Number(data.coins) || 0;
  const localGems  = Number(currentProfile.gems) || 0;
  const serverGems = Number(data.gems) || 0;

  const diverged   = (localCoins !== serverCoins) || (localGems !== serverGems);
  const skipCoins  = localOnlyEconomy || (isPending && diverged);

  if (skipCoins) {
    console.warn('[auth] refreshProfile: skip coin/gem overwrite (guard aktif)', {
      localOnlyEconomy, isPending, localCoins, serverCoins, localGems, serverGems,
      pendingFloor: pendingCoinFloor, ttlLeftMs: Math.max(0, pendingCoinUntil - now),
    });
    currentProfile = {
      ...DEFAULTS, ...data,
      coins: currentProfile.coins,
      gems:  currentProfile.gems,
    };
    cacheProfile();
    return currentProfile;
  }

  // Kalau pending sudah sinkron dengan server → bersihkan flag.
  if (isPending && !diverged) {
    clearPendingCoins();
    // Kalau server sudah sinkron & reliable, keluar dari local-only.
    if (localOnlyEconomy && serverCoins >= pendingCoinFloor) clearEconomyLocalOnly();
  }

  currentProfile = { ...DEFAULTS, ...data };
  cacheProfile();
  return currentProfile;
}

export async function addInventoryItem(itemId) {
  if (!currentInventory.includes(itemId)) { currentInventory.push(itemId); cacheProfile(); }
  const sb = getClient();
  if (sb && isServerProfile()) await sb.from('user_inventory').upsert({ user_id: currentProfile.id, item_id: itemId }, { onConflict: 'user_id,item_id', ignoreDuplicates: true });
}
export async function updateProfileStats(patch) {
  if (!currentProfile) return null;
  const safe = {}; for (const k of CLIENT_WRITABLE) if (k in patch) safe[k] = patch[k];
  currentProfile = { ...currentProfile, ...safe }; cacheProfile();
  const sb = getClient();
  if (sb && isServerProfile() && Object.keys(safe).length) { await ensureProfileRow(currentProfile); await sb.from('profiles').update(safe).eq('id', currentProfile.id); }
  return currentProfile;
}
export async function retryConnection() { setServerState('connecting'); return await initAuth(); }