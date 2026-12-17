// ============================================================================
// BattleEgg Portal - Edge Function: telegram-auth
// Validasi initData Telegram (HMAC-SHA256) → sesi Supabase sungguhan.
// Deploy: supabase functions deploy telegram-auth --no-verify-jwt
// Secret : supabase secrets set TELEGRAM_BOT_TOKEN=123456:ABC...
// ============================================================================
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

const BOT_TOKEN = Deno.env.get('TELEGRAM_BOT_TOKEN') ?? '';
const SB_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const MAX_AGE_SEC = Number(Deno.env.get('TELEGRAM_AUTH_MAX_AGE') ?? '86400');
const EMAIL_DOMAIN = 'telegram.battleegg.app';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const enc = new TextEncoder();

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' },
  });
}

async function hmac(key: Uint8Array, data: string): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(data)));
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function verifyInitData(initData: string) {
  if (!BOT_TOKEN) throw new Error('TELEGRAM_BOT_TOKEN belum di-set pada secrets Edge Function.');
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash) throw new Error('initData tidak berisi hash.');
  params.delete('hash');

  const pairs: string[] = [];
  for (const [k, v] of [...params.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    pairs.push(`${k}=${v}`);
  }
  const dataCheckString = pairs.join('\n');

  const secret = await hmac(enc.encode('WebAppData'), BOT_TOKEN);
  const computed = toHex(await hmac(secret, dataCheckString));
  if (!timingSafeEqual(computed, hash.toLowerCase())) throw new Error('Tanda tangan initData tidak valid.');

  const authDate = Number(params.get('auth_date') ?? '0');
  if (!authDate) throw new Error('auth_date tidak ada.');
  const age = Math.floor(Date.now() / 1000) - authDate;
  if (age > MAX_AGE_SEC) throw new Error('initData kedaluwarsa, buka ulang Mini App.');
  if (age < -300) throw new Error('auth_date di masa depan.');

  const rawUser = params.get('user');
  if (!rawUser) throw new Error('initData tidak berisi user.');
  const user = JSON.parse(rawUser) as { id: number; username?: string; first_name?: string; last_name?: string };
  if (!user?.id) throw new Error('User Telegram tidak valid.');
  return user;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Gunakan POST.' }, 405);

  try {
    const { initData } = await req.json().catch(() => ({ initData: '' }));
    if (typeof initData !== 'string' || !initData) return json({ error: 'initData wajib dikirim.' }, 400);

    const tgUser = await verifyInitData(initData);
    const displayName = tgUser.username || tgUser.first_name || `TG_${tgUser.id}`;
    const email = `tg${tgUser.id}@${EMAIL_DOMAIN}`;

    const admin = createClient(SB_URL, SERVICE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // Cari profil berdasarkan telegram_id, lalu buat user bila belum ada.
    const { data: existingProfile } = await admin
      .from('profiles').select('id').eq('telegram_id', tgUser.id).maybeSingle();

    let userId = existingProfile?.id as string | undefined;

    if (!userId) {
      const { data: created, error: createErr } = await admin.auth.admin.createUser({
        email,
        email_confirm: true,
        user_metadata: {
          username: displayName,
          full_name: [tgUser.first_name, tgUser.last_name].filter(Boolean).join(' ') || displayName,
          auth_provider: 'telegram',
          telegram_id: tgUser.id,
        },
      });
      if (createErr) {
        // Bila email sudah dipakai (user lama), ambil lewat profil/metadata.
        const { data: byEmail } = await admin
          .from('profiles').select('id').eq('username', displayName).limit(1).maybeSingle();
        if (!byEmail?.id) throw new Error('Gagal membuat user: ' + createErr.message);
        userId = byEmail.id;
      } else {
        userId = created.user?.id;
      }
    }

    if (!userId) throw new Error('User id tidak tersedia.');

    await admin.from('profiles').upsert({
      id: userId,
      username: displayName,
      auth_provider: 'telegram',
      telegram_id: tgUser.id,
    }, { onConflict: 'id', ignoreDuplicates: true });

    await admin.from('profiles')
      .update({ telegram_id: tgUser.id, auth_provider: 'telegram' })
      .eq('id', userId);

    const { data: inv } = await admin.from('user_inventory').select('item_id').eq('user_id', userId);
    if (!inv || inv.length === 0) {
      const { data: catalog } = await admin.from('cosmetic_items').select('id').in('id', ['classic', 'freeze']);
      const rows = (catalog ?? []).map((c: { id: string }) => ({ user_id: userId, item_id: c.id }));
      if (rows.length) {
        await admin.from('user_inventory').upsert(rows, { onConflict: 'user_id,item_id', ignoreDuplicates: true });
      }
    }

    // Terbitkan sesi lewat magic link internal (tanpa mengirim email).
    const { data: link, error: linkErr } = await admin.auth.admin.generateLink({
      type: 'magiclink',
      email,
    });
    if (linkErr || !link?.properties?.hashed_token) {
      throw new Error('Gagal menerbitkan sesi: ' + (linkErr?.message ?? 'token kosong'));
    }

    const anon = createClient(SB_URL, ANON_KEY, { auth: { persistSession: false } });
    const { data: verified, error: verifyErr } = await anon.auth.verifyOtp({
      token_hash: link.properties.hashed_token,
      type: 'magiclink',
    });
    if (verifyErr || !verified?.session) {
      throw new Error('Gagal verifikasi sesi: ' + (verifyErr?.message ?? 'sesi kosong'));
    }

    const { data: profile } = await admin.from('profiles').select('*').eq('id', userId).maybeSingle();

    return json({
      session: {
        access_token: verified.session.access_token,
        refresh_token: verified.session.refresh_token,
        expires_at: verified.session.expires_at,
        token_type: 'bearer',
      },
      user: { id: userId, telegram_id: tgUser.id, username: displayName },
      profile,
    });
  } catch (err) {
    return json({ error: String((err as Error)?.message ?? err) }, 401);
  }
});