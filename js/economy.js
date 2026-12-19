// js/economy.js
// ============================================================================
// BattleEgg Portal - Adapter ekonomi (FIX "koin kembali ke 255").
//
// Perubahan kunci dibanding versi sebelumnya:
//  A. RPC error yang BUKAN "missing function" tidak lagi silent-fallthrough
//     → di-log keras (console.error) dan tidak memicu refreshProfile yang
//     menarik saldo stale.
//  B. Setiap settlement lokal (server gagal) menandai pending lewat
//     markCoinsPending(), sehingga refreshProfile TIDAK menimpa coins/gems
//     sampai server benar-benar sinkron (atau TTL habis).
//  C. Setiap kali RPC settlement/forfeit berhasil, clearPendingCoins()
//     dipanggil supaya refreshProfile kembali normal.
//  D. markLocalOnly() juga memanggil markEconomyLocalOnly() di auth.js,
//     sehingga refreshProfile mempertahankan saldo lokal di seluruh sesi.
//  E. forfeitBet() tidak lagi refreshProfile pada RPC error non-missing-fn.
// ============================================================================
import { getSupabase } from './config.js';
import {
  getCurrentProfile, setLocalBalances, refreshProfile, addInventoryItem,
  markCoinsPending, clearPendingCoins, markEconomyLocalOnly, clearEconomyLocalOnly,
} from './auth.js';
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
    // Beritahu lapisan auth supaya refreshProfile tidak menimpa saldo lokal.
    markEconomyLocalOnly();
    if (!warnedLocal) {
      warnedLocal = true;
      notify('⚙️ RPC ekonomi belum ada di server — pakai mode lokal sesi ini. Jalankan supabase/fix_settlement.sql agar permanen.', 'gold');
    }
  }
}
function markServerOk() {
  serverEconomy = true;
  clearEconomyLocalOnly();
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
        if (error) {
          if (isMissingFn(error)) {
            markLocalOnly();
          } else {
            // FIX: jangan silent — log detail.
            console.error('[economy] place_bet RPC error (non-missing-fn):', error);
          }
        } else if (data?.ok) {
          markServerOk();
          setLocalBalances({ coins: data.coins });
          return { ok: true };
        } else if (data && data.ok === false) {
          return { ok: false, reason: data.reason };
        } else {
          console.error('[economy] place_bet: respons tidak dikenal', data);
        }
      } catch (e) {
        if (isMissingFn(e)) markLocalOnly();
        else console.error('[economy] place_bet throw:', e);
      }
    }
  }
  // Fallback lokal — TIDAK mark pending: taruhan menurunkan saldo, bukan
  // mengklaim kemenangan. Kalau server benar-benar mati, markLocalOnly() di
  // atas sudah melindungi refreshProfile.
  if (profile) setLocalBalances({ coins: Math.max(0, (profile.coins ?? 250) - amount) });
  return { ok: true, local: true };
}

export async function settleMatch({ matchKey, placement, totalPlayers, mode, isWinningTeam, betAmount }) {
  const profile = getCurrentProfile();
  const sb = serverEconomy === false ? null : getSupabase();
  let serverFailed = false;

  // ---- Jalur SERVER: settle_bet_match ----
  if (sb && profile && !String(profile.id).startsWith('local-')) {
    try {
      const { data, error } = await sb.rpc('settle_bet_match', {
        p_match_key: matchKey, p_placement: placement, p_total: totalPlayers,
        p_mode: mode, p_is_win_team: Boolean(isWinningTeam), p_bet: betAmount,
      });
      if (error) {
        if (isMissingFn(error)) {
          markLocalOnly();
        } else {
          serverFailed = true;
          console.error('[economy] settle_bet_match RPC error (non-missing-fn):', error);
        }
      } else if (data?.ok) {
        markServerOk();
        const result = {
          coinDelta: data.coin_delta ?? 0, gemsDelta: data.gems_delta ?? 0,
          newCoins: data.new_coins, newGems: data.new_gems,
          oldStage: data.old_stage ?? getEvolutionInfo(profile.coins ?? 250).stage,
          newStage: data.new_stage ?? getEvolutionInfo(data.new_coins).stage,
          evolutionStatus: data.evolution_status || 'same',
          shieldActive: Boolean(data.shield_active),
        };
        setLocalBalances({ coins: result.newCoins, gems: result.newGems, shield_active: result.shieldActive });
        clearPendingCoins();
        await refreshProfile();
        return result;
      } else {
        // data valid tapi bukan ok (mis. 'already' tanpa field ok?)
        console.error('[economy] settle_bet_match: respons tidak dikenal', data);
        serverFailed = true;
      }
    } catch (e) {
      if (isMissingFn(e)) markLocalOnly();
      else { serverFailed = true; console.error('[economy] settle_bet_match throw:', e); }
    }
  }

  // ---- Jalur cadangan: apply_match_result ----
  const local = localSettle({ profile, betAmount, placement, totalPlayers, mode, isWinningTeam });
  if (serverEconomy !== false && sb && profile && !String(profile.id).startsWith('local-')) {
    try {
      const { data, error } = await sb.rpc('apply_match_result', {
        p_match_key: matchKey, p_new_coins: local.newCoins, p_new_gems: local.newGems,
        p_is_win: Boolean(local.isWinner), p_shield: Boolean(local.shieldActive),
      });
      if (error) {
        if (isMissingFn(error)) {
          markLocalOnly();
        } else {
          serverFailed = true;
          console.error('[economy] apply_match_result RPC error:', error);
        }
      } else if (data?.ok) {
        markServerOk();
        local.newCoins = data.coins; local.newGems = data.gems;
        setLocalBalances({ coins: local.newCoins, gems: local.newGems, shield_active: local.shieldActive });
        clearPendingCoins();
        await refreshProfile();
        return local;
      }
    } catch (e) {
      if (isMissingFn(e)) markLocalOnly();
      else { serverFailed = true; console.error('[economy] apply_match_result throw:', e); }
    }
  }

  // ---- Jalur LOCAL-only (server tidak mengonfirmasi) ----
  // FIX INTI: tandai pending supaya refreshProfile tidak reset ke nilai server.
  // TTL 60 detik cukup untuk menutup window di mana progression.js / UI
  // memanggil refreshProfile setelah finishMatch.
  if (serverEconomy === false || serverFailed) {
    markCoinsPending(local.newCoins, 60000);
  }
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
      if (error) {
        if (isMissingFn(error)) {
          markLocalOnly();
          return { refreshed: false };
        }
        // FIX: pada error non-missing-fn JANGAN refreshProfile — nilai server
        // bisa stale dan menarik saldo lokal mundur ke 255.
        console.error('[economy] forfeit_bet RPC error:', error);
        return { refreshed: false };
      }
      markServerOk();
      clearPendingCoins();
      await refreshProfile();
      return { refreshed: true };
    } catch (e) {
      if (isMissingFn(e)) markLocalOnly();
      else console.error('[economy] forfeit_bet throw:', e);
    }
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
        if (error) {
          if (isMissingFn(error)) markLocalOnly();
          else console.error('[economy] purchase_item RPC error:', error);
        } else if (data?.ok) {
          markServerOk();
          setLocalBalances({ gems: data.gems, shield_active: item.category === 'shield' ? true : profile.shield_active });
          await addInventoryItem(item.id);
          await refreshProfile();
          return { ok: true };
        } else if (data && data.ok === false) {
          return { ok: false, reason: data.reason };
        }
      } catch (e) {
        if (isMissingFn(e)) markLocalOnly();
        else console.error('[economy] purchase_item throw:', e);
      }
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
        if (error) {
          if (isMissingFn(error)) markLocalOnly();
          else console.error('[economy] claim_bailout RPC error:', error);
        } else if (data?.ok) {
          markServerOk();
          setLocalBalances({ coins: data.coins });
          clearPendingCoins();
          await refreshProfile();
          return { ok: true };
        } else if (data && data.ok === false) {
          return { ok: false, reason: data.reason };
        }
      } catch (e) {
        if (isMissingFn(e)) markLocalOnly();
        else console.error('[economy] claim_bailout throw:', e);
      }
    }
  }
  if ((profile?.coins ?? 0) >= 50) return { ok: false, reason: 'not_eligible' };
  setLocalBalances({ coins: (profile.coins ?? 0) + 100 });
  // Bailout lokal tidak mark pending: nilai lokal naik, tapi server akan
  // balik ke angka lama saat refreshProfile. Karena itu di mode local-only
  // kita sudah dilindungi oleh markEconomyLocalOnly() dari markLocalOnly().
  return { ok: true, local: true };
}

// Helper diagnostik (opsional, tidak breaking).
export function getEconomyMode() { return serverEconomy; }