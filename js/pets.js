// js/pet.js
// ============================================================================
// BattleEgg Portal - Pet Path layer (REVISI anti-gagal-load).
// EGG_PATHS didefinisikan LOKAL (tidak di-import dari assets/eggs.js) sehingga
// tetap jalan walau generator di server masih versi lama (3-argumen).
// getEggSVG lama mengabaikan argumen ke-4 -> render classic (graceful);
// generator baru (4-argumen) otomatis memakai jalur terpilih.
// ============================================================================
import { getEggSVG } from './assets/eggs.js';
import { EGG_SKINS } from './config.js';
import { getCurrentProfile } from './auth.js';

export const EGG_PATHS = {
  classic: { id: 'classic', label: 'Classic (Dragon)' },
  capybara: { id: 'capybara', label: 'Capybara' },
  duck: { id: 'duck', label: 'Bebek' },
  cat: { id: 'cat', label: 'Kucing' },
};

export const PET_CATALOG = [
  { id: 'classic', category: 'pet_path', name: 'Classic Dragon', description: 'Jalur naga klasik: telur -> anak naga -> Dragon Master.', price_gems: 0 },
  { id: 'capybara', category: 'pet_path', name: 'Capybara Onsen', description: 'Jalur cozy capybara, berakhir di Onsen Capybara.', price_gems: 120 },
  { id: 'duck', category: 'pet_path', name: 'Gentleduck', description: 'Jalur bebek lembut, berakhir di Gentleduck berdasi.', price_gems: 100 },
  { id: 'cat', category: 'pet_path', name: 'Lucky Maneki Cat', description: 'Jalur kucing keberuntungan, berakhir di Maneki Cat.', price_gems: 100 },
];

export const pathOf = (p) => (p && p.equipped_pet_path) || 'classic';
export const myPath = () => pathOf(getCurrentProfile());

export function eggSVG(stage, skinId, pathId) {
  const skin = EGG_SKINS[skinId] || EGG_SKINS.classic;
  const path = EGG_PATHS[pathId] ? pathId : 'classic';
  try {
    return getEggSVG(stage, skin.shell, skin.accent, path);
  } catch {
    return getEggSVG(stage, skin.shell, skin.accent);
  }
}
export function myEgg(stage) {
  const p = getCurrentProfile();
  return eggSVG(stage, p?.equipped_egg_skin, myPath());
}
export function racerEgg(r) {
  return eggSVG(r.egg_stage || 1, r.skin, r.pet_path);
}