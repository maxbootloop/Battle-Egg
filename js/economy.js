// js/economy.js
// ============================================================================
// BattleEgg Portal - Adapter ekonomi (FIX: koin mengembang + evolusi berulang
// + saldo mental ke nilai server).
// Akar bug: place_bet (server) jalan tapi settle/apply TIDAK, sehingga saldo
// server & lokal bercabang; refreshProfile lalu menarik kembali ke nilai server.
// Kini ada deteksi mode: SERVER (RPC lengkap) atau LOCAL-only (RPC hilang).
// Pada LOCAL-only semua perhitungan konsisten di klien dan TIDAK ada refresh
// yang menimpa, sehingga koin tidak "kembali ke 255" dan evolusi hanya muncul
// saat benar-benar melewati ambang stage.
// ============================================================================
import { getSupabase } from './config.js';
import { getCurrentProfile, setLocalBalances, refreshProfile, addInventoryItem } from './auth.js';
import { getEvolutionInfo } from './egg.js';
import { notify } from './server-status.js';

// null = belum tahu, true = RPC ekonomi tersedia, false = local-only
let serverEconomy = null;
let warnedLocal = false;

function isMissingFn(err) {
  const code = String(err?.code || '');
  const msg = String(err?.message || '');
  return code === '42883' || /does not exist|undefined function|could not find the function/i.test(msg);
}
function markLocalOnly() {
  if (serverEconomy !== false) {
    serverEconomy = false;
    if (!warnedLocal) {
      warnedLocal = true;
      notify('⚙️ RPC ekonomi belum ada di server — pakai mode lokal sesi ini. Jalankan supabase/fix_settlement.sql agar permanen.', 'gold');
    }
  }
}

function localSettle({ profile, betAmount, placement, totalPlayers, mode, isWinningTeam }) {
  const oldCoins = profile.coins ?? 250;
  const oldGems = profile.gems ?? 0;
  const oldStage = getEvolutionInfo(oldCoins).stage;
  let coinDelta = -betAmount, gemsDelta = 0;
  if (mode === '2v2') { if (isWinningTeam) { coinDelta = betAmount; gemsDelta = 10; } else { coinDelta = -betAmount; } }
  else if (placement === 1) { coinDelta = totalPlayers >= 3 ? Math.round(betAmount * 1.5) : betAmount; gemsDelta = 15; }
  else if (placement === 2 && totalPlayers >= 4) { coinDelta = Math.round(betAmount * 0.25); gemsDelta = 5; }
  let newCoins = Math.max(0, oldCoins + coinDelta);
  let newGems = Math.max(0, oldGems + gemsDelta);
  let newStage = getEvolutionInfo(newCoins).stage;
  let evolutionStatus = 'same';
  let shieldActive = Boolean(profile.shield_active);
  if (newStage > oldStage) evolutionStatus = 'evolved';
  else if (newStage < oldStage) {
    if (shieldActive) {
      const floor = oldStage === 2 ? 500 : oldStage === 3 ? 1500 : oldStage === 4 ? 4000 : 10000;
      newCoins = Math.max(newCoins, floor); newStage = oldStage; shieldActive = false; evolutionStatus = 'shield_saved';
    } else evolutionStatus = 'devolved';
  }
  const isWinner = placement === 1 || isWinningTeam;
  return {
    coinDelta: newCoins - oldCoins, gemsDelta: newGems - oldGems,
    newCoins, newGems, oldStage, newStage, evolutionStatus, shieldActive, isWinner,
  };
}

export async function placeBet(matchKey, amount) {
  const profile = getCurrentProfile();
  if (serverEconomy !== false) {
    const sb = getSupabase();
    if (sb && profile && !String(profile.id).startsWith('local-')) {
      try {
        const { data, error } = await sb.rpc('place_bet', { p_match_key: matchKey, p_amount: amount });
        if (error && isMissingFn(error)) { markLocalOnly(); }
        else if (!error && data?.ok) { setLocalBalances({ coins: data.coins }); serverEconomy = true; return { ok: true }; }
        else if (!error && data && !data.ok) { return { ok: false, reason: data.reason }; }
      } catch (e) { if (isMissingFn(e)) markLocalOnly(); }
    }
  }
  if (profile) setLocalBalances({ coins: Math.max(0, (profile.coins ?? 250) - amount) });
  return { ok: true, local: true };
}

export async function settleMatch({ matchKey, placement, totalPlayers, mode, isWinningTeam, betAmount }) {
  const profile = getCurrentProfile();
  const sb = serverEconomy === false ? null : getSupabase();

  // ---- Jalur SERVER: settle_bet_match ----
  if (sb && profile && !String(profile.id).startsWith('local-')) {
    try {
      const { data, error } = await sb.rpc('settle_bet_match', {
        p_match_key: matchKey, p_placement: placement, p_total: totalPlayers,
        p_mode: mode, p_is_win_team: Boolean(isWinningTeam), p_bet: betAmount,
      });
      if (error && isMissingFn(error)) markLocalOnly();
      else if (!error && data?.ok) {
        serverEconomy = true;
        const result = {
          coinDelta: data.coin_delta ?? 0, gemsDelta: data.gems_delta ?? 0,
          newCoins: data.new_coins, newGems: data.new_gems,
          oldStage: data.old_stage ?? getEvolutionInfo(profile.coins ?? 250).stage,
          newStage: data.new_stage ?? getEvolutionInfo(data.new_coins).stage,
          evolutionStatus: data.evolution_status || 'same',
          shieldActive: Boolean(data.shield_active),
        };
        setLocalBalances({ coins: result.newCoins, gems: result.newGems, shield_active: result.shieldActive });
        await refreshProfile();
        return result;
      }
    } catch (e) { if (isMissingFn(e)) markLocalOnly(); }
  }

  // ---- Jalur cadangan: apply_match_result ----
  const local = localSettle({ profile, betAmount, placement, totalPlayers, mode, isWinningTeam });
  if (serverEconomy !== false && sb && profile && !String(profile.id).startsWith('local-')) {
    try {
      const { data, error } = await sb.rpc('apply_match_result', {
        p_match_key: matchKey, p_new_coins: local.newCoins, p_new_gems: local.newGems,
        p_is_win: Boolean(local.isWinner), p_shield: Boolean(local.shieldActive),
      });
      if (error && isMissingFn(error)) markLocalOnly();
      else if (!error && data?.ok) {
        serverEconomy = true;
        local.newCoins = data.coins; local.newGems = data.gems;
        setLocalBalances({ coins: local.newCoins, gems: local.newGems, shield_active: local.shieldActive });
        await refreshProfile();
        return local;
      }
    } catch (e) { if (isMissingFn(e)) markLocalOnly(); }
  }

  // ---- Jalur LOCAL-only: konsisten di klien, TANPA refresh yang menimpa ----
  setLocalBalances({
    coins: local.newCoins, gems: local.newGems, shield_active: local.shieldActive,
    wins: (profile?.wins || 0) + (local.isWinner ? 1 : 0),
    matches_played: (profile?.matches_played || 0) + 1,
  });
  return local;
}

export async function forfeitBet(matchKey) {
  if (serverEconomy === false) return { refreshed: false };
  const sb = getSupabase();
  const profile = getCurrentProfile();
  if (sb && profile && !String(profile.id).startsWith('local-')) {
    try {
      const { error } = await sb.rpc('forfeit_bet', { p_match_key: matchKey });
      if (error && isMissingFn(error)) { markLocalOnly(); return { refreshed: false }; }
      await refreshProfile();
      return { refreshed: true };
    } catch (e) { if (isMissingFn(e)) markLocalOnly(); }
  }
  return { refreshed: false };
}

export async function purchaseItem(item) {
  const profile = getCurrentProfile();
  if (serverEconomy !== false) {
    const sb = getSupabase();
    if (sb && profile && !String(profile.id).startsWith('local-')) {
      try {
        const { data, error } = await sb.rpc('purchase_item', { p_item_id: item.id });
        if (error && isMissingFn(error)) markLocalOnly();
        else if (!error && data?.ok) {
          serverEconomy = true;
          setLocalBalances({ gems: data.gems, shield_active: item.category === 'shield' ? true : profile.shield_active });
          await addInventoryItem(item.id);
          await refreshProfile();
          return { ok: true };
        } else if (!error && data && !data.ok) return { ok: false, reason: data.reason };
      } catch (e) { if (isMissingFn(e)) markLocalOnly(); }
    }
  }
  if ((profile?.gems ?? 0) < item.price_gems) return { ok: false, reason: 'insufficient' };
  setLocalBalances({ gems: (profile.gems ?? 0) - item.price_gems, shield_active: item.category === 'shield' ? true : profile.shield_active });
  await addInventoryItem(item.id);
  return { ok: true, local: true };
}

export async function claimBailout() {
  const profile = getCurrentProfile();
  if (serverEconomy !== false) {
    const sb = getSupabase();
    if (sb && profile && !String(profile.id).startsWith('local-')) {
      try {
        const { data, error } = await sb.rpc('claim_bailout');
        if (error && isMissingFn(error)) markLocalOnly();
        else if (!error && data?.ok) { serverEconomy = true; setLocalBalances({ coins: data.coins }); await refreshProfile(); return { ok: true }; }
        else if (!error && data && !data.ok) return { ok: false, reason: data.reason };
      } catch (e) { if (isMissingFn(e)) markLocalOnly(); }
    }
  }
  if ((profile?.coins ?? 0) >= 50) return { ok: false, reason: 'not_eligible' };
  setLocalBalances({ coins: (profile.coins ?? 0) + 100 });
  return { ok: true, local: true };
}