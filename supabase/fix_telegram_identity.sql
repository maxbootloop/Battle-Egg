-- supabase/fix_telegram_identity.sql
-- ============================================================================
-- Akar masalah "Profil tidak terbentuk" di web: fallback anonim mencoba
-- menge-stamp telegram_id yang SUDAH dimiliki akun Android (unique index) ->
-- conflict 23505 -> profil anon tidak pernah tercipta.
-- Fix: bootstrap (trigger + RPC) men-null-kan telegram_id bila sudah dimiliki
-- user lain, sehingga profil selalu tercipta tanpa melanggar unique index.
-- Jalankan di Supabase → SQL Editor. Idempotent.
-- ============================================================================

create or replace function public.ensure_my_profile()
returns public.profiles
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_meta jsonb; v_username text; v_provider text; v_tgid bigint;
  rec public.profiles;
begin
  if v_uid is null then raise exception 'no_auth'; end if;
  select raw_user_meta_data into v_meta from auth.users where id = v_uid;
  v_username := coalesce(v_meta->>'username', v_meta->>'full_name', v_meta->>'name', 'Player_' || substr(v_uid::text,1,8));
  v_provider := coalesce(v_meta->>'auth_provider','guest');
  begin v_tgid := nullif(v_meta->>'telegram_id','')::bigint; exception when others then v_tgid := null; end;
  -- Hindari rebutan telegram_id dengan akun lain (penyebab conflict di web).
  if v_tgid is not null and exists (select 1 from public.profiles where telegram_id = v_tgid and id <> v_uid) then
    v_tgid := null;
  end if;

  insert into public.profiles (id, username, auth_provider, telegram_id)
  values (v_uid, v_username, v_provider, v_tgid)
  on conflict (id) do update set
    username = excluded.username,
    auth_provider = excluded.auth_provider,
    telegram_id = coalesce(public.profiles.telegram_id, excluded.telegram_id);

  insert into public.user_inventory (user_id, item_id)
  select v_uid, v.item from (values ('classic'),('freeze')) v(item)
  where exists (select 1 from public.cosmetic_items ci where ci.id = v.item)
  on conflict (user_id,item_id) do nothing;

  select * into rec from public.profiles where id = v_uid;
  return rec;
end $$;
revoke all on function public.ensure_my_profile() from public;
grant execute on function public.ensure_my_profile() to anon, authenticated;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_tgid bigint;
begin
  begin v_tgid := nullif(new.raw_user_meta_data->>'telegram_id','')::bigint; exception when others then v_tgid := null; end;
  if v_tgid is not null and exists (select 1 from public.profiles where telegram_id = v_tgid and id <> new.id) then
    v_tgid := null;
  end if;
  insert into public.profiles (id, username, auth_provider, telegram_id)
  values (new.id,
    coalesce(new.raw_user_meta_data->>'username', new.raw_user_meta_data->>'full_name', 'Player_' || substr(new.id::text,1,8)),
    coalesce(new.raw_user_meta_data->>'auth_provider','guest'), v_tgid)
  on conflict (id) do nothing;
  insert into public.user_inventory (user_id, item_id)
  select new.id, v.item from (values ('classic'),('freeze')) v(item)
  where exists (select 1 from public.cosmetic_items ci where ci.id = v.item)
  on conflict (user_id,item_id) do nothing;
  return new;
exception when others then
  raise warning 'handle_new_user warning for %: %', new.id, sqlerrm;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();