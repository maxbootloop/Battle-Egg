// ============================================================================
// BattleEgg Portal - Lapisan konfigurasi tipis di atas runtime bootstrap.
// Menerima Publishable key (sb_publishable_…) maupun anon JWT legacy.
// ============================================================================
const R = (typeof window !== 'undefined' && window.BATTLEEGG_RUNTIME) || {};

export const SUPABASE_URL = R.supabaseUrl || window.BATTLEEGG_SUPABASE_URL || '';
export const SUPABASE_ANON_KEY = R.anonKey || window.BATTLEEGG_SUPABASE_ANON_KEY || '';
export const ANON_KEY_SOURCE = R.keySource || 'unknown';
export const ANON_KEY_KIND = R.keyKind || 'unknown';
export const TELEGRAM_BOT_USERNAME = R.botUsername || '';
export const TELEGRAM_APP_SHORT_NAME = R.appShortName || '';
export const FEATURES = R.features || { telegramPrimary: true, googleLogin: false, guestLogin: true };

export function getProjectRef() {
  if (R.projectRef) return R.projectRef;
  const m = String(SUPABASE_URL).match(/^https?:\/\/([a-z0-9-]+)\./i);
  return m ? m[1] : '';
}

export function isSupabaseConfigured() {
  if (typeof R.configured === 'boolean') return R.configured;
  const urlOk = /^https?:\/\/.+/i.test(SUPABASE_URL) && !SUPABASE_URL.includes('YOUR_');
  const keyOk = Boolean(SUPABASE_ANON_KEY) &&
    !SUPABASE_ANON_KEY.startsWith('PASTE_') &&
    !SUPABASE_ANON_KEY.startsWith('YOUR_') &&
    !SUPABASE_ANON_KEY.startsWith('sb_secret_') &&
    SUPABASE_ANON_KEY.length >= 24;
  return urlOk && keyOk;
}

let _client = null;
export function getSupabase() {
  if (!isSupabaseConfigured() || !window.supabase) return null;
  if (!_client) {
    _client = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
      realtime: { params: { eventsPerSecond: 12 } },
    });
  }
  return _client;
}

export const EVOLUTION_STAGES = R.evolutionStages || [
  { stage: 1, minCoins: 0, maxCoins: 499, name: 'Telur Utuh' },
  { stage: 2, minCoins: 500, maxCoins: 1499, name: 'Telur Retak' },
  { stage: 3, minCoins: 1500, maxCoins: 3999, name: 'Telur Berkaki Mungil' },
  { stage: 4, minCoins: 4000, maxCoins: 9999, name: 'Anak Dino Bertopi Cangkang' },
  { stage: 5, minCoins: 10000, maxCoins: Infinity, name: 'Raja Telur Bersayap' },
];

export const BET_TIERS = R.betTiers || {
  easy: { id: 'easy', label: '🌱 Pemula', betAmount: 50, botIntervalMs: 2000, botMinStep: 1, botMaxStep: 3, botAttackChance: 0.03 },
  normal: { id: 'normal', label: '⚔️ Menengah', betAmount: 200, botIntervalMs: 1600, botMinStep: 3, botMaxStep: 6, botAttackChance: 0.08 },
  hard: { id: 'hard', label: '👑 Sultan', betAmount: 1000, botIntervalMs: 1200, botMinStep: 5, botMaxStep: 9, botAttackChance: 0.15 },
};

export const EGG_SKINS = R.eggSkins || {
  classic: { name: 'Classic Cream', shell: '#FFFDF7', accent: '#FF8A65', price: 0 },
  golden_shell: { name: 'Golden Crown Egg', shell: '#FDE047', accent: '#CA8A04', price: 150 },
  cyber_mint: { name: 'Cyber Mint', shell: '#6EE7B7', accent: '#059669', price: 100 },
  sakura_blush: { name: 'Sakura Blush', shell: '#FBCFE8', accent: '#DB2777', price: 120 },
};

export const COSMETIC_CATALOG = R.cosmeticCatalog || [
  { id: 'classic', category: 'egg_skin', name: 'Classic Cream', description: 'Cangkang telur klasik bersih & ikonik.', price_gems: 0 },
  { id: 'golden_shell', category: 'egg_skin', name: 'Golden Crown Egg', description: 'Cangkang emas berkilau untuk para juara.', price_gems: 150 },
  { id: 'cyber_mint', category: 'egg_skin', name: 'Cyber Mint', description: 'Telur neon mint bergaya retro 2000-an.', price_gems: 100 },
  { id: 'sakura_blush', category: 'egg_skin', name: 'Sakura Blush', description: 'Cangkang merah muda lembut dengan aksen bunga.', price_gems: 120 },
  { id: 'classic', category: 'card_back', name: 'Classic Sky', description: 'Punggung kartu biru langit klasik BattleEgg.', price_gems: 0 },
  { id: 'gold', category: 'card_back', name: 'Golden Star', description: 'Desain kartu emas mewah bermotif bintang.', price_gems: 80 },
  { id: 'galaxy', category: 'card_back', name: 'Galaxy Moon', description: 'Pola malam galaksi dengan bulan sabit.', price_gems: 90 },
  { id: 'freeze', category: 'attack_fx', name: 'Ice Freeze', description: 'Membekukan layar lawan selama 2 detik.', price_gems: 0 },
  { id: 'smoke', category: 'attack_fx', name: 'Ink Smoke', description: 'Menutupi papan lawan dengan asap tebal.', price_gems: 100 },
  { id: 'shuffle', category: 'attack_fx', name: 'Cyclone Shuffle', description: 'Mengguncang & mengacak papan lawan.', price_gems: 140 },
  { id: 'egg_shield', category: 'shield', name: '🛡️ Egg Shield', description: 'Melindungi telurmu dari Devolve saat kalah taruhan (1× pakai).', price_gems: 50 },
];