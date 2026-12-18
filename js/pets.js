// js/pet.js
// ============================================================================
// BattleEgg Portal - Pet Path layer.
// Tempatkan file unggahan pada: js/assets/eggs.js, css/egg-animations.css,
// preview-eggs.html. Modul ini menyambungkan jalur pet ke seluruh render site.
// ============================================================================
import { getEggSVG, EGG_PATHS } from './assets/eggs.js';
import { EGG_SKINS } from './config.js';
import { getCurrentProfile } from './auth.js';

export { EGG_PATHS };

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
  return getEggSVG(stage, skin.shell, skin.accent, pathId || 'classic');
}
export function myEgg(stage) {
  const p = getCurrentProfile();
  return eggSVG(stage, p?.equipped_egg_skin, myPath());
}
export function racerEgg(r) {
  return eggSVG(r.egg_stage || 1, r.skin, r.pet_path);
}