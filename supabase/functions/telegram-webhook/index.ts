// supabase/functions/telegram-webhook/index.ts
// ============================================================================
// FASE 3b: webhook bot Telegram. Verifikasi secret, jawab pre_checkout,
// kredit gems idempotent saat successful_payment.
// Deploy: supabase functions deploy telegram-webhook --no-verify-jwt
// Secret : TELEGRAM_BOT_TOKEN, WEBHOOK_SECRET, SUPABASE_SERVICE_ROLE_KEY
// Set webhook: https://api.telegram.org/bot<TOKEN>/setWebhook
//   ?url=<FUNCTION_URL>&secret_token=<WEBHOOK_SECRET>
//   &allowed_updates=["message","pre_checkout_query"]
// ============================================================================
const BOT_TOKEN = Deno.env.get('TELEGRAM_BOT_TOKEN') ?? '';
const SECRET = Deno.env.get('WEBHOOK_SECRET') ?? '';
const SB_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

async function tg(method: string, body: unknown) {
  await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
}

Deno.serve(async (req) => {
  if (SECRET && req.headers.get('X-Telegram-Bot-Api-Secret-Token') !== SECRET) {
    return new Response('forbidden', { status: 403 });
  }
  const update = await req.json().catch(() => null);
  if (!update) return new Response('ok');

  if (update.pre_checkout_query) {
    await tg('answerPreCheckoutQuery', { pre_checkout_query_id: update.pre_checkout_query.id, ok: true });
    return new Response('ok');
  }

  const sp = update.message?.successful_payment;
  if (sp) {
    try {
      const payload = JSON.parse(sp.invoice_payload);
      const admin = createClient(SB_URL, SERVICE);
      await admin.rpc('credit_gems', {
        p_uid: payload.uid,
        p_charge: sp.telegram_payment_charge_id,
        p_pack: payload.pack,
        p_stars: sp.total_amount,
        p_gems: payload.gems,
      });
    } catch (e) {
      console.error('credit_gems failed', e);
    }
  }
  return new Response('ok');
});