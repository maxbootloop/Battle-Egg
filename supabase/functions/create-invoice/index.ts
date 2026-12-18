// supabase/functions/create-invoice/index.ts
// ============================================================================
// FASE 3b: buat invoice Telegram Stars (XTR) untuk pack gems.
// Deploy: supabase functions deploy create-invoice
// Secret : TELEGRAM_BOT_TOKEN
// ============================================================================
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

const BOT_TOKEN = Deno.env.get('TELEGRAM_BOT_TOKEN') ?? '';
const SB_URL = Deno.env.get('SUPABASE_URL') ?? '';
const ANON = Deno.env.get('SUPABASE_ANON_KEY') ?? '';

const PACKS: Record<string, { gems: number; stars: number; title: string }> = {
  p100: { gems: 100, stars: 50, title: '100 Gems' },
  p400: { gems: 400, stars: 150, title: '350 Gems + Bonus 50' },
};

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  const auth = req.headers.get('Authorization') ?? '';
  const sb = createClient(SB_URL, ANON, { global: { headers: { Authorization: auth } } });
  const { data: userData } = await sb.auth.getUser();
  const uid = userData?.user?.id;
  if (!uid) return json({ error: 'no_auth' }, 401);

  const { pack } = await req.json().catch(() => ({ pack: '' }));
  const p = PACKS[pack];
  if (!p) return json({ error: 'bad_pack' }, 400);
  if (!BOT_TOKEN) return json({ error: 'bot_token_missing' }, 500);

  const payload = JSON.stringify({ uid, pack, gems: p.gems, stars: p.stars });
  const r = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/createInvoiceLink`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: `BattleEgg ${p.title}`,
      description: `Isi ulang ${p.gems} gems untuk BattleEgg.`,
      payload,
      currency: 'XTR',
      prices: [{ label: `${p.gems} Gems`, amount: p.stars }],
    }),
  });
  const j = await r.json();
  if (!j.ok) return json({ error: 'telegram_error', detail: j.description }, 502);
  return json({ link: j.result, gems: p.gems, stars: p.stars });
});