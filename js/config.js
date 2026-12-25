// js/config.js
// ============================================================================
// BattleEgg Portal - Konfigurasi Lengkap (LAMA + BARU)
// Gabungan: runtime Supabase, BET_TIERS, EGG_SKINS, COSMETIC_CATALOG,
// EVOLUTION_STAGES + sistem baru (EGG_FAMILIES, EGG_PATHS_CONFIG, ACCESSORIES).
//
// UPDATE:
//  - Tambah 2 planned cozy path: shiba, axolotl (sesuai TASK SPEC B.1)
//  - Tambah field `id` di tiap EGG_SKINS untuk konsistensi lookup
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

// ==================== EVOLUTION STAGES (LAMA) ====================
export const EVOLUTION_STAGES = R.evolutionStages || [
  { stage: 1, minCoins: 0, maxCoins: 499, name: 'Telur Utuh' },
  { stage: 2, minCoins: 500, maxCoins: 1499, name: 'Telur Retak' },
  { stage: 3, minCoins: 1500, maxCoins: 3999, name: 'Telur Berkaki Mungil' },
  { stage: 4, minCoins: 4000, maxCoins: 9999, name: 'Anak Dino Bertopi Cangkang' },
  { stage: 5, minCoins: 10000, maxCoins: Infinity, name: 'Raja Telur Bersayap' },
];

// ==================== BET TIERS (LAMA) ====================
export const BET_TIERS = R.betTiers || {
  easy:   { id: 'easy',   label: '🌱 Pemula',    betAmount: 50,   botIntervalMs: 2000, botMinStep: 1, botMaxStep: 3, botAttackChance: 0.03 },
  normal: { id: 'normal', label: '⚔️ Menengah',  betAmount: 200,  botIntervalMs: 1600, botMinStep: 3, botMaxStep: 6, botAttackChance: 0.08 },
  hard:   { id: 'hard',   label: '👑 Sultan',    betAmount: 1000, botIntervalMs: 1200, botMinStep: 5, botMaxStep: 9, botAttackChance: 0.15 },
};

// ==================== EGG SKINS (LAMA + rarity + id) ====================
export const EGG_SKINS = R.eggSkins || {
  classic:       { id: 'classic',       name: 'Classic Cream',      shell: '#FFFDF7', accent: '#FF8A65', price: 0,   rarity: 'common' },
  golden_shell:  { id: 'golden_shell',  name: 'Golden Crown Egg',   shell: '#FDE047', accent: '#CA8A04', price: 150, rarity: 'rare' },
  cyber_mint:    { id: 'cyber_mint',    name: 'Cyber Mint',         shell: '#6EE7B7', accent: '#059669', price: 120, rarity: 'epic' },
  sakura_blush:  { id: 'sakura_blush',  name: 'Sakura Blush',       shell: '#FBCFE8', accent: '#DB2777', price: 300, rarity: 'legendary' },
};

// ==================== COSMETIC CATALOG (LAMA) ====================
export const COSMETIC_CATALOG = R.cosmeticCatalog || [
  { id: 'classic',       category: 'egg_skin',  name: 'Classic Cream',    description: 'Cangkang telur klasik bersih & ikonik.',                  price_gems: 0 },
  { id: 'golden_shell',  category: 'egg_skin',  name: 'Golden Crown Egg', description: 'Cangkang emas berkilau untuk para juara.',                price_gems: 150 },
  { id: 'cyber_mint',    category: 'egg_skin',  name: 'Cyber Mint',       description: 'Telur neon mint bergaya retro 2000-an.',                  price_gems: 100 },
  { id: 'sakura_blush',  category: 'egg_skin',  name: 'Sakura Blush',     description: 'Cangkang merah muda lembut dengan aksen bunga.',          price_gems: 120 },
  { id: 'classic',       category: 'card_back', name: 'Classic Sky',      description: 'Punggung kartu biru langit klasik BattleEgg.',             price_gems: 0 },
  { id: 'gold',          category: 'card_back', name: 'Golden Star',      description: 'Desain kartu emas mewah bermotif bintang.',               price_gems: 80 },
  { id: 'galaxy',        category: 'card_back', name: 'Galaxy Moon',      description: 'Pola malam galaksi dengan bulan sabit.',                  price_gems: 90 },
  { id: 'freeze',        category: 'attack_fx', name: 'Ice Freeze',       description: 'Membekukan layar lawan selama 2 detik.',                  price_gems: 0 },
  { id: 'smoke',         category: 'attack_fx', name: 'Ink Smoke',        description: 'Menutupi papan lawan dengan asap tebal.',                 price_gems: 100 },
  { id: 'shuffle',       category: 'attack_fx', name: 'Cyclone Shuffle',  description: 'Mengguncang & mengacak papan lawan.',                     price_gems: 140 },
  { id: 'egg_shield',    category: 'shield',    name: '🛡️ Egg Shield',   description: 'Melindungi telurmu dari Devolve saat kalah taruhan (1× pakai).', price_gems: 50 },
];

// ==================== EGG FAMILIES (BARU) ====================
export const EGG_FAMILIES = {
  cozy: {
    id: 'cozy',
    name: 'Keluarga Cozy',
    description: 'Pet lucu dan nyaman, cocok untuk semua pemain',
    status: 'active',
  },
  mythical: {
    id: 'mythical',
    name: 'Keluarga Mythical',
    description: 'Makhluk legendaris dengan kekuatan mistis',
    status: 'planned',
  },
  humanoid: {
    id: 'humanoid',
    name: 'Keluarga Humanoid',
    description: 'Karakter chibi dengan kepribadian unik',
    status: 'planned',
  },
};

// ==================== EGG PATHS CONFIG (BARU) ====================
export const EGG_PATHS_CONFIG = {
  // ========== COZY (ACTIVE) ==========
  classic: {
    id: 'classic', family: 'cozy', name: 'Dragon Master',
    stage4Name: 'Anak Dino Bertopi Cangkang', stage5Name: 'Dragon Master',
    triggerRule: 'default', rarity: 'common', status: 'active', renderType: 'svg', assetUrl: null,
    description: 'Jalur klasik untuk semua pemain. Evolusi menjadi naga legendaris.',
  },
  capybara: {
    id: 'capybara', family: 'cozy', name: 'Capybara Onsen',
    stage4Name: 'Tunas Capybara', stage5Name: 'Onsen Capybara',
    triggerRule: 'game:frog>3', rarity: 'rare', status: 'active', renderType: 'svg', assetUrl: null,
    description: 'Capybara santai berendam di onsen. Unlock: main Frog 3+ kali.',
  },
  duck: {
    id: 'duck', family: 'cozy', name: 'Gentleduck',
    stage4Name: 'Tunas Bebek', stage5Name: 'Gentleduck Berdasi',
    triggerRule: 'game:balloon>3', rarity: 'rare', status: 'active', renderType: 'svg', assetUrl: null,
    description: 'Bebek sopan dengan dasi kupu-kupu. Unlock: main Balloon 3+ kali.',
  },
  cat: {
    id: 'cat', family: 'cozy', name: 'Lucky Maneki Cat',
    stage4Name: 'Tunas Kucing', stage5Name: 'Maneki Neko',
    triggerRule: 'game:blackjack>3', rarity: 'rare', status: 'active', renderType: 'svg', assetUrl: null,
    description: 'Kucing keberuntungan pembawa rejeki. Unlock: main Blackjack 3+ kali.',
  },

  // ========== COZY (PLANNED EXPANSION) ==========
  shiba: {
    id: 'shiba', family: 'cozy', name: 'Toast Shiba / Banker Corgi',
    stage4Name: 'Tunas Shiba', stage5Name: 'Toast Shiba',
    triggerRule: 'game:poker>3', rarity: 'rare', status: 'planned', renderType: 'svg', assetUrl: null,
    description: 'Anjing shiba memanggang roti. Unlock: main Poker 3+ kali.',
  },
  axolotl: {
    id: 'axolotl', family: 'cozy', name: 'Bubble Frog / Royal Axolotl',
    stage4Name: 'Tunas Axolotl', stage5Name: 'Royal Axolotl',
    triggerRule: 'game:mole>3', rarity: 'rare', status: 'planned', renderType: 'svg', assetUrl: null,
    description: 'Axolotl gelembung kerajaan. Unlock: main Whack-a-Mole 3+ kali.',
  },

  // ========== MYTHICAL (PLANNED) ==========
  dragon: {
    id: 'dragon', family: 'mythical', name: 'Mini Emperor Dragon',
    stage4Name: 'Anak Naga Bertopi Cangkang', stage5Name: 'Emperor Dragon',
    triggerRule: 'achievement:win_streak_10', rarity: 'epic', status: 'planned', renderType: 'svg', assetUrl: null,
    description: 'Naga kaisar dengan mahkota emas. Unlock: win streak 10+.',
  },
  phoenix: {
    id: 'phoenix', family: 'mythical', name: 'Celestial Phoenix',
    stage4Name: 'Anak Phoenix Berjambul Api', stage5Name: 'Phoenix Langit',
    triggerRule: 'achievement:perfect_game', rarity: 'legendary', status: 'planned', renderType: 'svg', assetUrl: null,
    description: 'Phoenix abadi dengan sayap api. Unlock: perfect game (100% tanpa miss).',
  },
  frost_wolf: {
    id: 'frost_wolf', family: 'mythical', name: 'Glacial Fenrir',
    stage4Name: 'Anak Serigala Es', stage5Name: 'Fenrir Beku',
    triggerRule: 'achievement:cold_streak_5', rarity: 'epic', status: 'planned', renderType: 'svg', assetUrl: null,
    description: 'Serigala es dari utara. Unlock: 5 serangan freeze sukses.',
  },

  // ========== HUMANOID (PLANNED) ==========
  paladin: {
    id: 'paladin', family: 'humanoid', name: 'Ace Paladin',
    stage4Name: 'Chibi Berhelm Cangkang', stage5Name: 'Paladin Juara',
    triggerRule: 'achievement:wins_50', rarity: 'epic', status: 'planned', renderType: 'webp', assetUrl: null,
    description: 'Ksatria pelindung dengan armor emas. Unlock: 50 kemenangan total.',
  },
  dealer: {
    id: 'dealer', family: 'humanoid', name: 'Arcane Dealer',
    stage4Name: 'Chibi Penyihir Mini', stage5Name: 'Dealer Mistis',
    triggerRule: 'achievement:poker_straight_flush', rarity: 'legendary', status: 'planned', renderType: 'webp', assetUrl: null,
    description: 'Penyihir kartu dengan kekuatan sihir. Unlock: Straight Flush di Poker.',
  },
  kitsune: {
    id: 'kitsune', family: 'humanoid', name: 'Sakura Kitsune',
    stage4Name: 'Chibi Telinga Rubah', stage5Name: 'Kitsune Sakura',
    triggerRule: 'achievement:combo_15', rarity: 'legendary', status: 'planned', renderType: 'webp', assetUrl: null,
    description: 'Rubah spirit dengan bunga sakura. Unlock: combo 15+ dalam satu match.',
  },
};

// ==================== SKIN RARITIES (BARU) ====================
export const SKIN_RARITIES = {
  common:    { id: 'common',    name: 'Common',    color: '#94A3B8', price: 0 },
  rare:      { id: 'rare',      name: 'Rare',      color: '#3B82F6', price: 50 },
  epic:      { id: 'epic',      name: 'Epic',      color: '#A855F7', price: 120 },
  legendary: { id: 'legendary', name: 'Legendary', color: '#F59E0B', price: 300 },
};

// ==================== ACCESSORIES (BARU) ====================
export const ACCESSORIES = {
  // ---------- AURA ----------
  fire_ring:      { id: 'fire_ring',      slot: 'aura',     name: 'Cincin Api',           description: 'Lingkaran api berputar di belakang pet',           rarity: 'rare',      price: 80,  renderType: 'svg' },
  sakura_petals:  { id: 'sakura_petals',  slot: 'aura',     name: 'Kelopak Sakura',       description: 'Kelopak bunga sakura berjatuhan',                rarity: 'epic',      price: 150, renderType: 'svg' },
  lightning_bolt: { id: 'lightning_bolt', slot: 'aura',     name: 'Petir Kilat',          description: 'Sambaran petir di sekitar pet',                  rarity: 'legendary', price: 300, renderType: 'svg' },
  magic_circle:   { id: 'magic_circle',   slot: 'aura',     name: 'Lingkaran Sihir',      description: 'Lingkaran rune mistis berputar',                 rarity: 'legendary', price: 350, renderType: 'svg' },
  // ---------- FLOATING ----------
  floating_coins:    { id: 'floating_coins',    slot: 'floating', name: 'Koin Melayang',        description: 'Koin emas melayang di sekitar pet',                 rarity: 'rare',      price: 100, renderType: 'svg' },
  royal_flush:       { id: 'royal_flush',       slot: 'floating', name: 'Kartu Royal Flush',    description: 'Kartu poker melayang dengan efek kilau',            rarity: 'epic',      price: 200, renderType: 'svg' },
  mahjong_gold:      { id: 'mahjong_gold',      slot: 'floating', name: 'Ubin Mahjong Emas',    description: 'Ubin mahjong emas berputar',                        rarity: 'epic',      price: 180, renderType: 'svg' },
  win_streak_stars:  { id: 'win_streak_stars',  slot: 'floating', name: 'Bintang Win Streak',   description: 'Bintang emas berkilau (jumlah = win streak)',       rarity: 'legendary', price: 400, renderType: 'svg' },
  // ---------- PEDESTAL ----------
  poker_chips:   { id: 'poker_chips',   slot: 'pedestal', name: 'Tumpukan Chip Poker', description: 'Tumpukan chip kasino sebagai alas',   rarity: 'rare', price: 120, renderType: 'svg' },
  red_carpet:    { id: 'red_carpet',    slot: 'pedestal', name: 'Karpet Merah',        description: 'Karpet merah mewah untuk sang juara', rarity: 'epic', price: 200, renderType: 'svg' },
  golden_cloud:  { id: 'golden_cloud',  slot: 'pedestal', name: 'Awan Emas',           description: 'Awan emas lembut sebagai alas',       rarity: 'epic', price: 220, renderType: 'svg' },
  wooden_podium: { id: 'wooden_podium', slot: 'pedestal', name: 'Podium Kayu',         description: 'Podium kayu klasik dengan ukiran',    rarity: 'rare', price: 90,  renderType: 'svg' },
};

// ==================== HELPERS (BARU) ====================
export function getPathConfig(pathId)     { return EGG_PATHS_CONFIG[pathId] || EGG_PATHS_CONFIG.classic; }
export function getSkinConfig(skinId)     { return EGG_SKINS[skinId]        || EGG_SKINS.classic; }
export function getRarityConfig(rarity)   { return SKIN_RARITIES[rarity]    || SKIN_RARITIES.common; }
export function getAccessoryConfig(id)    { return ACCESSORIES[id]          || null; }
export function getFamilyConfig(famId)    { return EGG_FAMILIES[famId]      || EGG_FAMILIES.cozy; }
export function getActivePaths()          { return Object.values(EGG_PATHS_CONFIG).filter((p) => p.status === 'active'); }
export function getPlannedPaths()         { return Object.values(EGG_PATHS_CONFIG).filter((p) => p.status === 'planned'); }
export function getPathsByFamily(famId)   { return Object.values(EGG_PATHS_CONFIG).filter((p) => p.family === famId); }
export function getAccessoriesBySlot(sl)  { return Object.values(ACCESSORIES).filter((a) => a.slot === sl); }