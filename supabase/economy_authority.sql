-- supabase/economy_authority.sql
-- ============================================================================
-- BattleEgg Portal - FASE 3a: Ekonomi server-authoritative + anti-cheat.
-- Koin/gems/wins/shield hanya boleh diubah oleh fungsi SECURITY DEFINER.
-- Escrow taruhan dipasang di awal, diselesaikan di akhir (idempotent).
-- Jalankan sekali di Supabase SQL Editor. Idempotent.
--
-- FIX v2:
--  - Grant UPDATE kolom `equipped_pet_path` (sebelumnya tertinggal dari
--    CLIENT_WRITABLE di js/auth.js, sehingga update pet path gagal diam-diam).
--  - settle_bet_match(): kalau escrow sudah settled tapi `result` NULL (sisa
--    versi lama), JANGAN kembalikan NULL — kembalikan jsonb ok:true supaya
--    klien tidak jatuh ke jalur apply_match_result/local.
-- ============================================================================
create extension if not exists pgcrypto;

alter table public.profiles add column if not exists last_bailout timestamptz;

create table if not exists public.match_escrow (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  match_key text not null,
  amount integer not null,
  settled boolean not null default false,
  result jsonb,
  created_at timestamptz not null default now(),
  unique (user_id, match_key)
);
alter table public.match_escrow enable row level security;
drop policy if exists escrow_read_own on public.match_escrow;
create policy escrow_read_own on public.match_escrow for select using (auth.uid() = user_id);
revoke all on public.match_escrow from anon, authenticated;
grant select on public.match_escrow to authenticated;

-- Kunci kolom ekonomi dari klien; hanya kosmetik/username yang boleh ditulis.
revoke update on public.profiles from authenticated;
grant update (username, equipped_egg_skin, equipped_card_back, equipped_attack_fx, equipped_pet_path)
  on public.profiles to authenticated;
revoke insert on public.profiles from authenticated;
grant insert (id, username, auth_provider, telegram_id) on public.profiles to authenticated;

-- ---------------- place_bet: escrow di awal ----------------
create or replace function public.place_bet(p_match_key text, p_amount integer)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_coins integer; v_new integer;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'reason', 'no_auth'); end if;
  if exists (select 1 from match_escrow where user_id = v_uid and match_key = p_match_key and settled = false) then
    select coins into v_new from profiles where id = v_uid;
    return jsonb_build_object('ok', true, 'already', true, 'coins', v_new);
  end if;
  select coins into v_coins from profiles where id = v_uid for update;
  if v_coins is null then return jsonb_build_object('ok', false, 'reason', 'no_profile'); end if;
  if v_coins < p_amount then return jsonb_build_object('ok', false, 'reason', 'insufficient', 'coins', v_coins); end if;
  update profiles set coins = coins - p_amount where id = v_uid;
  insert into match_escrow (user_id, match_key, amount) values (v_uid, p_match_key, p_amount)
    on conflict (user_id, match_key) do nothing;
  select coins into v_new from profiles where id = v_uid;
  return jsonb_build_object('ok', true, 'coins', v_new);
end $$;

-- ---------------- settle_bet_match: payout di akhir ----------------
create or replace function public.settle_bet_match(
  p_match_key text, p_placement integer, p_total integer,
  p_mode text, p_is_win_team boolean, p_bet integer
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_esc match_escrow%rowtype;
  v_amount integer; v_coins integer; v_gems integer; v_shield boolean;
  v_oldstage integer; v_newstage integer; v_delta integer; v_gemsdelta integer;
  v_newcoins integer; v_newgems integer; v_status text := 'same'; v_floor integer;
  v_wins integer; v_matches integer;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'reason', 'no_auth'); end if;
  select * into v_esc from match_escrow where user_id = v_uid and match_key = p_match_key;

  -- FIX v2: escrow sudah settled → kembalikan result. Kalau result NULL
  -- (misal sisa versi lama), jangan return null — bangun payload ok:true
  -- supaya klien tidak jatuh ke jalur fallback/local.
  if found and v_esc.settled then
    if v_esc.result is not null then
      return v_esc.result;
    end if;
    select coins, gems into v_coins, v_gems from profiles where id = v_uid;
    return jsonb_build_object(
      'ok', true, 'coin_delta', 0, 'gems_delta', 0,
      'new_coins', coalesce(v_coins, 0), 'new_gems', coalesce(v_gems, 0),
      'old_stage', 1, 'new_stage', 1, 'evolution_status', 'same',
      'shield_active', false, 'already_settled', true
    );
  end if;

  v_amount := coalesce(v_esc.amount, p_bet);

  select coins, gems, shield_active, wins, matches_played
    into v_coins, v_gems, v_shield, v_wins, v_matches
    from profiles where id = v_uid for update;
  v_oldstage := case when v_coins >= 10000 then 5 when v_coins >= 4000 then 4
                     when v_coins >= 1500 then 3 when v_coins >= 500 then 2 else 1 end;

  if p_mode = '2v2' then
    if p_is_win_team then v_delta := v_amount; v_gemsdelta := 10; else v_delta := -v_amount; v_gemsdelta := 0; end if;
  else
    if p_placement = 1 then
      v_delta := case when p_total >= 3 then round(v_amount * 1.5) else v_amount end; v_gemsdelta := 15;
    elsif p_placement = 2 and p_total >= 4 then v_delta := round(v_amount * 0.25); v_gemsdelta := 5;
    else v_delta := -v_amount; v_gemsdelta := 0; end if;
  end if;

  v_newcoins := greatest(0, v_coins + v_delta);
  v_newgems := greatest(0, v_gems + v_gemsdelta);
  v_newstage := case when v_newcoins >= 10000 then 5 when v_newcoins >= 4000 then 4
                     when v_newcoins >= 1500 then 3 when v_newcoins >= 500 then 2 else 1 end;
  if v_newstage > v_oldstage then v_status := 'evolved';
  elsif v_newstage < v_oldstage then
    if v_shield then
      v_floor := case v_oldstage when 2 then 500 when 3 then 1500 when 4 then 4000 else 10000 end;
      v_newcoins := greatest(v_newcoins, v_floor); v_newstage := v_oldstage;
      v_shield := false; v_status := 'shield_saved';
    else v_status := 'devolved'; end if;
  end if;

  update profiles set coins = v_newcoins, gems = v_newgems, shield_active = v_shield,
    wins = v_wins + case when (p_placement = 1 or p_is_win_team) then 1 else 0 end,
    matches_played = v_matches + 1
    where id = v_uid;

  if found then
    update match_escrow set settled = true,
      result = jsonb_build_object('ok', true, 'coin_delta', v_newcoins - v_coins, 'gems_delta', v_newgems - v_gems,
        'new_coins', v_newcoins, 'new_gems', v_newgems, 'old_stage', v_oldstage, 'new_stage', v_newstage,
        'evolution_status', v_status, 'shield_active', v_shield)
      where id = v_esc.id;
  else
    insert into match_escrow (user_id, match_key, amount, settled, result)
      values (v_uid, p_match_key, v_amount, true,
        jsonb_build_object('ok', true, 'coin_delta', v_newcoins - v_coins, 'gems_delta', v_newgems - v_gems,
          'new_coins', v_newcoins, 'new_gems', v_newgems, 'old_stage', v_oldstage, 'new_stage', v_newstage,
          'evolution_status', v_status, 'shield_active', v_shield));
  end if;

  return jsonb_build_object('ok', true, 'coin_delta', v_newcoins - v_coins, 'gems_delta', v_newgems - v_gems,
    'new_coins', v_newcoins, 'new_gems', v_newgems, 'old_stage', v_oldstage, 'new_stage', v_newstage,
    'evolution_status', v_status, 'shield_active', v_shield);
end $$;

create or replace function public.forfeit_bet(p_match_key text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_esc match_escrow%rowtype; v_coins integer; v_gems integer; v_wins integer; v_m integer; v_shield boolean;
begin
  if v_uid is null then return jsonb_build_object('ok', false); end if;
  select * into v_esc from match_escrow where user_id = v_uid and match_key = p_match_key;
  if not found or v_esc.settled then
    return coalesce(v_esc.result, jsonb_build_object('ok', true));
  end if;
  select coins, gems, shield_active, wins, matches_played into v_coins, v_gems, v_shield, v_wins, v_m
    from profiles where id = v_uid for update;
  update profiles set matches_played = v_m + 1 where id = v_uid;
  update match_escrow set settled = true,
    result = jsonb_build_object('ok', true, 'coin_delta', 0, 'gems_delta', 0, 'new_coins', v_coins,
      'new_gems', v_gems, 'evolution_status', 'same', 'shield_active', v_shield, 'forfeit', true)
    where id = v_esc.id;
  return jsonb_build_object('ok', true, 'coin_delta', 0, 'gems_delta', 0, 'new_coins', v_coins,
    'new_gems', v_gems, 'evolution_status', 'same', 'shield_active', v_shield, 'forfeit', true);
end $$;

-- ---------------- purchase_item ----------------
create or replace function public.purchase_item(p_item_id text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_price integer; v_cat text; v_gems integer;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'reason', 'no_auth'); end if;
  select price_gems, category into v_price, v_cat from cosmetic_items where id = p_item_id;
  if not found then return jsonb_build_object('ok', false, 'reason', 'no_item'); end if;
  if exists (select 1 from user_inventory where user_id = v_uid and item_id = p_item_id) and v_cat <> 'shield' then
    return jsonb_build_object('ok', false, 'reason', 'owned');
  end if;
  select gems into v_gems from profiles where id = v_uid for update;
  if v_gems < v_price then return jsonb_build_object('ok', false, 'reason', 'insufficient', 'gems', v_gems); end if;
  update profiles set gems = gems - v_price,
    shield_active = case when v_cat = 'shield' then true else shield_active end
    where id = v_uid;
  insert into user_inventory (user_id, item_id) values (v_uid, p_item_id)
    on conflict (user_id, item_id) do nothing;
  select gems into v_gems from profiles where id = v_uid;
  return jsonb_build_object('ok', true, 'gems', v_gems);
end $$;

-- ---------------- claim_bailout (cooldown 30 menit) ----------------
create or replace function public.claim_bailout()
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_coins integer; v_last timestamptz;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'reason', 'no_auth'); end if;
  select coins, last_bailout into v_coins, v_last from profiles where id = v_uid for update;
  if v_coins >= 50 then return jsonb_build_object('ok', false, 'reason', 'not_eligible', 'coins', v_coins); end if;
  if v_last is not null and now() - v_last < interval '30 minutes' then
    return jsonb_build_object('ok', false, 'reason', 'cooldown', 'coins', v_coins);
  end if;
  update profiles set coins = coins + 100, last_bailout = now() where id = v_uid;
  select coins into v_coins from profiles where id = v_uid;
  return jsonb_build_object('ok', true, 'coins', v_coins);
end $$;

revoke all on function public.place_bet(text, integer) from public;
revoke all on function public.settle_bet_match(text, integer, integer, text, boolean, integer) from public;
revoke all on function public.forfeit_bet(text) from public;
revoke all on function public.purchase_item(text) from public;
revoke all on function public.claim_bailout() from public;
grant execute on function public.place_bet(text, integer) to authenticated;
grant execute on function public.settle_bet_match(text, integer, integer, text, boolean, integer) to authenticated;
grant execute on function public.forfeit_bet(text) to authenticated;
grant execute on function public.purchase_item(text) to authenticated;
grant execute on function public.claim_bailout() to authenticated;