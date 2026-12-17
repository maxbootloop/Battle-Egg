// js/economy.js
// ============================================================================
// BattleEgg Portal - FASE 3a: adapter ekonomi server-authoritative.
// RPC-first (place_bet / settle_bet_match / purchase_item / claim_bailout),
// dengan fallback lokal yang wajar bila SQL belum dijalankan.
// ============================================================================
import { getSupabase } from './config.js';
import { getCurrentProfile, setLocalBalances, refreshProfile, addInventoryItem } from './auth.js';
import { getEvolutionInfo } from './egg.js';

function localSettle({ profile, betAmount, placement, totalPlayers, mode, isWinningTeam }) {
  const oldCoins = profile.coins ?? 250;
  const oldGems = profile.gems ?? 0;
  const oldStage = getEvolutionInfo(oldCoins).stage;
  let coinDelta = -betAmount, gemsDelta = 0;
  if (mode === '2v2') {
    if (isWinningTeam) { coinDelta = betAmount; gemsDelta = 10; } else { coinDelta = -betAmount; }
  } else if (placement === 1) {
    coinDelta = totalPlayers >= 3 ? Math.round(betAmount * 1.5) : betAmount; gemsDelta = 15;
  } else if (placement === 2 && totalPlayers >= 4) {
    coinDelta = Math.round(betAmount * 0.25); gemsDelta = 5;
  }
  let newCoins = Math.max(0, oldCoins + coinDelta);
  let newGems = Math.max(0, oldGems + gemsDelta);
  let newStage = getEvolutionInfo(newCoins).stage;
  let evolutionStatus = 'same';
  let shieldActive = Boolean(profile.shield_active);
  if (newStage > oldStage) evolutionStatus = 'evolved';
  else if (newStage < oldStage) {
    if (shieldActive) {
      const floor = oldStage === 2 ? 500 : oldStage === 3 ? 1500 : oldStage === 4 ? 4000 : 10000;
      newCoins = Math.max(newCoins, floor); newStage = oldStage; shieldActive = false;
      evolutionStatus = 'shield_saved';
    } else evolutionStatus = 'devolved';
  }
  return {
    coinDelta: newCoins - oldCoins, gemsDelta: newGems - oldGems,
    newCoins, newGems, oldStage, newStage, evolutionStatus, shieldActive,
  };
}

export async function placeBet(matchKey, amount) {
  const sb = getSupabase();
  const profile = getCurrentProfile();
  if (sb && profile && !String(profile.id).startsWith('local-')) {
    try {
      const { data, error } = await sb.rpc('place_bet', { p_match_key: matchKey, p_amount: amount });
      if (!error && data?.ok) { setLocalBalances({ coins: data.coins }); return { ok: true }; }
      if (!error && data && !data.ok) return { ok: false, reason: data.reason };
    } catch { /* fallthrough */ }
  }
  if (profile) setLocalBalances({ coins: Math.max(0, (profile.coins ?? 250) - amount) });
  return { ok: true, local: true };
}

export async function settleMatch({ matchKey, placement, totalPlayers, mode, isWinningTeam, betAmount }) {
  const sb = getSupabase();
  const profile = getCurrentProfile();
  let result = null;
  if (sb && profile && !String(profile.id).startsWith('local-')) {
    try {
      const { data, error } = await sb.rpc('settle_bet_match', {
        p_match_key: matchKey, p_placement: placement, p_total: totalPlayers,
        p_mode: mode, p_is_win_team: Boolean(isWinningTeam), p_bet: betAmount,
      });
      if (!error && data?.ok) {
        result = {
          coinDelta: data.coin_delta ?? 0, gemsDelta: data.gems_delta ?? 0,
          newCoins: data.new_coins, newGems: data.new_gems,
          oldStage: data.old_stage ?? getEvolutionInfo(profile.coins ?? 250).stage,
          newStage: data.new_stage ?? getEvolutionInfo(data.new_coins).stage,
          evolutionStatus: data.evolution_status || 'same',
          shieldActive: Boolean(data.shield_active),
        };
      }
    } catch { /* fallthrough */ }
  }
  if (!result) result = localSettle({ profile, betAmount, placement, totalPlayers, mode, isWinningTeam });
  setLocalBalances({
    coins: result.newCoins, gems: result.newGems, shield_active: result.shieldActive,
  });
  await refreshProfile();
  return result;
}

export async function forfeitBet(matchKey) {
  const sb = getSupabase();
  const profile = getCurrentProfile();
  if (sb && profile && !String(profile.id).startsWith('local-')) {
    try { await sb.rpc('forfeit_bet', { p_match_key: matchKey }); } catch { /* noop */ }
  }
  await refreshProfile();
}

export async function purchaseItem(item) {
  const sb = getSupabase();
  const profile = getCurrentProfile();
  if (sb && profile && !String(profile.id).startsWith('local-')) {
    try {
      const { data, error } = await sb.rpc('purchase_item', { p_item_id: item.id });
      if (!error && data?.ok) {
        setLocalBalances({ gems: data.gems, shield_active: item.category === 'shield' ? true : profile.shield_active });
        await addInventoryItem(item.id);
        await refreshProfile();
        return { ok: true };
      }
      if (!error && data && !data.ok) return { ok: false, reason: data.reason };
    } catch { /* fallthrough */ }
  }
  if ((profile.gems ?? 0) < item.price_gems) return { ok: false, reason: 'insufficient' };
  setLocalBalances({
    gems: (profile.gems ?? 0) - item.price_gems,
    shield_active: item.category === 'shield' ? true : profile.shield_active,
  });
  await addInventoryItem(item.id);
  return { ok: true, local: true };
}

export async function claimBailout() {
  const sb = getSupabase();
  const profile = getCurrentProfile();
  if (sb && profile && !String(profile.id).startsWith('local-')) {
    try {
      const { data, error } = await sb.rpc('claim_bailout');
      if (!error && data?.ok) { setLocalBalances({ coins: data.coins }); await refreshProfile(); return { ok: true }; }
      if (!error && data && !data.ok) return { ok: false, reason: data.reason };
    } catch { /* fallthrough */ }
  }
  if ((profile.coins ?? 0) >= 50) return { ok: false, reason: 'not_eligible' };
  setLocalBalances({ coins: (profile.coins ?? 0) + 100 });
  return { ok: true, local: true };
}