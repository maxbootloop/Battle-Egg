// js/auth.js
// ============================================================================
// BattleEgg Portal - Auth Telegram-first, server selalu diutamakan.
// ensureProfileRow kini memverifikasi baris profil secara eksplisit sebelum
// dianggap siap, sehingga FK rooms_host_id_fkey tidak pernah dilanggar.
// ============================================================================
import * as CFG from './config.js';
import { isTelegram, getTelegramUser, initTelegram } from './telegram.js';

const R = () => (typeof window !== 'undefined' && window.BATTLEEGG_RUNTIME) || {};
const getClient = () => (typeof CFG.getSupabase === 'function' ? CFG.getSupabase() : null);
const keySource = () => CFG.ANON_KEY_SOURCE || R().keySource || 'unknown';

const CACHE_PROFILE_KEY = 'battleegg_local_profile_v2';
const CACHE_INVENTORY_KEY = 'battleegg_local_inventory_v2';
const DEFAULTS = {
  coins: 250, gems: 120, shield_active: false, wins: 0, matches_played: 0,
  equipped_egg_skin: 'classic', equipped_card_back: 'classic', equipped_attack_fx: 'freeze',
};

let currentProfile = null;
let currentInventory = ['classic', 'freeze'];
let serverState = 'idle';
let lastError = '';
let lastAdvice = '';
let lastTitle = '';
let offlinePractice = false;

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
export function isSupabaseConfigured() {
  return typeof CFG.isSupabaseConfigured === 'function' ? CFG.isSupabaseConfigured() : Boolean(R().configured);
}
export { getTelegramUser };

export function describeError(err) {
  const raw = String((err && err.message) || err || '');
  const low = raw.toLowerCase();
  const status = Number(err && err.status) || 0;
  const code = String(err && err.code || '').toLowerCase();

  if (low.includes('failed to fetch') || low.includes('networkerror') || low.includes('load failed') ||
      low.includes('err_name_not_resolved') || low.includes('err_internet_disconnected') ||
      (err && err.name === 'TypeError')) {
    return {
      title: 'Server tidak dapat dihubungi',
      detail: raw,
      advice: 'Permintaan tidak pernah sampai ke Supabase. Paling sering: project free-tier sedang PAUSED (±7 hari tanpa aktivitas) — buka dashboard Supabase lalu Restore project. Bisa juga internet putus, Brave Shields/ad-block memblokir supabase.co, atau jam perangkat salah. Tekan Diagnosis Jaringan untuk memastikan.',
    };
  }
  if (code.includes('anonymous_provider_disabled') || (low.includes('anonymous') && (low.includes('disabled') || low.includes('not enabled')))) {
    return {
      title: 'Anonymous sign-ins masih OFF',
      detail: raw,
      advice: 'Supabase → Authentication → Sign In / Providers → kartu User Signups → nyalakan "Allow anonymous sign-ins" → Save changes.',
    };
  }
  if (status === 401 || status === 403 || low.includes('invalid api key') || low.includes('invalid jwt') || low.includes('jwt expired')) {
    return { title: 'Anon key ditolak', detail: raw, advice: 'Salin ulang anon public key dari Project Settings → API ke js/credentials.js. Pastikan bukan service_role key.' };
  }
  if (status === 429 || low.includes('rate limit') || low.includes('too many')) {
    return { title: 'Terlalu banyak percobaan', detail: raw, advice: 'Tunggu ±1 menit lalu tekan Coba Lagi. Batas percobaan login Supabase sedang tercapai.' };
  }
  if (low.includes('relation') && low.includes('does not exist')) {
    return { title: 'Tabel belum dibuat', detail: raw, advice: 'Jalankan supabase/repair_profiles_rooms.sql di Supabase SQL Editor.' };
  }
  if (code === '23503' || low.includes('foreign key') || low.includes('rooms_host_id_fkey')) {
    return {
      title: 'Profil belum terdaftar di server',
      detail: raw,
      advice: 'Baris profil untuk akun ini belum ada di tabel profiles. Jalankan supabase/repair_profiles_rooms.sql di Supabase SQL Editor (sekali), lalu masuk ulang.',
    };
  }
  return { title: 'Gagal masuk', detail: raw, advice: 'Tekan Coba Lagi. Bila berulang, buka Diagnosis Jaringan untuk melihat langkah mana yang gagal.' };
}

function cacheProfile() {
  try {
    if (currentProfile) localStorage.setItem(CACHE_PROFILE_KEY, JSON.stringify(currentProfile));
    localStorage.setItem(CACHE_INVENTORY_KEY, JSON.stringify(currentInventory));
  } catch { /* quota */ }
}

function loadCachedInventory() {
  try {
    const inv = JSON.parse(localStorage.getItem(CACHE_INVENTORY_KEY) || 'null');
    if (Array.isArray(inv) && inv.length) return inv.filter((x) => typeof x === 'string');
  } catch { /* noop */ }
  return ['classic', 'freeze'];
}

function requireClient() {
  const sb = getClient();
  if (!sb) {
    const issue = R().keyIssue;
    const hint = !window.supabase
      ? 'Library Supabase gagal dimuat dari CDN. Periksa koneksi lalu tekan Coba Lagi.'
      : issue || 'Konfigurasi server tidak lengkap. Isi js/credentials.js.';
    setServerState('error', hint, hint, 'Konfigurasi belum siap');
    throw new ServerError(hint, hint, 'Konfigurasi belum siap');
  }
  return sb;
}

export async function initAuth() {
  offlinePractice = false;
  setServerState('connecting');
  initTelegram();

  if (isTelegram()) {
    const u = getTelegramUser();
    return await loginWithTelegram(window.Telegram.WebApp.initData, u?.username || u?.first_name || 'TG_Egg', u?.id || null);
  }

  const sb = requireClient();
  try {
    const { data, error } = await sb.auth.getSession();
    if (error) throw error;
    if (data?.session?.user) return await ensureServerProfile(data.session.user);
    setServerState('online');
    return null;
  } catch (err) {
    const d = describeError(err);
    setServerState('error', d.detail, d.advice, d.title);
    throw new ServerError(d.detail, d.advice, d.title);
  }
}

async function fetchCatalogIds(sb) {
  try {
    const { data } = await sb.from('cosmetic_items').select('id');
    return Array.isArray(data) ? data.map((r) => r.id) : null;
  } catch { return null; }
}

function profileSeed(user, extra = {}) {
  const username = extra.username || user.user_metadata?.username || user.user_metadata?.full_name
    || user.email?.split('@')[0] || 'Player';
  return {
    id: user.id,
    username,
    auth_provider: extra.auth_provider || user.app_metadata?.provider || 'guest',
    telegram_id: extra.telegram_id ?? null,
    ...DEFAULTS,
  };
}

async function insertProfileVerified(sb, seed) {
  const { error: insErr } = await sb.from('profiles').insert(seed);
  if (insErr && insErr.code !== '23505') {
    const d = describeError(insErr);
    setServerState('error', d.detail, d.advice, d.title);
    throw new ServerError(d.detail, d.advice, d.title);
  }
  const { data: verified, error: verErr } = await sb.from('profiles').select('*').eq('id', seed.id).maybeSingle();
  if (verErr || !verified) {
    const advice = 'Baris profil tidak terbentuk. Jalankan supabase/repair_profiles_rooms.sql di SQL Editor.';
    setServerState('error', 'Profil tidak terbentuk', advice, 'Profil belum siap');
    throw new ServerError('Profil tidak terbentuk', advice, 'Profil belum siap');
  }
  return verified;
}

async function ensureServerProfile(user, extra = {}) {
  const sb = requireClient();
  let { data: profile, error } = await sb.from('profiles').select('*').eq('id', user.id).maybeSingle();
  if (error) {
    const d = describeError(error);
    setServerState('error', d.detail, d.advice, d.title);
    throw new ServerError(d.detail, d.advice, d.title);
  }

  if (!profile) {
    profile = await insertProfileVerified(sb, profileSeed(user, extra));
  } else if (extra.telegram_id && !profile.telegram_id) {
    await sb.from('profiles').update({ telegram_id: extra.telegram_id }).eq('id', user.id);
    profile.telegram_id = extra.telegram_id;
  }

  currentProfile = { ...DEFAULTS, ...profile };
  offlinePractice = false;

  const catalog = await fetchCatalogIds(sb);
  const defaults = ['classic', 'freeze'].filter((id) => !catalog || catalog.includes(id));
  const { data: inv } = await sb.from('user_inventory').select('item_id').eq('user_id', user.id);
  if (inv && inv.length) {
    currentInventory = inv.map((r) => r.item_id);
  } else {
    currentInventory = defaults;
    if (defaults.length) {
      await sb.from('user_inventory').upsert(
        defaults.map((item_id) => ({ user_id: user.id, item_id })),
        { onConflict: 'user_id,item_id', ignoreDuplicates: true }
      );
    }
  }

  cacheProfile();
  setServerState('online');
  return currentProfile;
}

export async function ensureProfileRow(profile = currentProfile) {
  const sb = getClient();
  if (!sb || !profile || String(profile.id).startsWith('local-')) return false;

  const { data: existing, error: selErr } = await sb.from('profiles').select('id').eq('id', profile.id).maybeSingle();
  if (selErr) return false;
  if (existing?.id) return true;

  const seed = {
    id: profile.id,
    username: profile.username || 'Player',
    auth_provider: profile.auth_provider || 'guest',
    telegram_id: profile.telegram_id ?? null,
    coins: profile.coins ?? 250,
    gems: profile.gems ?? 120,
    shield_active: Boolean(profile.shield_active),
    wins: profile.wins || 0,
    matches_played: profile.matches_played || 0,
    equipped_egg_skin: profile.equipped_egg_skin || 'classic',
    equipped_card_back: profile.equipped_card_back || 'classic',
    equipped_attack_fx: profile.equipped_attack_fx || 'freeze',
  };
  const { error: insErr } = await sb.from('profiles').insert(seed);
  if (insErr && insErr.code !== '23505') return false;

  const { data: verified } = await sb.from('profiles').select('id').eq('id', profile.id).maybeSingle();
  return Boolean(verified?.id);
}

export async function loginWithTelegram(initData, displayName, telegramId) {
  const sb = requireClient();
  try {
    const { data, error } = await sb.functions.invoke('telegram-auth', { body: { initData } });
    if (!error && data?.session?.access_token) {
      const { error: setErr } = await sb.auth.setSession({
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
      });
      if (setErr) throw setErr;
      const { data: userData } = await sb.auth.getUser();
      if (userData?.user) {
        return await ensureServerProfile(userData.user, { username: displayName, auth_provider: 'telegram', telegram_id: telegramId });
      }
    }
  } catch (err) {
    const d = describeError(err);
    if (d.title === 'Server tidak dapat dihubungi') {
      setServerState('error', d.detail, d.advice, d.title);
      throw new ServerError(d.detail, d.advice, d.title);
    }
    console.warn('telegram-auth belum aktif, memakai sesi server anonim bertanda Telegram:', err);
  }

  const { data: sessionData } = await sb.auth.getSession();
  if (sessionData?.session?.user) {
    return await ensureServerProfile(sessionData.session.user, { username: displayName, auth_provider: 'telegram', telegram_id: telegramId });
  }
  const { data, error } = await sb.auth.signInAnonymously({
    options: { data: { username: displayName, auth_provider: 'telegram', telegram_id: telegramId } },
  });
  if (error || !data?.user) {
    const d = describeError(error || new Error('Tidak ada user'));
    setServerState('error', d.detail, d.advice, d.title);
    throw new ServerError(d.detail, d.advice, d.title);
  }
  return await ensureServerProfile(data.user, { username: displayName, auth_provider: 'telegram', telegram_id: telegramId });
}

export async function loginAsGuest() {
  const sb = requireClient();
  setServerState('connecting');
  const { data, error } = await sb.auth.signInAnonymously({
    options: { data: { username: 'Guest_' + Math.floor(1000 + Math.random() * 9000), auth_provider: 'guest' } },
  });
  if (error || !data?.user) {
    const d = describeError(error || new Error('Tidak ada user'));
    setServerState('error', d.detail, d.advice, d.title);
    throw new ServerError(d.detail, d.advice, d.title);
  }
  return await ensureServerProfile(data.user);
}

export function startOfflinePractice() {
  offlinePractice = true;
  currentInventory = loadCachedInventory();
  currentProfile = {
    id: 'local-' + Math.random().toString(36).slice(2, 10),
    username: 'Latihan_' + Math.floor(100 + Math.random() * 900),
    auth_provider: 'offline',
    telegram_id: getTelegramUser()?.id || null,
    ...DEFAULTS,
  };
  cacheProfile();
  setServerState('offline', 'Server tidak terjangkau — mode latihan lokal aktif.', 'Progres latihan tidak disimpan ke server dan room multiplayer ditutup sampai server pulih.', 'Latihan Offline');
  return currentProfile;
}

export async function loginWithGoogle() {
  const sb = requireClient();
  const { error } = await sb.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: window.location.origin + window.location.pathname },
  });
  if (error) throw error;
}

export async function logout() {
  const sb = getClient();
  if (sb) { try { await sb.auth.signOut(); } catch { /* noop */ } }
  try {
    localStorage.removeItem(CACHE_PROFILE_KEY);
    localStorage.removeItem(CACHE_INVENTORY_KEY);
  } catch { /* noop */ }
  currentProfile = null;
  currentInventory = ['classic', 'freeze'];
  offlinePractice = false;
  setServerState('online');
}

export function getCurrentProfile() { return currentProfile; }
export function getInventory() { return currentInventory; }
export function isServerProfile() { return Boolean(currentProfile && !String(currentProfile.id).startsWith('local-')); }

export async function addInventoryItem(itemId) {
  if (!currentInventory.includes(itemId)) {
    currentInventory.push(itemId);
    cacheProfile();
  }
  const sb = getClient();
  if (sb && isServerProfile()) {
    await sb.from('user_inventory').upsert(
      { user_id: currentProfile.id, item_id: itemId },
      { onConflict: 'user_id,item_id', ignoreDuplicates: true }
    );
  }
}

export async function updateProfileStats(patch) {
  if (!currentProfile) return null;
  currentProfile = { ...currentProfile, ...patch };
  cacheProfile();
  const sb = getClient();
  if (sb && isServerProfile()) {
    await ensureProfileRow(currentProfile);
    await sb.from('profiles').update(patch).eq('id', currentProfile.id);
  }
  return currentProfile;
}

export async function retryConnection() {
  setServerState('connecting');
  return await initAuth();
}