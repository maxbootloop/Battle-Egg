-- supabase/repair_profiles_rooms.sql
-- ============================================================================
-- BattleEgg Portal - Perbaikan definitif FK rooms_host_id_fkey
-- Jalankan sekali di Supabase → SQL Editor. Idempotent, aman diulang.
-- Memperbaiki: profil hilang, trigger user baru, target FK rooms, kolom stake.
-- ============================================================================
create extension if not exists pgcrypto;

-- 1) Profiles: tabel + kolom + primary key -----------------------------------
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
alter table public.profiles add column if not exists created_at timestamptz not null default now();

do $$ begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.profiles'::regclass and contype = 'p'
  ) then
    alter table public.profiles add primary key (id);
  end if;
end $$;

create unique index if not exists profiles_telegram_id_uidx
  on public.profiles(telegram_id) where telegram_id is not null;

-- 2) Katalog + inventory (dipakai trigger user baru) -------------------------
create table if not exists public.cosmetic_items (
  id text primary key,
  category text not null default 'egg_skin',
  name text not null default 'Item',
  description text not null default '',
  price_gems integer not null default 0,
  created_at timestamptz not null default now()
);
insert into public.cosmetic_items (id, category, name, description, price_gems)
select v.id, v.category, v.name, v.description, v.price_gems
from (values
  ('classic','egg_skin','Classic Cream','Cangkang telur klasik bersih & ikonik.',0),
  ('freeze','attack_fx','Ice Freeze','Membekukan layar lawan selama 2 detik.',0)
) as v(id,category,name,description,price_gems)
where not exists (select 1 from public.cosmetic_items ci where ci.id = v.id);

create table if not exists public.user_inventory (
  user_id uuid not null references public.profiles(id) on delete cascade,
  item_id text not null references public.cosmetic_items(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, item_id)
);

-- 3) Backfill: setiap auth.users wajib punya profil --------------------------
insert into public.profiles (id, username, auth_provider, telegram_id)
select u.id,
  coalesce(u.raw_user_meta_data->>'username', u.raw_user_meta_data->>'full_name', 'Player'),
  coalesce(u.raw_user_meta_data->>'auth_provider','guest'),
  nullif(u.raw_user_meta_data->>'telegram_id','')::bigint
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id)
on conflict (id) do nothing;

insert into public.user_inventory (user_id, item_id)
select p.id, v.item
from public.profiles p
cross join (values ('classic'),('freeze')) as v(item)
where exists (select 1 from public.cosmetic_items ci where ci.id = v.item)
  and not exists (
    select 1 from public.user_inventory ui where ui.user_id = p.id and ui.item_id = v.item
  )
on conflict (user_id, item_id) do nothing;

-- 4) Trigger user baru -------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, username, auth_provider, telegram_id)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'username', new.raw_user_meta_data->>'full_name', 'Player'),
    coalesce(new.raw_user_meta_data->>'auth_provider','guest'),
    nullif(new.raw_user_meta_data->>'telegram_id','')::bigint
  )
  on conflict (id) do nothing;

  insert into public.user_inventory (user_id, item_id)
  select new.id, v.item from (values ('classic'),('freeze')) as v(item)
  where exists (select 1 from public.cosmetic_items ci where ci.id = v.item)
    and not exists (
      select 1 from public.user_inventory ui where ui.user_id = new.id and ui.item_id = v.item
    )
  on conflict (user_id, item_id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 5) Rooms: tabel + kolom stake + FK diarahkan ulang ke profiles -------------
create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  host_id uuid not null,
  game_type text not null default 'balloon',
  mode text not null default 'ffa',
  max_players integer not null default 5,
  seed text,
  status text not null default 'waiting',
  bet_amount integer not null default 50,
  created_at timestamptz not null default now()
);
alter table public.rooms add column if not exists game_type text not null default 'balloon';
alter table public.rooms add column if not exists mode text not null default 'ffa';
alter table public.rooms add column if not exists max_players integer not null default 5;
alter table public.rooms add column if not exists seed text;
alter table public.rooms add column if not exists status text not null default 'waiting';
alter table public.rooms add column if not exists bet_amount integer not null default 50;
alter table public.rooms add column if not exists created_at timestamptz not null default now();

-- Bersihkan room yatim agar FK bisa dipasang ketat
delete from public.rooms r
where not exists (select 1 from public.profiles p where p.id = r.host_id);

alter table public.rooms drop constraint if exists rooms_host_id_fkey;
alter table public.rooms
  add constraint rooms_host_id_fkey
  foreign key (host_id) references public.profiles(id) on delete cascade;

create index if not exists rooms_status_idx on public.rooms(status, created_at desc);
create index if not exists rooms_matchmake_idx
  on public.rooms(status, game_type, mode, bet_amount, created_at desc);

-- 6) RLS + grants ------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.user_inventory enable row level security;
alter table public.rooms enable row level security;
alter table public.cosmetic_items enable row level security;

drop policy if exists cosmetic_read on public.cosmetic_items;
create policy cosmetic_read on public.cosmetic_items for select using (true);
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

grant usage on schema public to anon, authenticated;
grant select on public.cosmetic_items to anon, authenticated;
grant select on public.profiles to anon, authenticated;
grant insert, update on public.profiles to authenticated;
grant select on public.rooms to anon, authenticated;
grant insert, update on public.rooms to authenticated;
grant select, insert on public.user_inventory to authenticated;