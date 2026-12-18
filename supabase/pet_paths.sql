-- supabase/pet_paths.sql
-- ============================================================================
-- Jalur Pet baru (Classic Dragon / Capybara / Duck / Cat) sebagai pengganti
-- jalur tunggal. Kolom kosmetik equipped_pet_path + katalog pet_path.
-- Jalankan di Supabase SQL Editor. Idempotent.
-- ============================================================================
alter table public.profiles add column if not exists equipped_pet_path text not null default 'classic';

grant update (username, equipped_egg_skin, equipped_card_back, equipped_attack_fx, equipped_pet_path)
  on public.profiles to authenticated;

insert into public.cosmetic_items (id, category, name, description, price_gems)
select v.id, v.category, v.name, v.description, v.price_gems
from (values
  ('classic','pet_path','Classic Dragon','Jalur naga klasik: telur -> anak naga -> Dragon Master.',0),
  ('capybara','pet_path','Capybara Onsen','Jalur cozy capybara, berakhir di Onsen Capybara.',120),
  ('duck','pet_path','Gentleduck','Jalur bebek lembut, berakhir di Gentleduck berdasi.',100),
  ('cat','pet_path','Lucky Maneki Cat','Jalur kucing keberuntungan, berakhir di Maneki Cat.',100)
) as v(id,category,name,description,price_gems)
where not exists (select 1 from public.cosmetic_items ci where ci.id = v.id);

insert into public.user_inventory (user_id, item_id)
select p.id, 'classic' from public.profiles p
where not exists (select 1 from public.user_inventory ui where ui.user_id = p.id and ui.item_id = 'classic')
on conflict (user_id, item_id) do nothing;