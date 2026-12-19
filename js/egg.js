// ============================================================================
// BattleEgg Portal - Sistem Evolusi Telur & Koleksi
// ============================================================================
import {
  EVOLUTION_STAGES,
  EGG_SKINS,
  EGG_PATHS_CONFIG,
  getPathConfig,
  getSkinConfig,
} from './config.js';
import { getEggSVG } from './assets/eggs.js';
import { getCollection, saveCollection, getActivePet, saveActivePet } from './collection.js';
import { wrapWithAccessories } from './accessories.js';

// Hitung informasi evolusi berdasarkan koin (backward compatible)
export function getEvolutionInfo(coins = 0) {
  const safeCoins = Math.max(0, Number(coins) || 0);
  const current =
    EVOLUTION_STAGES.find((s) => safeCoins >= s.minCoins && safeCoins <= s.maxCoins) ||
    EVOLUTION_STAGES[EVOLUTION_STAGES.length - 1];

  const isMax = current.stage === 5;
  const range = isMax ? 1 : current.maxCoins - current.minCoins + 1;
  const progressInStage = isMax
    ? 100
    : Math.min(100, Math.round(((safeCoins - current.minCoins) / range) * 100));

  return {
    ...current,
    coins: safeCoins,
    nextCoins: isMax ? 'MAX' : current.maxCoins + 1,
    progressPct: progressInStage,
  };
}

// Render SVG telur dengan fallback aman untuk path planned/webp
export function renderEggSVG(coins = 0, skinId = 'classic', pathId = 'classic', accessories = null) {
  const { stage } = getEvolutionInfo(coins);
  const skin = getSkinConfig(skinId);
  const path = getPathConfig(pathId);

  let svgHTML = '';

  // Fallback untuk path planned atau webp tanpa asset
  if (path.status === 'planned' || (path.renderType === 'webp' && !path.assetUrl)) {
    svgHTML = getEggSVG(stage, skin.shell, skin.accent, 'classic');
  } else {
    svgHTML = getEggSVG(stage, skin.shell, skin.accent, pathId);
  }

  // Wrap dengan aksesoris jika ada
  if (accessories) {
    return wrapWithAccessories(svgHTML, accessories, stage);
  }

  return svgHTML;
}

// Rekomendasikan path berdasarkan statistik permainan (hybrid trigger)
export function recommendPath(stats = {}) {
  const { games = {}, achievements = {} } = stats;

  // Cozy paths - berdasarkan game favorit
  if (games.frog && games.frog >= 3) return 'capybara';
  if (games.balloon && games.balloon >= 3) return 'duck';
  if (games.blackjack && games.blackjack >= 3) return 'cat';

  // Mythical - berdasarkan achievement langka
  if (achievements.win_streak_10) return 'dragon';
  if (achievements.perfect_game) return 'phoenix';
  if (achievements.cold_streak_5) return 'frost_wolf';

  // Humanoid - berdasarkan achievement epik
  if (achievements.wins_50) return 'paladin';
  if (achievements.poker_straight_flush) return 'dealer';
  if (achievements.combo_15) return 'kitsune';

  // Default
  return 'classic';
}

// Mulai pet baru (aktif)
export function startNewPet(pathId = null, skinId = 'classic', stats = {}) {
  const activePet = getActivePet();

  // Jika sudah ada pet aktif, jangan mulai yang baru
  if (activePet) {
    return { success: false, message: 'Sudah ada pet aktif. Selesaikan dulu atau simpan ke koleksi.' };
  }

  // Jika pathId tidak diberikan, gunakan rekomendasi
  const finalPathId = pathId || recommendPath(stats);
  const pathConfig = getPathConfig(finalPathId);

  // Cek apakah path available (active dan bukan webp tanpa asset)
  if (pathConfig.status !== 'active' || (pathConfig.renderType === 'webp' && !pathConfig.assetUrl)) {
    return { success: false, message: 'Jalur ini belum tersedia. Pilih jalur lain.' };
  }

  const newPet = {
    pathId: finalPathId,
    skinId,
    coins: 0,
    startedAt: Date.now(),
  };

  saveActivePet(newPet);

  return {
    success: true,
    message: `Pet baru dimulai: ${pathConfig.name}`,
    pet: newPet,
  };
}

// Update koin pet aktif
export function updateActivePetCoins(newCoins) {
  const activePet = getActivePet();
  if (!activePet) return null;

  const oldStage = getEvolutionInfo(activePet.coins).stage;
  const newStage = getEvolutionInfo(newCoins).stage;

  activePet.coins = newCoins;
  saveActivePet(activePet);

  // Jika mencapai Stage 5, simpan ke koleksi
  if (newStage === 5 && oldStage < 5) {
    savePetToCollection(activePet);
    clearActivePet();
    return { evolved: true, savedToCollection: true };
  }

  return { evolved: newStage > oldStage, savedToCollection: false };
}

// Simpan pet ke koleksi
export function savePetToCollection(pet) {
  const collection = getCollection();
  const pathConfig = getPathConfig(pet.pathId);
  const skinConfig = getSkinConfig(pet.skinId);

  const collectionEntry = {
    pathId: pet.pathId,
    skinId: pet.skinId,
    pathName: pathConfig.name,
    skinName: skinConfig.name,
    coinsAtCompletion: pet.coins,
    completedAt: Date.now(),
  };

  collection.push(collectionEntry);
  saveCollection(collection);

  return collectionEntry;
}

// Hapus pet aktif
export function clearActivePet() {
  saveActivePet(null);
}

// Cek apakah pet aktif sudah Stage 5
export function isActivePetMaxed() {
  const activePet = getActivePet();
  if (!activePet) return false;

  const { stage } = getEvolutionInfo(activePet.coins);
  return stage === 5;
}

// Hitung devolve (hanya untuk pet aktif)
export function handleDevolve(oldCoins, newCoins) {
  const activePet = getActivePet();
  if (!activePet) return { devolved: false };

  const oldStage = getEvolutionInfo(oldCoins).stage;
  const newStage = getEvolutionInfo(newCoins).stage;

  if (newStage < oldStage) {
    updateActivePetCoins(newCoins);
    return { devolved: true, oldStage, newStage };
  }

  return { devolved: false };
}

// Dapatkan semua pet dalam koleksi
export function getCollectionSummary() {
  const collection = getCollection();
  const summary = {
    total: collection.length,
    byFamily: {},
    byRarity: {},
    recent: collection.slice(-5).reverse(),
  };

  collection.forEach((entry) => {
    const pathConfig = getPathConfig(entry.pathId);

    // Group by family
    if (!summary.byFamily[pathConfig.family]) {
      summary.byFamily[pathConfig.family] = [];
    }
    summary.byFamily[pathConfig.family].push(entry);

    // Group by rarity
    if (!summary.byRarity[pathConfig.rarity]) {
      summary.byRarity[pathConfig.rarity] = [];
    }
    summary.byRarity[pathConfig.rarity].push(entry);
  });

  return summary;
}

// Cek apakah path sudah ada di koleksi
export function isPathInCollection(pathId, skinId = null) {
  const collection = getCollection();

  if (skinId) {
    return collection.some((entry) => entry.pathId === pathId && entry.skinId === skinId);
  }

  return collection.some((entry) => entry.pathId === pathId);
}

// Dapatkan path yang belum dikoleksi
export function getUncollectedPaths() {
  const collection = getCollection();
  const collectedKeys = new Set(collection.map((entry) => `${entry.pathId}:${entry.skinId}`));

  return Object.values(EGG_PATHS_CONFIG)
    .filter((path) => path.status === 'active')
    .filter((path) => !collectedKeys.has(`${path.id}:classic`))
    .map((path) => path.id);
}