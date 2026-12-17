// ============================================================================
// BattleEgg Portal - Bet Settlement, Coin Stakes & Evolve/Devolve Progression
// ============================================================================

import { getSupabase, EGG_SKINS } from './config.js';
import { getCurrentProfile, updateProfileStats } from './auth.js';
import { getEvolutionInfo } from './egg.js';
import { getEggSVG } from './assets/eggs.js';

/**
 * Local fallback bet settlement when Supabase RPC is unavailable.
 */
function settleLocally({ profile, betAmount, placement, totalPlayers, mode, isWinningTeam }) {
  const oldCoins = profile.coins ?? 250;
  const oldStage = getEvolutionInfo(oldCoins).stage;

  let coinDelta = -betAmount;
  let gemsDelta = 0;

  if (mode === '2v2') {
    if (isWinningTeam) {
      coinDelta = betAmount; // win +bet
      gemsDelta = 10;
    } else {
      coinDelta = -betAmount;
    }
  } else {
    if (placement === 1) {
      coinDelta = totalPlayers >= 3 ? Math.round(betAmount * 1.5) : betAmount;
      gemsDelta = 15;
    } else if (placement === 2 && totalPlayers >= 4) {
      coinDelta = Math.round(betAmount * 0.25);
      gemsDelta = 5;
    } else {
      coinDelta = -betAmount;
    }
  }

  let newCoins = Math.max(0, oldCoins + coinDelta);
  let newStage = getEvolutionInfo(newCoins).stage;
  let evolutionStatus = 'same';
  let shieldActive = Boolean(profile.shield_active);

  if (newStage > oldStage) {
    evolutionStatus = 'evolved';
  } else if (newStage < oldStage) {
    if (shieldActive) {
      // Egg Shield saves the egg's stage by keeping minimum coins of oldStage
      const stageFloor = oldStage === 2 ? 500 : oldStage === 3 ? 1500 : oldStage === 4 ? 4000 : 10000;
      newCoins = Math.max(newCoins, stageFloor);
      newStage = oldStage;
      shieldActive = false;
      evolutionStatus = 'shield_saved';
    } else {
      evolutionStatus = 'devolved';
    }
  }

  return {
    coinDelta,
    gemsDelta,
    newCoins,
    newGems: (profile.gems || 0) + gemsDelta,
    oldStage,
    newStage,
    evolutionStatus,
    shieldActive,
  };
}

/**
 * Calls Supabase RPC `settle_bet_match` (or local fallback), updates profile,
 * and shows Match Result + Evolve/Devolve/Shield modals.
 */
export async function processMatchCompletion({ matchConfig, winnerId, durationSeconds = 60, onReplay, onBackToLobby }) {
  const profile = getCurrentProfile();
  if (!profile) return;

  const sorted = [...matchConfig.players].sort((a, b) => {
    if (a.id === winnerId) return -1;
    if (b.id === winnerId) return 1;
    return b.progress - a.progress;
  });

  const myIndex = sorted.findIndex((p) => p.id === profile.id);
  const placement = myIndex >= 0 ? myIndex + 1 : sorted.length;
  const winner = sorted[0];
  const isWinningTeam =
    matchConfig.mode === '2v2' &&
    winner &&
    winner.team &&
    sorted.find((p) => p.id === profile.id)?.team === winner.team;

  const betAmount = matchConfig.betAmount || 50;
  const totalPlayers = sorted.length;
  const oldStage = getEvolutionInfo(profile.coins ?? 250).stage;

  let resultData = null;
  const supabase = getSupabase();

  if (supabase && !String(profile.id).startsWith('local-')) {
    try {
      const { data, error } = await supabase.rpc('settle_bet_match', {
        p_game_type: matchConfig.gameType,
        p_mode: matchConfig.mode,
        p_placement: placement,
        p_bet_amount: betAmount,
        p_total_players: totalPlayers,
        p_duration_seconds: durationSeconds,
        p_is_bot: Boolean(matchConfig.isBotMatch),
      });
      if (!error && data) {
        resultData = {
          coinDelta: data.coin_delta ?? 0,
          gemsDelta: data.gems_delta ?? 0,
          newCoins: data.new_coins ?? profile.coins,
          newGems: data.new_gems ?? profile.gems,
          oldStage,
          newStage: data.new_stage ?? getEvolutionInfo(data.new_coins ?? profile.coins).stage,
          evolutionStatus: data.evolution_status || 'same',
          shieldActive: data.shield_active ?? false,
        };
      }
    } catch (err) {
      console.warn('settle_bet_match RPC fallback to local:', err);
    }
  }

  if (!resultData) {
    resultData = settleLocally({
      profile,
      betAmount,
      placement,
      totalPlayers,
      mode: matchConfig.mode,
      isWinningTeam,
    });
  }

  const isWinner = placement === 1 || isWinningTeam;

  await updateProfileStats({
    coins: resultData.newCoins,
    gems: resultData.newGems,
    shield_active: resultData.shieldActive,
    wins: (profile.wins || 0) + (isWinner ? 1 : 0),
    matches_played: (profile.matches_played || 0) + 1,
  });

  // Render Match Result Modal
  const skin = EGG_SKINS[profile.equipped_egg_skin] || EGG_SKINS.classic;
  const modalResult = document.getElementById('modal-result');

  document.getElementById('result-title').textContent = isWinner
    ? '🏆 Juara 1!'
    : `🏁 Peringkat #${placement}`;
  document.getElementById('result-subtitle').textContent = isWinner
    ? `Taruhan ${betAmount} Koin berhasil dimenangkan!`
    : `${winner?.username || 'Lawan'} mencapai finis lebih dulu.`;

  const coinSign = resultData.coinDelta >= 0 ? '+' : '';
  const coinEl = document.getElementById('result-coins');
  coinEl.textContent = `${coinSign}${resultData.coinDelta} 🪙`;
  coinEl.className = `font-extrabold text-lg ${resultData.coinDelta >= 0 ? 'text-emerald-600' : 'text-rose-600'}`;

  document.getElementById('result-gems').textContent = `+${resultData.gemsDelta} 💎`;
  document.getElementById('result-egg-preview').innerHTML = getEggSVG(resultData.newStage, skin.shell, skin.accent);

  const podiumList = document.getElementById('result-podium-list');
  if (podiumList) {
    podiumList.innerHTML = sorted
      .slice(0, 5)
      .map(
        (p, idx) => `
        <div class="flex items-center justify-between text-xs px-2.5 py-1 rounded-lg ${
          p.id === profile.id ? 'bg-amber-200 font-extrabold' : 'bg-white'
        } border border-slate-800">
          <span>#${idx + 1} ${p.username}</span>
          <span>${p.progress}%</span>
        </div>
      `
      )
      .join('');
  }

  const statusBanner = document.getElementById('result-evolved-banner');
  statusBanner.classList.add('hidden');
  if (resultData.evolutionStatus === 'evolved') {
    statusBanner.className = 'p-2.5 rounded-xl bg-amber-300 border-2 border-slate-800 font-extrabold text-xs';
    statusBanner.textContent = `🎉 EVOLUSI NAIK KE STAGE ${resultData.newStage}!`;
  } else if (resultData.evolutionStatus === 'devolved') {
    statusBanner.className = 'p-2.5 rounded-xl bg-rose-200 border-2 border-slate-800 font-extrabold text-xs text-rose-900';
    statusBanner.textContent = `😢 DEVOLVE! Telur turun ke Stage ${resultData.newStage}`;
  } else if (resultData.evolutionStatus === 'shield_saved') {
    statusBanner.className = 'p-2.5 rounded-xl bg-sky-200 border-2 border-slate-800 font-extrabold text-xs text-sky-900';
    statusBanner.textContent = `🛡️ EGG SHIELD MELINDUNGI TELURMU! Stage ${resultData.newStage} bertahan!`;
  }

  document.getElementById('btn-result-lobby').onclick = () => {
    modalResult.classList.add('hidden');
    onBackToLobby?.();
  };
  document.getElementById('btn-result-replay').onclick = () => {
    modalResult.classList.add('hidden');
    onReplay?.();
  };

  modalResult.classList.remove('hidden');

  if (resultData.evolutionStatus === 'evolved' || resultData.evolutionStatus === 'devolved') {
    showEvolutionModal(resultData.oldStage, resultData.newStage, skin, resultData.evolutionStatus);
  }
}

function showEvolutionModal(oldStage, newStage, skin, status) {
  const modal = document.getElementById('modal-evolution');
  if (!modal) return;

  const isDevolve = status === 'devolved';
  const badge = document.getElementById('evolution-modal-badge');
  const titleHeading = document.getElementById('evolution-modal-heading');
  const stageContainer = document.getElementById('evolution-anim-stage');
  const labelEl = document.getElementById('evolution-stage-label');
  const card = document.getElementById('evolution-modal-card');

  const stageNameMap = {
    1: 'Telur Utuh',
    2: 'Telur Retak',
    3: 'Telur Berkaki Mungil',
    4: 'Anak Dino Bertopi Cangkang',
    5: 'Raja Telur Bersayap',
  };

  badge.textContent = isDevolve ? '⚠️ Devolve!' : '✨ Evolution!';
  titleHeading.textContent = isDevolve ? 'OH TIDAK, DEVOLVE!' : 'EVOLUSI NAIK!';
  card.className = `cutout-card w-full max-w-sm p-6 text-center space-y-4 ${
    isDevolve ? 'bg-rose-100' : 'bg-amber-100'
  }`;
  labelEl.textContent = `Stage ${oldStage} ➔ Stage ${newStage}: ${stageNameMap[newStage] || ''}`;

  stageContainer.className = 'w-32 h-32 mx-auto egg-anim-hit';
  stageContainer.innerHTML = getEggSVG(oldStage, skin.shell, skin.accent);

  modal.classList.remove('hidden');

  setTimeout(() => {
    stageContainer.className = isDevolve
      ? 'w-24 h-24 mx-auto transition-all duration-500 egg-anim-hit'
      : 'w-32 h-32 mx-auto egg-anim-win';
    stageContainer.innerHTML = getEggSVG(newStage, skin.shell, skin.accent);
  }, 900);

  document.getElementById('btn-close-evolution').onclick = () => {
    modal.classList.add('hidden');
  };
}
