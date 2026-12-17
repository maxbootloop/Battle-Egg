// js/progression.js
// ============================================================================
// BattleEgg Portal - Bet Settlement via economy adapter (server-authoritative).
// ============================================================================
import { EGG_SKINS } from './config.js';
import { getCurrentProfile } from './auth.js';
import { getEvolutionInfo } from './egg.js';
import { getEggSVG } from './assets/eggs.js';
import { settleMatch } from './economy.js';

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
  const isWinningTeam = matchConfig.mode === '2v2' && winner && winner.team &&
    sorted.find((p) => p.id === profile.id)?.team === winner.team;

  const resultData = await settleMatch({
    matchKey: matchConfig.matchKey,
    placement, totalPlayers: sorted.length,
    mode: matchConfig.mode, isWinningTeam,
    betAmount: matchConfig.betAmount || 50,
  });

  const isWinner = placement === 1 || isWinningTeam;
  const skin = EGG_SKINS[profile.equipped_egg_skin] || EGG_SKINS.classic;
  const modalResult = document.getElementById('modal-result');

  document.getElementById('result-title').textContent = isWinner ? '🏆 Juara 1!' : `🏁 Peringkat #${placement}`;
  document.getElementById('result-subtitle').textContent = isWinner
    ? `Taruhan ${matchConfig.betAmount || 50} Koin berhasil dimenangkan!`
    : `${winner?.username || 'Lawan'} mencapai finis lebih dulu.`;

  const coinSign = resultData.coinDelta >= 0 ? '+' : '';
  const coinEl = document.getElementById('result-coins');
  coinEl.textContent = `${coinSign}${resultData.coinDelta} 🪙`;
  coinEl.className = `font-extrabold text-lg ${resultData.coinDelta >= 0 ? 'text-emerald-600' : 'text-rose-600'}`;
  const gemSign = resultData.gemsDelta >= 0 ? '+' : '';
  const gemEl = document.getElementById('result-gems');
  gemEl.textContent = `${gemSign}${resultData.gemsDelta} 💎`;
  gemEl.className = `font-extrabold text-lg ${resultData.gemsDelta >= 0 ? 'text-purple-600' : 'text-rose-600'}`;
  document.getElementById('result-egg-preview').innerHTML = getEggSVG(resultData.newStage, skin.shell, skin.accent);

  const podiumList = document.getElementById('result-podium-list');
  if (podiumList) {
    podiumList.innerHTML = sorted.slice(0, 5).map((p, idx) => `
      <div class="flex items-center justify-between text-xs px-2.5 py-1 rounded-lg ${p.id === profile.id ? 'bg-amber-200 font-extrabold' : 'bg-white'} border border-slate-800">
        <span>#${idx + 1} ${p.username}</span><span>${Math.round(p.progress)}%</span>
      </div>`).join('');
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

  document.getElementById('btn-result-lobby').onclick = () => { modalResult.classList.add('hidden'); onBackToLobby?.(); };
  document.getElementById('btn-result-replay').onclick = () => { modalResult.classList.add('hidden'); onReplay?.(); };
  modalResult.classList.remove('hidden');

  if (resultData.evolutionStatus === 'evolved' || resultData.evolutionStatus === 'devolved') {
    showEvolutionModal(resultData.oldStage, resultData.newStage, skin, resultData.evolutionStatus);
  }
}

function showEvolutionModal(oldStage, newStage, skin, status) {
  const modal = document.getElementById('modal-evolution');
  if (!modal) return;
  const isDevolve = status === 'devolved';
  const stageNameMap = { 1: 'Telur Utuh', 2: 'Telur Retak', 3: 'Telur Berkaki Mungil', 4: 'Anak Dino Bertopi Cangkang', 5: 'Raja Telur Bersayap' };
  document.getElementById('evolution-modal-badge').textContent = isDevolve ? '⚠️ Devolve!' : '✨ Evolution!';
  document.getElementById('evolution-modal-heading').textContent = isDevolve ? 'OH TIDAK, DEVOLVE!' : 'EVOLUSI NAIK!';
  document.getElementById('evolution-modal-card').className = `cutout-card w-full max-w-sm p-6 text-center space-y-4 ${isDevolve ? 'bg-rose-100' : 'bg-amber-100'}`;
  document.getElementById('evolution-stage-label').textContent = `Stage ${oldStage} ➔ Stage ${newStage}: ${stageNameMap[newStage] || ''}`;
  const stageContainer = document.getElementById('evolution-anim-stage');
  stageContainer.className = 'w-32 h-32 mx-auto egg-anim-hit';
  stageContainer.innerHTML = getEggSVG(oldStage, skin.shell, skin.accent);
  modal.classList.remove('hidden');
  setTimeout(() => {
    stageContainer.className = isDevolve ? 'w-24 h-24 mx-auto transition-all duration-500 egg-anim-hit' : 'w-32 h-32 mx-auto transition-all duration-500 egg-anim-win';
    stageContainer.innerHTML = getEggSVG(newStage, skin.shell, skin.accent);
  }, 900);
  document.getElementById('btn-close-evolution').onclick = () => modal.classList.add('hidden');
}