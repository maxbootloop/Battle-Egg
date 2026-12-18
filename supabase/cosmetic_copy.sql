-- supabase/cosmetic_copy.sql
-- Samakan copy katalog dengan tuning FX (satu sumber kebenaran).
update public.cosmetic_items set description = 'Membekukan papan lawan 1,5 detik. Tidak bisa dilawan.' where id = 'freeze';
update public.cosmetic_items set description = 'Menutupi papan 2,5 detik. Lawan bisa mengusap asap untuk mempercepat.' where id = 'smoke';
update public.cosmetic_items set description = 'Mengacak papan lawan 0,8 detik dan mengurangi progres 4%.' where id = 'shuffle';