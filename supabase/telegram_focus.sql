-- ============================================================================
-- BattleEgg Portal - Fokus Telegram: identitas Telegram & room selalu server
-- Idempotent, aman dijalankan berulang di Supabase SQL Editor.
-- ============================================================================
create extension if not exists pgcrypto;

alter table public.profiles add column if not exists telegram_id bigint;
alter table public.profiles add column if not exists auth_provider text default 'guest';

create unique index if not exists profiles_telegram_id_uidx
  on public.profiles(telegram_id) where telegram_id is not null;

alter table public.rooms add column if not exists status text not null default 'waiting';
create index if not exists rooms_status_idx on public.rooms(status, created_at desc);

-- Trigger user baru: profil + inventory selalu terbentuk (FK rooms aman)
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, username, auth_provider, telegram_id)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'username', new.raw_user_meta_data->>'full_name', 'Player'),
    coalesce(new.raw_user_meta_data->>'auth_provider', 'guest'),
    nullif(new.raw_user_meta_data->>'telegram_id', '')::bigint
  )
  on conflict (id) do nothing;

  insert into public.user_inventory (user_id, item_id)
  select new.id, v.item from (values ('classic'), ('freeze')) as v(item)
  where exists (select 1 from public.cosmetic_items ci where ci.id = v.item)
    and not exists (select 1 from public.user_inventory ui where ui.user_id = new.id and ui.item_id = v.item);
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill user lama agar tidak ada profil hilang
insert into public.profiles (id, username, auth_provider)
select u.id,
  coalesce(u.raw_user_meta_data->>'username', u.raw_user_meta_data->>'full_name', 'Player'),
  coalesce(u.raw_user_meta_data->>'auth_provider', 'guest')
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id);

insert into public.user_inventory (user_id, item_id)
select p.id, v.item from public.profiles p cross join (values ('classic'), ('freeze')) as v(item)
where exists (select 1 from public.cosmetic_items ci where ci.id = v.item)
  and not exists (select 1 from public.user_inventory ui where ui.user_id = p.id and ui.item_id = v.item);

-- RLS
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

-- Bersihkan room menggantung (> 6 jam)
create or replace function public.cleanup_stale_rooms()
returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  delete from public.rooms where created_at < now() - interval '6 hours';
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.cleanup_stale_rooms() from public;