// js/stars.js
// ============================================================================
// BattleEgg Portal - FASE 3b: pembelian gems via Telegram Stars (XTR).
// Graceful: di luar Telegram / tanpa openInvoice / invoice gagal -> lapor alasan.
// ============================================================================
import { getSupabase } from './config.js';
import { isTelegram } from './telegram.js';
import { refreshProfile } from './auth.js';

export const PACKS = [
  { id: 'p100', gems: 100, stars: 50 },
  { id: 'p400', gems: 400, stars: 150 },
];

export function starsSupported() {
  return Boolean(isTelegram() && window.Telegram?.WebApp?.openInvoice);
}

export async function buyPack(packId) {
  if (!starsSupported()) return { ok: false, reason: 'unsupported' };
  const sb = getSupabase();
  if (!sb) return { ok: false, reason: 'no_server' };
  let link = null;
  try {
    const { data, error } = await sb.functions.invoke('create-invoice', { body: { pack: packId } });
    if (error || !data?.link) return { ok: false, reason: 'invoice' };
    link = data.link;
  } catch {
    return { ok: false, reason: 'invoice' };
  }
  return await new Promise((resolve) => {
    try {
      window.Telegram.WebApp.openInvoice(link, async (status) => {
        if (status === 'paid') {
          await refreshProfile();
          resolve({ ok: true });
        } else {
          resolve({ ok: false, reason: status });
        }
      });
    } catch {
      resolve({ ok: false, reason: 'invoice' });
    }
  });
}