// js/asset-registry.js
const SVG_RENDERERS = new Map();
const ASSET_BASE = '/assets/pets';

// daftarkan generator yang sudah ada
import { getEggSVG } from './assets/eggs.js';
SVG_RENDERERS.set('default.egg', (stage, skin, accent) => getEggSVG(stage, skin, accent, 'classic'));

const PET_KEYS = ['classic','capybara','duck','cat'];
for (const k of PET_KEYS) {
  SVG_RENDERERS.set(`pet.${k}`, (stage, skin, accent) => getEggSVG(stage, skin, accent, k));
}

export function renderAsset(asset, { stage = 1, skin, accent } = {}) {
  const type = asset?.render_type || 'svg';
  if (type === 'svg' && asset?.render_key && SVG_RENDERERS.has(asset.render_key)) {
    return SVG_RENDERERS.get(asset.render_key)(stage, skin, accent);
  }
  if ((type === 'webp' || type === 'png') && asset?.asset_url) {
    return `<img src="${asset.asset_url}" alt="${asset.name || ''}" loading="lazy"
                 class="w-full h-full object-contain">`;
  }
  // fallback aman: telur default, tidak pernah error
  return getEggSVG(stage, skin, accent, 'classic');
}

export function listRenderKeys() {
  return [...SVG_RENDERERS.keys()];
}