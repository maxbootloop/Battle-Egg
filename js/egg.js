// js/egg.js
// ============================================================================
// BattleEgg Portal - Egg Evolution System (Coin-based Evolve & Devolve)
// ============================================================================
import { EVOLUTION_STAGES, EGG_SKINS } from './config.js';
import { getEggSVG } from './assets/eggs.js';

export function getEvolutionInfo(coins = 0) {
  const safeCoins = Math.max(0, Number(coins) || 0);
  const current =
    EVOLUTION_STAGES.find((s) => safeCoins >= s.minCoins && safeCoins <= s.maxCoins) ||
    EVOLUTION_STAGES[EVOLUTION_STAGES.length - 1];
  const isMax = current.stage === 5;
  const range = isMax ? 1 : current.maxCoins - current.minCoins + 1;
  const progressInStage = isMax ? 100 : Math.min(100, Math.round(((safeCoins - current.minCoins) / range) * 100));
  return { ...current, coins: safeCoins, nextCoins: isMax ? 'MAX' : current.maxCoins + 1, progressPct: progressInStage };
}

export function renderEggSVG(coins = 0, skinId = 'classic', pathId = 'classic') {
  const { stage } = getEvolutionInfo(coins);
  const skin = EGG_SKINS[skinId] || EGG_SKINS.classic;
  return getEggSVG(stage, skin.shell, skin.accent, pathId);
}