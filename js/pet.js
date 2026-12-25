// js/pet.js
// ============================================================================
// BattleEgg Portal - Pet Path layer (REVISI: pembeda visual tiap jalur).
// Stage 1-3 memang berbentuk telur polos di generator; agar jalur terlihat
// beda sejak awal, pet.js menyuntik lencana jalur (warna + ikon) ke setiap SVG.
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

const PATH_EMBLEM = {
  classic: { e: '🐲', c: '#F6AD55' },
  capybara: { e: '🐹', c: '#C08A5E' },
  duck: { e: '🐥', c: '#FDE047' },
  cat: { e: '🐱', c: '#F472B6' },
};

export const PET_CATALOG = [
  { id: 'classic', category: 'pet_path', name: 'Classic Dragon', description: 'Jalur naga klasik: telur -> anak naga -> Dragon Master.', price_gems: 0 },
  { id: 'capybara', category: 'pet_path', name: 'Capybara Onsen', description: 'Jalur cozy capybara, berakhir di Onsen Capybara.', price_gems: 120 },
  { id: 'duck', category: 'pet_path', name: 'Gentleduck', description: 'Jalur bebek lembut, berakhir di Gentleduck berdasi.', price_gems: 100 },
  { id: 'cat', category: 'pet_path', name: 'Lucky Maneki Cat', description: 'Jalur kucing keberuntungan, berakhir di Maneki Cat.', price_gems: 100 },
];

export const pathOf = (p) => (p && p.equipped_pet_path) || 'classic';
export const myPath = () => pathOf(getCurrentProfile());

function withEmblem(svg, path) {
  const em = PATH_EMBLEM[path] || PATH_EMBLEM.classic;
  const badge =
    `<g class="egg-path-badge">` +
    `<circle cx="106" cy="108" r="11" fill="${em.c}" stroke="#2D3748" stroke-width="2.2"/>` +
    `<text x="106" y="112" font-size="12" text-anchor="middle" stroke="none" fill="#2D3748">${em.e}</text>` +
    `</g>`;
  const idx = svg.lastIndexOf('</svg>');
  if (idx === -1) return svg;
  return svg.slice(0, idx) + badge + svg.slice(idx);
}

export function eggSVG(stage, skinId, pathId) {
  const skin = EGG_SKINS[skinId] || EGG_SKINS.classic;
  const path = EGG_PATHS[pathId] ? pathId : 'classic';
  let svg;
  try { svg = getEggSVG(stage, skin.shell, skin.accent, path); }
  catch { svg = getEggSVG(stage, skin.shell, skin.accent); }
  // FIX: stage 5 sudah punya desain karakter penuh per path → badge emblem
  // (pojok kanan-bawah) tidak lagi diperlukan dan bisa mengganggu artwork.
  // Badge hanya dipakai di stage 1-4 untuk membedakan telur yang mirip.
  return stage >= 5 ? svg : withEmblem(svg, path);
}
export function myEgg(stage) {
  const p = getCurrentProfile();
  return eggSVG(stage, p?.equipped_egg_skin, myPath());
}
export function racerEgg(r) {
  return eggSVG(r.egg_stage || 1, r.skin, r.pet_path);
}