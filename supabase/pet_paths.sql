-- supabase/pet_paths.sql  (REVISI — menggantikan versi sebelumnya)
-- ============================================================================
-- Perbaikan error 23514: constraint cosmetic_items_category_check belum
-- mengizinkan kategori 'pet_path'. File ini memperluas constraint lalu
-- memasang jalur pet (kolom + katalog + inventory). Idempotent.
-- Jalankan di Supabase → SQL Editor.
-- ============================================================================

-- 1) Perluas constraint kategori agar menerima 'pet_path' -------------------
alter table public.cosmetic_items drop constraint if exists cosmetic_items_category_check;
alter table public.cosmetic_items add constraint cosmetic_items_category_check
  check (category in ('egg_skin','card_back','attack_fx','shield','pet_path'));

-- 2) Kolom kosmetik jalur pet ----------------------------------------------
alter table public.profiles add column if not exists equipped_pet_path text not null default 'classic';

grant update (username, equipped_egg_skin, equipped_card_back, equipped_attack_fx, equipped_pet_path)
  on public.profiles to authenticated;

-- 3) Katalog jalur pet ------------------------------------------------------
insert into public.cosmetic_items (id, category, name, description, price_gems)
values
  ('classic','pet_path','Classic Dragon','Jalur naga klasik: telur -> anak naga -> Dragon Master.',0),
  ('capybara','pet_path','Capybara Onsen','Jalur cozy capybara, berakhir di Onsen Capybara.',120),
  ('duck','pet_path','Gentleduck','Jalur bebek lembut, berakhir di Gentleduck berdasi.',100),
  ('cat','pet_path','Lucky Maneki Cat','Jalur kucing keberuntungan, berakhir di Maneki Cat.',100)
on conflict (id) do nothing;

-- 4) Inventory default classic untuk semua profil --------------------------
insert into public.user_inventory (user_id, item_id)
select p.id, 'classic' from public.profiles p
on conflict (user_id, item_id) do nothing;