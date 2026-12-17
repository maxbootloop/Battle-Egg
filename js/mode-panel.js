/* ============================================================================
   BattleEgg Portal - Mode & Koneksi Panel (classic script, tanpa dependensi)
   1. Menyuntik kredensial Supabase SEBELUM config.js dievaluasi.
   2. Menampilkan tombol mode yang selalu terlihat + panel uji koneksi.
   ============================================================================ */
(function () {
  'use strict';

  var CFG_KEY = 'battleegg_supabase_cfg_v1';
  var PROFILE_KEY = 'battleegg_local_profile_v2';
  var INV_KEY = 'battleegg_local_inventory_v2';

  function readJSON(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function writeJSON(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* quota */ } }
  function removeKey(k) { try { localStorage.removeItem(k); } catch (e) { /* noop */ } }

  /* ---------- 1) Bootstrap kredensial (berjalan sebelum modul apa pun) ---------- */
  try {
    var qs = new URLSearchParams(window.location.search);
    var qu = qs.get('sb_url'), qk = qs.get('sb_key');
    if (qu && qk) writeJSON(CFG_KEY, { url: qu.trim().replace(/\/+$/, ''), key: qk.trim() });
  } catch (e) { /* noop */ }

  var storedCfg = readJSON(CFG_KEY);
  if (storedCfg && storedCfg.url && storedCfg.key) {
    if (!window.BATTLEEGG_SUPABASE_URL) window.BATTLEEGG_SUPABASE_URL = storedCfg.url;
    if (!window.BATTLEEGG_SUPABASE_ANON_KEY) window.BATTLEEGG_SUPABASE_ANON_KEY = storedCfg.key;
  }

  function creds() {
    return { url: window.BATTLEEGG_SUPABASE_URL || '', key: window.BATTLEEGG_SUPABASE_ANON_KEY || '' };
  }
  function hasCreds() {
    var c = creds();
    return /^https?:\/\/.+/i.test(c.url) && c.url.indexOf('YOUR_') === -1 &&
      c.key.length > 40 && c.key.indexOf('YOUR_') === -1;
  }
  function localProfile() { return readJSON(PROFILE_KEY); }
  function isServerProfile() {
    var p = localProfile();
    return hasCreds() && !!p && String(p.id).indexOf('local-') !== 0;
  }

  /* ---------- Skema SQL (disalin dari panel, tanpa file eksternal) ---------- */
  var SCHEMA_SQL = [
    '-- BattleEgg Portal - skema lengkap & idempotent (jalankan di Supabase SQL Editor)',
    'create extension if not exists pgcrypto;',
    '',
    'create table if not exists public.cosmetic_items (',
    '  id text primary key, category text not null default \'egg_skin\',',
    '  name text not null default \'Item\', description text not null default \'\',',
    '  price_gems integer not null default 0, created_at timestamptz not null default now());',
    '',
    'insert into public.cosmetic_items (id, category, name, description, price_gems)',
    'select v.id, v.category, v.name, v.description, v.price_gems from (values',
    "  ('classic','egg_skin','Classic Cream','Cangkang telur klasik bersih & ikonik.',0),",
    "  ('golden_shell','egg_skin','Golden Crown Egg','Cangkang emas berkilau untuk para juara.',150),",
    "  ('cyber_mint','egg_skin','Cyber Mint','Telur neon mint bergaya retro 2000-an.',100),",
    "  ('sakura_blush','egg_skin','Sakura Blush','Cangkang merah muda lembut dengan aksen bunga.',120),",
    "  ('gold','card_back','Golden Star','Desain kartu emas mewah bermotif bintang.',80),",
    "  ('galaxy','card_back','Galaxy Moon','Pola malam galaksi dengan bulan sabit.',90),",
    "  ('freeze','attack_fx','Ice Freeze','Membekukan layar lawan selama 2 detik.',0),",
    "  ('smoke','attack_fx','Ink Smoke','Menutupi papan lawan dengan asap tebal.',100),",
    "  ('shuffle','attack_fx','Cyclone Shuffle','Mengguncang & mengacak papan lawan.',140),",
    "  ('egg_shield','shield','Egg Shield','Melindungi telur dari Devolve saat kalah taruhan (1x pakai).',50)",
    ') as v(id,category,name,description,price_gems)',
    'where not exists (select 1 from public.cosmetic_items ci where ci.id = v.id);',
    '',
    'create table if not exists public.profiles (',
    '  id uuid primary key references auth.users(id) on delete cascade,',
    "  username text not null default 'EggRacer', telegram_id bigint,",
    "  auth_provider text default 'guest', coins integer not null default 250,",
    '  gems integer not null default 120, shield_active boolean not null default false,',
    '  wins integer not null default 0, matches_played integer not null default 0,',
    "  equipped_egg_skin text not null default 'classic',",
    "  equipped_card_back text not null default 'classic',",
    "  equipped_attack_fx text not null default 'freeze',",
    '  created_at timestamptz not null default now());',
    '',
    'create table if not exists public.user_inventory (',
    '  user_id uuid not null references public.profiles(id) on delete cascade,',
    '  item_id text not null references public.cosmetic_items(id) on delete cascade,',
    '  created_at timestamptz not null default now(), primary key (user_id, item_id));',
    '',
    'create table if not exists public.rooms (',
    '  id uuid primary key default gen_random_uuid(), code text unique not null,',
    '  host_id uuid not null references public.profiles(id) on delete cascade,',
    "  game_type text not null default 'balloon', mode text not null default 'ffa',",
    '  max_players integer not null default 5, seed text,',
    "  status text not null default 'waiting', created_at timestamptz not null default now());",
    '',
    'insert into public.profiles (id, username, auth_provider)',
    "select u.id, coalesce(u.raw_user_meta_data->>'username', u.raw_user_meta_data->>'full_name', 'Player'),",
    "  coalesce(u.raw_user_meta_data->>'auth_provider','guest')",
    'from auth.users u where not exists (select 1 from public.profiles p where p.id = u.id);',
    '',
    'insert into public.user_inventory (user_id, item_id)',
    "select p.id, v.item from public.profiles p cross join (values ('classic'),('freeze')) as v(item)",
    'where exists (select 1 from public.cosmetic_items ci where ci.id = v.item)',
    '  and not exists (select 1 from public.user_inventory ui where ui.user_id = p.id and ui.item_id = v.item);',
    '',
    'create or replace function public.handle_new_user()',
    'returns trigger language plpgsql security definer set search_path = public as $$',
    'begin',
    '  insert into public.profiles (id, username, auth_provider)',
    "  values (new.id, coalesce(new.raw_user_meta_data->>'username', new.raw_user_meta_data->>'full_name', 'Player'),",
    "    coalesce(new.raw_user_meta_data->>'auth_provider','guest'))",
    '  on conflict (id) do nothing;',
    '  insert into public.user_inventory (user_id, item_id)',
    "  select new.id, v.item from (values ('classic'),('freeze')) as v(item)",
    '  where exists (select 1 from public.cosmetic_items ci where ci.id = v.item)',
    '    and not exists (select 1 from public.user_inventory ui where ui.user_id = new.id and ui.item_id = v.item);',
    '  return new;',
    'end $$;',
    'drop trigger if exists on_auth_user_created on auth.users;',
    'create trigger on_auth_user_created after insert on auth.users',
    '  for each row execute function public.handle_new_user();',
    '',
    'alter table public.cosmetic_items enable row level security;',
    'alter table public.profiles enable row level security;',
    'alter table public.user_inventory enable row level security;',
    'alter table public.rooms enable row level security;',
    'drop policy if exists cosmetic_read on public.cosmetic_items;',
    'create policy cosmetic_read on public.cosmetic_items for select using (true);',
    'drop policy if exists profiles_read on public.profiles;',
    'create policy profiles_read on public.profiles for select using (true);',
    'drop policy if exists profiles_insert_own on public.profiles;',
    'create policy profiles_insert_own on public.profiles for insert with check (auth.uid() = id);',
    'drop policy if exists profiles_update_own on public.profiles;',
    'create policy profiles_update_own on public.profiles for update using (auth.uid() = id);',
    'drop policy if exists inventory_read_own on public.user_inventory;',
    'create policy inventory_read_own on public.user_inventory for select using (auth.uid() = user_id);',
    'drop policy if exists inventory_insert_own on public.user_inventory;',
    'create policy inventory_insert_own on public.user_inventory for insert with check (auth.uid() = user_id);',
    'drop policy if exists rooms_read on public.rooms;',
    'create policy rooms_read on public.rooms for select using (true);',
    'drop policy if exists rooms_insert_host on public.rooms;',
    'create policy rooms_insert_host on public.rooms for insert with check (auth.uid() = host_id);',
    'drop policy if exists rooms_update_host on public.rooms;',
    'create policy rooms_update_host on public.rooms for update using (auth.uid() = host_id);',
    'grant usage on schema public to anon, authenticated;',
    'grant select on public.cosmetic_items to anon, authenticated;',
    'grant select on public.profiles to anon, authenticated;',
    'grant insert, update on public.profiles to authenticated;',
    'grant select on public.rooms to anon, authenticated;',
    'grant insert, update on public.rooms to authenticated;',
    'grant select, insert on public.user_inventory to authenticated;',
  ].join('\n');

  /* ---------- Gaya (disuntik, tidak butuh file CSS terpisah) ---------- */
  var CSS = `
.mp-badge{display:inline-flex;align-items:center;gap:.35rem;font:800 11px 'Nunito',system-ui,sans-serif;
  border:2px solid #2D3748;border-radius:999px;padding:.3rem .7rem;cursor:pointer;color:#2D3748;
  background:#FFFDF7;box-shadow:2px 2px 0 rgba(45,55,72,.8);transition:transform .08s,filter .15s;white-space:nowrap}
.mp-badge:hover{filter:brightness(1.05)}
.mp-badge:active{transform:translateY(2px);box-shadow:none}
.mp-badge .mp-dot{width:8px;height:8px;border-radius:50%;background:#D69E2E;flex:none}
.mp-badge.demo{background:#FEFCBF}
.mp-badge.online{background:#C6F6D5}
.mp-badge.online .mp-dot{background:#2F855A;animation:mpPulse 2s ease-out infinite}
.mp-badge.warn{background:#FED7AA}
.mp-badge.warn .mp-dot{background:#C05621}
@keyframes mpPulse{0%{box-shadow:0 0 0 0 rgba(47,133,90,.55)}70%{box-shadow:0 0 0 7px rgba(47,133,90,0)}100%{box-shadow:0 0 0 0 rgba(47,133,90,0)}}
.mp-fixed{position:fixed;left:10px;bottom:10px;z-index:60}

.mp-backdrop{position:fixed;inset:0;z-index:120;background:rgba(45,55,72,.62);backdrop-filter:blur(4px);
  display:flex;align-items:center;justify-content:center;padding:1rem}
.mp-backdrop[hidden]{display:none}
.mp-card{width:100%;max-width:560px;max-height:92vh;display:flex;flex-direction:column;background:#FFFDF7;
  border:3px solid #2D3748;border-radius:1.25rem;box-shadow:6px 6px 0 rgba(45,55,72,.9);
  animation:mpPop .3s cubic-bezier(.34,1.56,.64,1);overflow:hidden}
@keyframes mpPop{from{transform:scale(.86) translateY(16px);opacity:0}to{transform:scale(1) translateY(0);opacity:1}}
.mp-head{display:flex;align-items:flex-start;gap:.7rem;padding:1rem 1.1rem .7rem}
.mp-icon{width:44px;height:44px;flex:none;border:3px solid #2D3748;border-radius:14px;display:flex;align-items:center;
  justify-content:center;font-size:21px;background:linear-gradient(150deg,#F6E05E,#F6AD55);box-shadow:0 3px 0 #2D3748}
.mp-title{font:600 20px 'Fredoka','Nunito',sans-serif;color:#2D3748;line-height:1.15}
.mp-sub{font:700 11px 'Nunito',sans-serif;color:#718096;margin-top:2px}
.mp-x{margin-left:auto;width:34px;height:34px;flex:none;border:3px solid #2D3748;border-radius:12px;background:#FEB2B2;
  font-weight:800;cursor:pointer;box-shadow:0 3px 0 #2D3748;color:#2D3748}
.mp-x:active{transform:translateY(3px);box-shadow:none}
.mp-body{padding:0 1.1rem 1.1rem;overflow-y:auto}
.mp-body::-webkit-scrollbar{width:11px}
.mp-body::-webkit-scrollbar-track{background:#FFE9C7;border-radius:99px}
.mp-body::-webkit-scrollbar-thumb{background:linear-gradient(180deg,#F6E05E,#F6AD55);border:3px solid #FFE9C7;border-radius:99px}
.mp-body::-webkit-scrollbar-thumb:hover{background:#DD6B20}
.mp-body{scrollbar-width:thin;scrollbar-color:#F6AD55 #FFE9C7}

.mp-status{display:flex;align-items:center;gap:.55rem;padding:.55rem .8rem;border:2px solid #2D3748;border-radius:14px;
  background:#FEFCBF;font:800 12px 'Nunito',sans-serif;color:#2D3748}
.mp-status.online{background:#C6F6D5}
.mp-status.warn{background:#FED7AA}
.mp-status .mp-dot{width:10px;height:10px;border-radius:50%;background:#D69E2E;flex:none}
.mp-status.online .mp-dot{background:#2F855A}
.mp-status.warn .mp-dot{background:#C05621}
.mp-status small{display:block;font-weight:700;font-size:10px;color:#5A6478;word-break:break-all;margin-top:2px}

.mp-seg{display:grid;grid-template-columns:1fr 1fr;gap:.5rem;margin-top:.8rem}
.mp-seg button{font:600 14px 'Fredoka','Nunito',sans-serif;color:#2D3748;border:3px solid #2D3748;border-radius:14px;
  padding:.6rem .5rem;background:#FFFDF7;cursor:pointer;box-shadow:0 4px 0 #2D3748;transition:transform .08s,filter .15s}
.mp-seg button:hover{filter:brightness(1.05)}
.mp-seg button:active{transform:translateY(3px);box-shadow:0 1px 0 #2D3748}
.mp-seg button.on{background:linear-gradient(180deg,#F6E05E,#F6AD55)}
.mp-seg button small{display:block;font:700 9px 'Nunito',sans-serif;color:#5A6478;margin-top:1px}

.mp-pane[hidden]{display:none}
.mp-note{font:700 11px 'Nunito',sans-serif;color:#4A5568;line-height:1.6;margin-top:.7rem;
  background:#FFF6E5;border:2px dashed rgba(45,55,72,.4);border-radius:14px;padding:.7rem}
.mp-note b{color:#2D3748}
.mp-field{margin-top:.7rem}
.mp-label{font:800 10px 'Nunito',sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#4A5568}
.mp-inputwrap{display:flex;gap:.4rem;margin-top:.25rem}
.mp-input{flex:1;min-width:0;font:600 12px ui-monospace,SFMono-Regular,Menlo,monospace;color:#2D3748;background:#fff;
  border:3px solid #2D3748;border-radius:12px;padding:.55rem .7rem;outline:none;transition:box-shadow .15s}
.mp-input:focus{box-shadow:0 0 0 4px rgba(246,173,85,.55)}
.mp-input.bad{border-color:#C53030;box-shadow:0 0 0 4px rgba(245,101,101,.3)}
.mp-eye{width:42px;flex:none;border:3px solid #2D3748;border-radius:12px;background:#FFF6E5;cursor:pointer;font-size:14px;box-shadow:0 3px 0 #2D3748}
.mp-eye:active{transform:translateY(3px);box-shadow:none}
.mp-err{font:700 10px 'Nunito',sans-serif;color:#C53030;margin-top:.25rem;min-height:12px}

.mp-actions{display:flex;gap:.5rem;flex-wrap:wrap;margin-top:.7rem}
.mp-btn{flex:1;min-width:140px;font:600 13px 'Fredoka','Nunito',sans-serif;border:3px solid #2D3748;border-radius:14px;
  padding:.65rem .7rem;cursor:pointer;box-shadow:0 4px 0 #2D3748;transition:transform .08s,filter .15s;color:#2D3748}
.mp-btn:hover{filter:brightness(1.06)}
.mp-btn:active{transform:translateY(3px);box-shadow:0 1px 0 #2D3748}
.mp-btn:disabled{opacity:.55;cursor:not-allowed;transform:none;box-shadow:0 4px 0 #2D3748}
.mp-test{background:linear-gradient(180deg,#90CDF4,#63B3ED)}
.mp-save{background:linear-gradient(180deg,#9AE6B4,#48BB78)}
.mp-demo{background:linear-gradient(180deg,#FBD38D,#F6AD55)}
.mp-play{background:linear-gradient(180deg,#9AE6B4,#48BB78)}
.mp-ghost{background:#FFFDF7}

.mp-confirm{margin-top:.6rem;border:3px solid #C53030;background:#FED7D7;border-radius:14px;padding:.7rem}
.mp-confirm[hidden]{display:none}
.mp-confirm p{font:800 11px 'Nunito',sans-serif;color:#742A2A;line-height:1.5}
.mp-confirm .mp-actions{margin-top:.5rem}
.mp-yes{background:linear-gradient(180deg,#FC8181,#E53E3E);color:#fff}

.mp-diag{margin-top:.8rem;border:2px solid #2D3748;border-radius:14px;overflow:hidden;background:#fff}
.mp-diag-head{font:800 10px 'Nunito',sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#4A5568;
  background:#FFF6E5;padding:.4rem .7rem;border-bottom:2px solid #2D3748}
.mp-row{display:flex;align-items:center;gap:.55rem;padding:.45rem .7rem;border-bottom:1px dashed rgba(45,55,72,.2);font:700 11px 'Nunito',sans-serif}
.mp-row:last-child{border-bottom:0}
.mp-ico{width:20px;height:20px;flex:none;border-radius:50%;border:2px solid #2D3748;display:flex;align-items:center;
  justify-content:center;font-size:10px;background:#EDF2F7}
.mp-row.ok .mp-ico{background:#9AE6B4}
.mp-row.warn .mp-ico{background:#FBD38D}
.mp-row.fail .mp-ico{background:#FEB2B2}
.mp-row.run .mp-ico{background:#BEE3F8;animation:mpSpin .8s linear infinite}
@keyframes mpSpin{to{transform:rotate(360deg)}}
.mp-row b{color:#2D3748;font-weight:800}
.mp-row span{color:#718096;font-weight:700;margin-left:auto;text-align:right;max-width:58%}

.mp-guide{margin-top:.8rem;border:2px dashed rgba(45,55,72,.45);border-radius:14px;padding:.7rem;background:#FFF6E5}
.mp-guide h4{font:600 13px 'Fredoka',sans-serif;color:#2D3748;margin-bottom:.4rem}
.mp-step{display:flex;gap:.5rem;font:700 11px 'Nunito',sans-serif;color:#4A5568;margin-bottom:.3rem;line-height:1.45}
.mp-num{width:18px;height:18px;flex:none;border-radius:50%;background:#2D3748;color:#FFF6E5;font-size:10px;
  display:flex;align-items:center;justify-content:center;font-weight:800}
.mp-mini-row{display:flex;gap:.4rem;flex-wrap:wrap;margin-top:.5rem}
.mp-mini{font:800 11px 'Nunito',sans-serif;border:2px solid #2D3748;border-radius:999px;padding:.3rem .8rem;
  background:#fff;cursor:pointer;box-shadow:0 2px 0 #2D3748;text-decoration:none;color:#2D3748;display:inline-block}
.mp-mini:active{transform:translateY(2px);box-shadow:none}
.mp-foot{font:700 10px 'Nunito',sans-serif;color:#718096;margin-top:.7rem;line-height:1.5}

#mp-toast-layer{position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:130;display:flex;flex-direction:column;
  align-items:center;gap:8px;pointer-events:none;width:max-content;max-width:92vw}
.mp-toast{background:#FFFDF7;border:2px solid #2D3748;border-radius:999px;box-shadow:3px 3px 0 rgba(45,55,72,.8);
  padding:.4rem 1rem;font:800 12px 'Nunito',sans-serif;color:#2D3748;max-width:92vw;text-align:center;
  animation:mpIn .25s cubic-bezier(.34,1.56,.64,1),mpOut .3s ease 2.4s forwards}
.mp-toast.good{background:#C6F6D5}.mp-toast.bad{background:#FED7D7}.mp-toast.gold{background:#FEFCBF}
@keyframes mpIn{from{transform:translateY(-16px) scale(.85);opacity:0}to{transform:translateY(0) scale(1);opacity:1}}
@keyframes mpOut{to{transform:translateY(-10px);opacity:0}}
@media (max-width:430px){.mp-btn{min-width:100%}.mp-row span{max-width:50%}.mp-title{font-size:18px}}
`;

  /* ---------- Diagnostik ---------- */
  var STEPS = [
    { id: 'lib', label: 'Library Supabase', run: function () {
        if (!window.supabase) throw new Error('Script CDN belum termuat');
        return Promise.resolve('supabase-js siap');
      } },
    { id: 'rest', label: 'REST API', run: function (u, k) {
        return fetch(u + '/rest/v1/', { headers: { apikey: k, Authorization: 'Bearer ' + k } })
          .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return 'Server merespons'; });
      } },
    { id: 'profiles', label: 'Tabel profiles', run: function (u, k) {
        return fetch(u + '/rest/v1/profiles?select=id&limit=1', { headers: { apikey: k, Authorization: 'Bearer ' + k } })
          .then(function (r) {
            if (!r.ok) throw new Error(r.status === 404 ? 'Tabel belum ada' : 'HTTP ' + r.status);
            return 'Siap dipakai';
          });
      } },
    { id: 'rooms', label: 'Tabel rooms', run: function (u, k) {
        return fetch(u + '/rest/v1/rooms?select=code&limit=1', { headers: { apikey: k, Authorization: 'Bearer ' + k } })
          .then(function (r) {
            if (!r.ok) throw new Error(r.status === 404 ? 'Tabel belum ada' : 'HTTP ' + r.status);
            return 'Siap dipakai';
          });
      } },
    { id: 'cosmetics', label: 'Katalog kosmetik', run: function (u, k) {
        return fetch(u + '/rest/v1/cosmetic_items?select=id&limit=20', { headers: { apikey: k, Authorization: 'Bearer ' + k } })
          .then(function (r) {
            if (!r.ok) throw new Error(r.status === 404 ? 'Tabel belum ada' : 'HTTP ' + r.status);
            return r.json();
          })
          .then(function (rows) {
            if (!rows.length) return { warn: true, message: 'Kosong — jalankan SQL' };
            return rows.length + ' item terisi';
          });
      } },
    { id: 'auth', label: 'Auth (guest/Google)', run: function (u, k) {
        return fetch(u + '/auth/v1/settings', { headers: { apikey: k } })
          .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
          .then(function (s) {
            var g = s && s.external && s.external.google ? 'Google ✓' : 'Google ✗';
            return g + ' · signup ' + (s && s.disable_signup ? 'off' : 'on');
          });
      } },
  ];

  /* ---------- UI ---------- */
  var modal = null, badges = [], busy = false, activePane = 'demo';

  function toast(msg, tone) {
    var layer = document.getElementById('mp-toast-layer');
    if (!layer) {
      layer = document.createElement('div');
      layer.id = 'mp-toast-layer';
      document.body.appendChild(layer);
    }
    while (layer.children.length >= 4) layer.firstChild.remove();
    var el = document.createElement('div');
    el.className = 'mp-toast ' + (tone || '');
    el.textContent = msg;
    layer.appendChild(el);
    setTimeout(function () { el.remove(); }, 2800);
  }

  function modeInfo() {
    if (isServerProfile()) return { cls: 'online', label: 'Server Online', detail: 'Profil tersimpan di Supabase — multiplayer lintas perangkat aktif.' };
    if (hasCreds()) return { cls: 'warn', label: 'Server • profil lokal', detail: 'Kredensial ada, tetapi profil masih lokal. Jalankan SQL skema lalu masuk ulang.' };
    return { cls: 'demo', label: 'Mode Demo', detail: 'Profil lokal di perangkat ini. Solo Bot Practice aktif penuh.' };
  }

  function refreshBadges() {
    var info = modeInfo();
    badges.forEach(function (b) {
      b.className = 'mp-badge ' + info.cls + (b.dataset.fixed ? ' mp-fixed' : '');
      b.innerHTML = '<span class="mp-dot"></span>' + info.label;
      b.title = info.detail + ' — klik untuk membuka panel mode';
    });
    if (!modal) return;
    var st = modal.querySelector('[data-status]');
    st.className = 'mp-status ' + info.cls;
    st.innerHTML = '<span class="mp-dot"></span><div><div>' +
      (info.cls === 'online' ? '🟢 ' : info.cls === 'warn' ? '🟠 ' : '🟡 ') + info.label +
      '</div><small>' + info.detail + (hasCreds() ? ' · ' + creds().url : '') + '</small></div>';
  }

  function setPane(name) {
    activePane = name;
    modal.querySelectorAll('[data-mode]').forEach(function (b) {
      b.classList.toggle('on', b.dataset.mode === name);
    });
    modal.querySelectorAll('[data-pane]').forEach(function (p) {
      p.hidden = p.dataset.pane !== name;
    });
  }

  function buildModal() {
    if (modal) return;
    modal = document.createElement('div');
    modal.className = 'mp-backdrop';
    modal.hidden = true;
    modal.innerHTML =
      '<div class="mp-card" role="dialog" aria-modal="true" aria-label="Mode dan Koneksi">' +
        '<div class="mp-head">' +
          '<div class="mp-icon">📡</div>' +
          '<div><div class="mp-title">Mode &amp; Koneksi</div>' +
          '<div class="mp-sub">Pilih cara bermain: demo lokal atau server online</div></div>' +
          '<button class="mp-x" data-close aria-label="Tutup">✕</button>' +
        '</div>' +
        '<div class="mp-body">' +
          '<div class="mp-status" data-status></div>' +
          '<div class="mp-seg">' +
            '<button data-mode="demo">🎮 Mode Demo<small>lokal · tanpa server</small></button>' +
            '<button data-mode="server">🌐 Mode Server<small>Supabase · lintas perangkat</small></button>' +
          '</div>' +

          '<div class="mp-pane" data-pane="demo">' +
            '<div class="mp-note">Mode Demo menyimpan profil, koin, dan kosmetik <b>di perangkat ini saja</b>. Semua mini-game, taruhan bot, evolusi telur, dan toko tetap berjalan penuh. Untuk balapan lintas perangkat, pindah ke Mode Server.</div>' +
            '<div class="mp-actions">' +
              '<button class="mp-btn mp-demo" data-demo>🎮 Aktifkan Mode Demo</button>' +
              '<button class="mp-btn mp-play" data-play>▶ Main Solo Bot</button>' +
            '</div>' +
            '<div class="mp-confirm" data-confirm hidden>' +
              '<p>Profil server akan dilepas dari perangkat ini dan profil demo baru dibuat. Data di Supabase tetap aman. Lanjutkan?</p>' +
              '<div class="mp-actions">' +
                '<button class="mp-btn mp-yes" data-demo-yes>Ya, aktifkan demo</button>' +
                '<button class="mp-btn mp-ghost" data-demo-no>Batal</button>' +
              '</div>' +
            '</div>' +
          '</div>' +

          '<div class="mp-pane" data-pane="server" hidden>' +
            '<div class="mp-field">' +
              '<div class="mp-label">Supabase Project URL</div>' +
              '<div class="mp-inputwrap"><input class="mp-input" data-url type="url" spellcheck="false" placeholder="https://abcdefgh.supabase.co"></div>' +
              '<div class="mp-err" data-err-url></div>' +
            '</div>' +
            '<div class="mp-field">' +
              '<div class="mp-label">Anon Public Key</div>' +
              '<div class="mp-inputwrap">' +
                '<input class="mp-input" data-key type="password" spellcheck="false" placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6...">' +
                '<button class="mp-eye" data-eye title="Tampilkan / sembunyikan">👁️</button>' +
              '</div>' +
              '<div class="mp-err" data-err-key></div>' +
            '</div>' +
            '<div class="mp-actions">' +
              '<button class="mp-btn mp-test" data-test>🔍 Tes Koneksi</button>' +
              '<button class="mp-btn mp-save" data-save>💾 Simpan &amp; Hubungkan</button>' +
            '</div>' +
            '<div class="mp-diag"><div class="mp-diag-head">Diagnostik</div><div data-diag>' +
              STEPS.map(function (s) {
                return '<div class="mp-row" data-row="' + s.id + '"><span class="mp-ico">•</span><b>' + s.label + '</b><span data-msg>belum diuji</span></div>';
              }).join('') +
            '</div></div>' +
            '<div class="mp-guide">' +
              '<h4>3 langkah mengaktifkan server</h4>' +
              '<div class="mp-step"><span class="mp-num">1</span><span>Buat project di supabase.com, buka <b>Project Settings → API</b>.</span></div>' +
              '<div class="mp-step"><span class="mp-num">2</span><span>Salin <b>Project URL</b> dan <b>anon public key</b> ke kolom di atas.</span></div>' +
              '<div class="mp-step"><span class="mp-num">3</span><span>Buka <b>SQL Editor</b>, jalankan skema BattleEgg, lalu tekan Simpan &amp; Hubungkan.</span></div>' +
              '<div class="mp-mini-row">' +
                '<button class="mp-mini" data-copy-sql>📋 Salin SQL Skema</button>' +
                '<a class="mp-mini" href="https://supabase.com/dashboard" target="_blank" rel="noopener">↗ Dashboard</a>' +
              '</div>' +
            '</div>' +
            '<p class="mp-foot">Anon key memang publik dan aman di browser selama Row Level Security aktif — skema BattleEgg sudah memasang policy hanya pemilik data yang bisa mengubah profilnya. Kredensial disimpan di perangkat ini saja.</p>' +
          '</div>' +
        '</div>' +
      '</div>';
    document.body.appendChild(modal);

    var c = creds();
    if (hasCreds()) {
      modal.querySelector('[data-url]').value = c.url;
      modal.querySelector('[data-key]').value = c.key;
    }

    modal.addEventListener('click', function (e) { if (e.target === modal) close(); });
    modal.querySelector('[data-close]').addEventListener('click', close);
    modal.querySelectorAll('[data-mode]').forEach(function (b) {
      b.addEventListener('click', function () { setPane(b.dataset.mode); });
    });
    modal.querySelector('[data-eye]').addEventListener('click', function () {
      var k = modal.querySelector('[data-key]');
      k.type = k.type === 'password' ? 'text' : 'password';
    });
    modal.querySelector('[data-test]').addEventListener('click', runDiagnostics);
    modal.querySelector('[data-save]').addEventListener('click', saveServer);
    modal.querySelector('[data-copy-sql]').addEventListener('click', copySQL);
    modal.querySelector('[data-demo]').addEventListener('click', function () {
      modal.querySelector('[data-confirm]').hidden = false;
    });
    modal.querySelector('[data-demo-no]').addEventListener('click', function () {
      modal.querySelector('[data-confirm]').hidden = true;
    });
    modal.querySelector('[data-demo-yes]').addEventListener('click', applyDemo);
    modal.querySelector('[data-play]').addEventListener('click', playSolo);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && modal && !modal.hidden) close();
    });
  }

  function open() {
    buildModal();
    var c = creds();
    if (hasCreds()) {
      modal.querySelector('[data-url]').value = c.url;
      modal.querySelector('[data-key]').value = c.key;
    }
    modal.querySelector('[data-confirm]').hidden = true;
    refreshBadges();
    setPane(hasCreds() ? 'server' : 'demo');
    modal.hidden = false;
  }
  function close() { if (modal) modal.hidden = true; }

  function validate(url, key) {
    var u = String(url || '').trim().replace(/\/+$/, '');
    var k = String(key || '').trim();
    if (!/^https:\/\/[a-z0-9-]+\.[a-z0-9.-]+/i.test(u)) {
      return { ok: false, field: 'url', message: 'URL harus seperti https://abcdefgh.supabase.co' };
    }
    if (k.length < 40) return { ok: false, field: 'key', message: 'Anon key terlalu pendek — salin key lengkap dari dashboard.' };
    return { ok: true, url: u, key: k };
  }

  function setRow(id, state, message) {
    var row = modal.querySelector('[data-row="' + id + '"]');
    if (!row) return;
    row.className = 'mp-row ' + state;
    row.querySelector('.mp-ico').textContent = state === 'ok' ? '✓' : state === 'fail' ? '✕' : state === 'warn' ? '!' : '•';
    row.querySelector('[data-msg]').textContent = message;
  }

  function runDiagnostics() {
    if (busy) return;
    var urlEl = modal.querySelector('[data-url]'), keyEl = modal.querySelector('[data-key]');
    modal.querySelector('[data-err-url]').textContent = '';
    modal.querySelector('[data-err-key]').textContent = '';
    urlEl.classList.remove('bad'); keyEl.classList.remove('bad');
    var v = validate(urlEl.value, keyEl.value);
    if (!v.ok) {
      modal.querySelector('[data-err-' + v.field + ']').textContent = v.message;
      (v.field === 'url' ? urlEl : keyEl).classList.add('bad');
      toast('⚠️ ' + v.message, 'bad');
      return;
    }
    busy = true;
    var btn = modal.querySelector('[data-test]');
    btn.disabled = true; btn.textContent = '⏳ Menguji…';
    var failed = 0;
    var chain = Promise.resolve();
    STEPS.forEach(function (step) {
      chain = chain.then(function () {
        setRow(step.id, 'run', 'menghubungkan…');
        return Promise.resolve()
          .then(function () { return step.run(v.url, v.key); })
          .then(function (res) {
            if (res && typeof res === 'object' && res.warn) { failed++; setRow(step.id, 'warn', res.message); }
            else setRow(step.id, 'ok', String(res));
          })
          .catch(function (err) {
            failed++;
            var m = String(err && err.message || err);
            setRow(step.id, 'fail', m === 'Failed to fetch' ? 'Gagal terhubung / CORS' : m);
          });
      });
    });
    chain.then(function () {
      btn.disabled = false; btn.textContent = '🔍 Tes Koneksi';
      busy = false;
      toast(failed === 0 ? '✅ Semua pemeriksaan lolos — siap disimpan!' : '⚠️ ' + failed + ' pemeriksaan bermasalah', failed === 0 ? 'good' : 'bad');
    });
  }

  function saveServer() {
    var urlEl = modal.querySelector('[data-url]'), keyEl = modal.querySelector('[data-key]');
    var v = validate(urlEl.value, keyEl.value);
    modal.querySelector('[data-err-url]').textContent = '';
    modal.querySelector('[data-err-key]').textContent = '';
    if (!v.ok) {
      modal.querySelector('[data-err-' + v.field + ']').textContent = v.message;
      (v.field === 'url' ? urlEl : keyEl).classList.add('bad');
      toast('⚠️ ' + v.message, 'bad');
      return;
    }
    writeJSON(CFG_KEY, { url: v.url, key: v.key });
    window.BATTLEEGG_SUPABASE_URL = v.url;
    window.BATTLEEGG_SUPABASE_ANON_KEY = v.key;
    var btn = modal.querySelector('[data-save]');
    btn.disabled = true; btn.textContent = '🔄 Memuat ulang…';
    toast('💾 Tersimpan — menghubungkan ulang…', 'good');
    setTimeout(function () { window.location.reload(); }, 900);
  }

  function applyDemo() {
    removeKey(CFG_KEY);
    removeKey(PROFILE_KEY);
    removeKey(INV_KEY);
    delete window.BATTLEEGG_SUPABASE_URL;
    delete window.BATTLEEGG_SUPABASE_ANON_KEY;
    toast('🎮 Mode Demo aktif — memuat ulang…', 'gold');
    setTimeout(function () {
      var u = new URL(window.location.href);
      u.searchParams.delete('sb_url');
      u.searchParams.delete('sb_key');
      window.location.href = u.toString();
    }, 800);
  }

  function playSolo() {
    close();
    var lobby = document.getElementById('view-lobby');
    var go = function () {
      var btn = document.getElementById('btn-quick-play');
      if (btn) { btn.scrollIntoView({ behavior: 'smooth', block: 'center' }); btn.click(); }
      else toast('Buka lobi dulu untuk memulai Solo Bot Practice.', 'gold');
    };
    if (lobby && lobby.classList.contains('hidden')) {
      var guest = document.getElementById('btn-login-guest');
      if (guest) { guest.click(); setTimeout(go, 900); return; }
    }
    go();
  }

  function copySQL() {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(SCHEMA_SQL).then(
        function () { toast('📋 SQL skema disalin — tempel di Supabase SQL Editor', 'good'); },
        function () { fallbackCopy(); }
      );
    } else fallbackCopy();
  }
  function fallbackCopy() {
    var ta = document.createElement('textarea');
    ta.value = SCHEMA_SQL;
    ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast('📋 SQL skema disalin', 'good'); }
    catch (e) { toast('Salin manual: buka js/mode-panel.js bagian SCHEMA_SQL', 'gold'); }
    ta.remove();
  }

  function makeBadge(fixed) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'mp-badge demo' + (fixed ? ' mp-fixed' : '');
    if (fixed) b.dataset.fixed = '1';
    b.addEventListener('click', open);
    badges.push(b);
    return b;
  }

  function init() {
    var style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    buildModal();

    var mounted = false;
    var lobbyAnchor = document.getElementById('btn-open-shop') || document.getElementById('btn-logout');
    if (lobbyAnchor && lobbyAnchor.parentNode) {
      lobbyAnchor.parentNode.insertBefore(makeBadge(false), lobbyAnchor);
      mounted = true;
    }
    var authAnchor = document.getElementById('auth-platform-badge');
    if (authAnchor && authAnchor.parentNode) {
      var ab = makeBadge(false);
      ab.style.marginTop = '6px';
      authAnchor.parentNode.insertBefore(ab, authAnchor.nextSibling);
      mounted = true;
    }
    if (!mounted) document.body.appendChild(makeBadge(true));

    refreshBadges();
    setInterval(refreshBadges, 4000);
    window.BattleEggModePanel = { open: open, close: close, refresh: refreshBadges };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();