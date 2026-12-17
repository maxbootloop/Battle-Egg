/* ============================================================================
   BattleEgg Portal - Kredensial (ISI SEKALI, JANGAN DITIMPA SAAT UPDATE)

   Pilih SALAH SATU kunci publik ini — keduanya valid:
   A) Publishable key (baru)  : Project Settings → API Keys → Publishable key
      bentuk: sb_publishable_xxxxxxxxxxxxxxxx
   B) Anon key (legacy JWT)   : Project Settings → API → Project API keys → anon
      bentuk: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9....

   JANGAN memakai sb_secret_… atau service_role key di browser.
   ============================================================================ */
window.BATTLEEGG_CREDENTIALS = {
  supabaseUrl: 'https://zrpspestovqbetcmrzfj.supabase.co',
  anonKey: 'PASTE_SUPABASE_KEY_HERE',
  botUsername: 'battle_egg_bot',
  appShortName: 'battleegg',
  googleLogin: false,
};