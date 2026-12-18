-- supabase/stars_payments.sql
-- ============================================================================
-- FASE 3b: ledger pembayaran Telegram Stars + kredit gems idempotent.
-- credit_gems hanya untuk service_role (dipanggil webhook bot).
-- Jalankan di Supabase SQL Editor. Idempotent.
-- ============================================================================
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  charge_id text not null unique,
  pack text not null,
  stars integer not null,
  gems integer not null,
  created_at timestamptz not null default now()
);
alter table public.payments enable row level security;
drop policy if exists payments_read_own on public.payments;
create policy payments_read_own on public.payments for select using (auth.uid() = user_id);
revoke all on public.payments from anon, authenticated;
grant select on public.payments to authenticated;

create or replace function public.credit_gems(p_uid uuid, p_charge text, p_pack text, p_stars int, p_gems int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_exists boolean; v_gems int;
begin
  select exists(select 1 from payments where charge_id = p_charge) into v_exists;
  if v_exists then
    select gems into v_gems from profiles where id = p_uid;
    return jsonb_build_object('ok', true, 'duplicate', true, 'gems', v_gems);
  end if;
  insert into payments (user_id, charge_id, pack, stars, gems) values (p_uid, p_charge, p_pack, p_stars, p_gems);
  update profiles set gems = gems + p_gems where id = p_uid;
  select gems into v_gems from profiles where id = p_uid;
  return jsonb_build_object('ok', true, 'gems', v_gems);
end $$;
revoke all on function public.credit_gems(uuid, text, text, int, int) from public;
grant execute on function public.credit_gems(uuid, text, text, int, int) to service_role;