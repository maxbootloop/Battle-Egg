-- role admin di profil yang sudah ada
alter table public.profiles
  add column if not exists role text not null default 'player'
  check (role in ('player','moderator','admin'));

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from profiles where id = auth.uid() and role = 'admin');
$$;

-- satu tabel untuk semua aset kosmetik
create table if not exists public.game_assets (
  id            text primary key,                 -- slug: 'capybara', 'golden_shell', 'fire_ring'
  kind          text not null check (kind in ('egg_skin','pet_path','accessory','card_back','attack_fx','shield')),
  slot          text,                             -- untuk accessory: aura|floating|pedestal; untuk pet_path: family
  name          text not null,
  description   text default '',
  rarity        text not null default 'common',
  price_gems    integer not null default 0,
  status        text not null default 'draft' check (status in ('draft','active','archived')),
  render_type   text not null default 'svg' check (render_type in ('svg','webp','png')),
  render_key    text,                             -- kunci di registry SVG, mis. 'capybara.stage5'
  asset_url     text,                             -- dipakai kalau render_type <> 'svg'
  meta          jsonb not null default '{}',      -- {shell:'#..',accent:'#..',stage4Name:'..',stage5Name:'..',triggerRule:'..'}
  sort_order    integer default 100,
  created_at    timestamptz default now(),
  updated_at    timestamptz default now(),
  published_at  timestamptz
);
alter table public.game_assets enable row level security;

drop policy if exists assets_read_all on public.game_assets;
create policy assets_read_all on public.game_assets
  for select using (status = 'active' or public.is_admin());

drop policy if exists assets_admin_write on public.game_assets;
create policy assets_admin_write on public.game_assets
  for all using (public.is_admin()) with check (public.is_admin());

-- event musiman
create table if not exists public.game_events (
  id          text primary key,
  name        text not null,
  description text default '',
  starts_at   timestamptz not null,
  ends_at     timestamptz not null,
  status      text not null default 'draft' check (status in ('draft','active','archived')),
  rules       jsonb not null default '{}',   -- {bonus_gems_pct:50, featured_assets:['sakura_blush'], banner:'sakura'}
  created_at  timestamptz default now()
);
alter table public.game_events enable row level security;
create policy events_read on public.game_events for select using (status='active' or public.is_admin());
create policy events_admin on public.game_events for all using (public.is_admin()) with check (public.is_admin());

-- versi config untuk cache-busting & rollback
create table if not exists public.config_versions (
  version     bigint primary key generated always as identity,
  payload     jsonb not null,
  created_at  timestamptz default now(),
  created_by  uuid references auth.users(id)
);
alter table public.config_versions enable row level security;
create policy cfg_read on public.config_versions for select using (true);
create policy cfg_admin on public.config_versions for all using (public.is_admin()) with check (public.is_admin());