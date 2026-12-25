import { getSupabase } from './config.js';
import * as Local from './config.js';

const CACHE_KEY = 'battleegg_remote_config_v1';
let state = { version: 0, loaded: false, merged: null };

export async function loadRemoteConfig({ force = false } = {}) {
  // 1. coba cache dulu supaya boot cepat
  const cached = readCache();
  if (cached && !force) applyMerged(cached);

  const sb = getSupabase();
  if (!sb) return state.merged || Local.EGG_PATHS_CONFIG;

  const [{ data: assets }, { data: events }] = await Promise.all([
    sb.from('game_assets').select('*').eq('status','active').order('sort_order'),
    sb.from('game_events').select('*').eq('status','active'),
  ]);

  const merged = buildMerged(assets || [], events || []);
  writeCache(merged);
  applyMerged(merged);
  state.loaded = true;
  return merged;
}

function buildMerged(assets, events) {
  const byKind = (k) => assets.filter(a => a.kind === k).reduce((o,a) => (o[a.id] = a, o), {});
  return {
    fetchedAt: Date.now(),
    skins:      byKind('egg_skin'),
    petPaths:   byKind('pet_path'),
    accessories:byKind('accessory'),
    cardBacks:  byKind('card_back'),
    attackFx:   byKind('attack_fx'),
    events,
  };
}

function applyMerged(merged) {
  // gabungkan ke objek lokal — DB menang, lokal menjadi fallback kalau id baru belum ada
  Object.assign(Local.EGG_SKINS, mapSkins(merged.skins));
  Object.assign(Local.EGG_PATHS_CONFIG, mapPaths(merged.petPaths));
  Object.assign(Local.ACCESSORIES, mapAcc(merged.accessories));
  // dispatch supaya UI refresh (toko yang sedang terbuka, lobby, dll.)
  window.dispatchEvent(new CustomEvent('battleegg:config', { detail: merged }));
}

function mapSkins(s) { /* petakan field: shell/accent dari meta */ }
function mapPaths(p) { /* id/family/name/stage4Name/stage5Name/rarity/renderType/assetUrl/renderKey */ }
function mapAcc(a)   { /* slot/name/rarity/price_gems/renderType/renderKey */ }

// cache + version check
function readCache(){ try { return JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); } catch { return null; } }
function writeCache(m){ try { localStorage.setItem(CACHE_KEY, JSON.stringify(m)); } catch {} }