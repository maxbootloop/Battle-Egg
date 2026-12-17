-- ============================================================================
-- BattleEgg Portal - Perbaikan FK room_host_id_fkey
-- Menjamin setiap auth.users punya baris public.profiles (trigger + backfill),
-- plus RLS policies agar insert room & update profil diizinkan.
-- Idempotent: aman dijalankan berulang kali.
-- ============================================================================
create extension if not exists pgcrypto;

-- 1) Tabel profiles -----------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null default 'EggRacer',
  telegram_id bigint,
  auth_provider text default 'guest',
  coins integer not null default 250,
  gems integer not null default 120,
  shield_active boolean not null default false,
  wins integer not null default 0,
  matches_played integer not null default 0,
  equipped_egg_skin text not null default 'classic',
  equipped_card_back text not null default 'classic',
  equipped_attack_fx text not null default 'freeze',
  created_at timestamptz not null default now()
);
alter table public.profiles add column if not exists username text not null default 'EggRacer';
alter table public.profiles add column if not exists telegram_id bigint;
alter table public.profiles add column if not exists auth_provider text default 'guest';
alter table public.profiles add column if not exists coins integer not null default 250;
alter table public.profiles add column if not exists gems integer not null default 120;
alter table public.profiles add column if not exists shield_active boolean not null default false;
alter table public.profiles add column if not exists wins integer not null default 0;
alter table public.profiles add column if not exists matches_played integer not null default 0;
alter table public.profiles add column if not exists equipped_egg_skin text not null default 'classic';
alter table public.profiles add column if not exists equipped_card_back text not null default 'classic';
alter table public.profiles add column if not exists equipped_attack_fx text not null default 'freeze';

-- 2) Tabel inventory ----------------------------------------------------------
create table if not exists public.user_inventory (
  user_id uuid not null references public.profiles(id) on delete cascade,
  item_id text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, item_id)
);

-- 3) Tabel rooms (FK ke profiles) ---------------------------------------------
create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  host_id uuid not null references public.profiles(id) on delete cascade,
  game_type text not null default 'balloon',
  mode text not null default 'ffa',
  max_players integer not null default 5,
  seed text,
  status text not null default 'waiting',
  created_at timestamptz not null default now()
);
alter table public.rooms add column if not exists game_type text not null default 'balloon';
alter table public.rooms add column if not exists mode text not null default 'ffa';
alter table public.rooms add column if not exists max_players integer not null default 5;
alter table public.rooms add column if not exists seed text;
alter table public.rooms add column if not exists status text not null default 'waiting';

-- 4) Backfill: semua auth user yang sudah ada diberi profil --------------------
insert into public.profiles (id, username, auth_provider)
select u.id,
  coalesce(u.raw_user_meta_data->>'username', u.raw_user_meta_data->>'full_name', 'Player'),
  coalesce(u.raw_user_meta_data->>'auth_provider', 'guest')
from auth.users u
on conflict (id) do nothing;

insert into public.user_inventory (user_id, item_id)
select p.id, x.item from public.profiles p cross join (values ('classic'), ('freeze')) as x(item)
on conflict (user_id, item_id) do nothing;

-- 5) Trigger: user baru (Google / anonymous / Telegram) otomatis punya profil --
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, username, auth_provider)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'username', new.raw_user_meta_data->>'full_name', 'Player'),
    coalesce(new.raw_user_meta_data->>'auth_provider', 'guest')
  )
  on conflict (id) do nothing;
  insert into public.user_inventory (user_id, item_id)
  values (new.id, 'classic'), (new.id, 'freeze')
  on conflict (user_id, item_id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 6) RLS policies --------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.user_inventory enable row level security;
alter table public.rooms enable row level security;

drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select using (true);
drop policy if exists profiles_insert_own on public.profiles;
create policy profiles_insert_own on public.profiles for insert with check (auth.uid() = id);
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update using (auth.uid() = id);

drop policy if exists inventory_read_own on public.user_inventory;
create policy inventory_read_own on public.user_inventory for select using (auth.uid() = user_id);
drop policy if exists inventory_insert_own on public.user_inventory;
create policy inventory_insert_own on public.user_inventory for insert with check (auth.uid() = user_id);

drop policy if exists rooms_read on public.rooms;
create policy rooms_read on public.rooms for select using (true);
drop policy if exists rooms_insert_host on public.rooms;
create policy rooms_insert_host on public.rooms for insert with check (auth.uid() = host_id);
drop policy if exists rooms_update_host on public.rooms;
create policy rooms_update_host on public.rooms for update using (auth.uid() = host_id);

-- 7) Grants --------------------------------------------------------------------
grant usage on schema public to anon, authenticated;
grant select on public.profiles to anon, authenticated;
grant insert, update on public.profiles to authenticated;
grant select on public.rooms to anon, authenticated;
grant insert, update on public.rooms to authenticated;
grant select, insert on public.user_inventory to authenticated;