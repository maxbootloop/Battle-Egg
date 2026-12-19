// ============================================================================
// BattleEgg Portal - Sistem Aksesoris Universal
// ============================================================================
import { ACCESSORIES, getAccessoryConfig } from './config.js';

// Wrap SVG pet dengan layer aksesoris
export function wrapWithAccessories(petSVG, accessories = {}, stage = 1) {
  const { aura, floating, pedestal } = accessories;

  let html = '<div class="egg-with-accessories">';

  // Layer 1: Pedestal (bawah)
  if (pedestal) {
    html += renderPedestal(pedestal, stage);
  }

  // Layer 2: Aura (belakang)
  if (aura) {
    html += renderAura(aura, stage);
  }

  // Layer 3: Pet (tengah)
  html += `<div class="egg-layer">${petSVG}</div>`;

  // Layer 4: Floating (depan)
  if (floating) {
    html += renderFloating(floating, stage);
  }

  html += '</div>';

  return html;
}

// Render aura (layer belakang)
function renderAura(auraId, stage) {
  const config = getAccessoryConfig(auraId);
  if (!config || config.slot !== 'aura') return '';

  const size = stage === 5 ? 140 : 120;
  const svg = getAuraSVG(auraId, size);

  return `<div class="accessory-layer accessory-aura" style="width:${size}px;height:${size}px;">${svg}</div>`;
}

// Render floating (layer depan)
function renderFloating(floatingId, stage) {
  const config = getAccessoryConfig(floatingId);
  if (!config || config.slot !== 'floating') return '';

  const size = stage === 5 ? 140 : 120;
  const svg = getFloatingSVG(floatingId, size);

  return `<div class="accessory-layer accessory-floating" style="width:${size}px;height:${size}px;">${svg}</div>`;
}

// Render pedestal (layer bawah)
function renderPedestal(pedestalId, stage) {
  const config = getAccessoryConfig(pedestalId);
  if (!config || config.slot !== 'pedestal') return '';

  const size = stage === 5 ? 140 : 120;
  const svg = getPedestalSVG(pedestalId, size);

  return `<div class="accessory-layer accessory-pedestal" style="width:${size}px;height:${size}px;">${svg}</div>`;
}

// SVG generator untuk aura
function getAuraSVG(auraId, size) {
  const uid = `aura-${auraId}-${Date.now()}`;

  const auras = {
    fire_ring: `
      <svg viewBox="0 0 ${size} ${size}" class="aura-svg">
        <defs>
          <radialGradient id="${uid}-fire">
            <stop offset="0%" stop-color="#FDE047" stop-opacity="0"/>
            <stop offset="50%" stop-color="#F97316" stop-opacity="0.6"/>
            <stop offset="100%" stop-color="#DC2626" stop-opacity="0.8"/>
          </radialGradient>
        </defs>
        <circle cx="${size/2}" cy="${size/2}" r="${size*0.45}" fill="none" stroke="url(#${uid}-fire)" stroke-width="8" class="aura-rotate"/>
      </svg>
    `,
    sakura_petals: `
      <svg viewBox="0 0 ${size} ${size}" class="aura-svg">
        <g class="aura-fall">
          ${Array.from({ length: 8 }, (_, i) => `
            <ellipse cx="${Math.random() * size}" cy="${Math.random() * size}" rx="6" ry="4" fill="#FBCFE8" opacity="0.8" transform="rotate(${Math.random() * 360})"/>
          `).join('')}
        </g>
      </svg>
    `,
    lightning_bolt: `
      <svg viewBox="0 0 ${size} ${size}" class="aura-svg">
        <g class="aura-flash">
          <path d="M ${size*0.3} ${size*0.2} L ${size*0.4} ${size*0.5} L ${size*0.5} ${size*0.4} L ${size*0.6} ${size*0.8}" stroke="#FDE047" stroke-width="3" fill="none" opacity="0.9"/>
        </g>
      </svg>
    `,
    magic_circle: `
      <svg viewBox="0 0 ${size} ${size}" class="aura-svg">
        <defs>
          <linearGradient id="${uid}-magic">
            <stop offset="0%" stop-color="#A855F7"/>
            <stop offset="100%" stop-color="#EC4899"/>
          </linearGradient>
        </defs>
        <circle cx="${size/2}" cy="${size/2}" r="${size*0.4}" fill="none" stroke="url(#${uid}-magic)" stroke-width="2" stroke-dasharray="10 5" class="aura-rotate"/>
        <circle cx="${size/2}" cy="${size/2}" r="${size*0.35}" fill="none" stroke="url(#${uid}-magic)" stroke-width="1" opacity="0.5" class="aura-rotate-reverse"/>
      </svg>
    `,
  };

  return auras[auraId] || '';
}

// SVG generator untuk floating
function getFloatingSVG(floatingId, size) {
  const uid = `floating-${floatingId}-${Date.now()}`;

  const floatings = {
    floating_coins: `
      <svg viewBox="0 0 ${size} ${size}" class="floating-svg">
        <g class="floating-bounce">
          <circle cx="${size*0.2}" cy="${size*0.3}" r="8" fill="#FDE047" stroke="#CA8A04" stroke-width="2"/>
          <circle cx="${size*0.8}" cy="${size*0.4}" r="6" fill="#FDE047" stroke="#CA8A04" stroke-width="2"/>
          <circle cx="${size*0.5}" cy="${size*0.7}" r="7" fill="#FDE047" stroke="#CA8A04" stroke-width="2"/>
        </g>
      </svg>
    `,
    royal_flush: `
      <svg viewBox="0 0 ${size} ${size}" class="floating-svg">
        <g class="floating-rotate">
          <rect x="${size*0.15}" y="${size*0.2}" width="20" height="28" rx="2" fill="white" stroke="#2D3748" stroke-width="2" transform="rotate(-15 ${size*0.25} ${size*0.34})"/>
          <rect x="${size*0.65}" y="${size*0.5}" width="20" height="28" rx="2" fill="white" stroke="#2D3748" stroke-width="2" transform="rotate(20 ${size*0.75} ${size*0.64})"/>
          <text x="${size*0.25}" y="${size*0.36}" font-size="12" font-weight="bold" fill="#DC2626" text-anchor="middle" transform="rotate(-15 ${size*0.25} ${size*0.34})">A♥</text>
          <text x="${size*0.75}" y="${size*0.66}" font-size="12" font-weight="bold" fill="#DC2626" text-anchor="middle" transform="rotate(20 ${size*0.75} ${size*0.64})">K♦</text>
        </g>
      </svg>
    `,
    mahjong_gold: `
      <svg viewBox="0 0 ${size} ${size}" class="floating-svg">
        <g class="floating-spin">
          <rect x="${size*0.3}" y="${size*0.25}" width="24" height="32" rx="3" fill="#FDE047" stroke="#CA8A04" stroke-width="2"/>
          <text x="${size*0.42}" y="${size*0.45}" font-size="16" font-weight="bold" fill="#DC2626" text-anchor="middle">中</text>
        </g>
      </svg>
    `,
    win_streak_stars: `
      <svg viewBox="0 0 ${size} ${size}" class="floating-svg">
        <g class="floating-twinkle">
          <polygon points="${size*0.5},${size*0.2} ${size*0.55},${size*0.35} ${size*0.7},${size*0.35} ${size*0.58},${size*0.45} ${size*0.62},${size*0.6} ${size*0.5},${size*0.5} ${size*0.38},${size*0.6} ${size*0.42},${size*0.45} ${size*0.3},${size*0.35} ${size*0.45},${size*0.35}" fill="#FDE047" stroke="#CA8A04" stroke-width="1.5"/>
        </g>
      </svg>
    `,
  };

  return floatings[floatingId] || '';
}

// SVG generator untuk pedestal
function getPedestalSVG(pedestalId, size) {
  const uid = `pedestal-${pedestalId}-${Date.now()}`;

  const pedestals = {
    poker_chips: `
      <svg viewBox="0 0 ${size} ${size}" class="pedestal-svg">
        <ellipse cx="${size/2}" cy="${size*0.85}" rx="${size*0.35}" ry="${size*0.08}" fill="#1A202C" opacity="0.2"/>
        <circle cx="${size*0.35}" cy="${size*0.75}" r="12" fill="#DC2626" stroke="#991B1B" stroke-width="2"/>
        <circle cx="${size*0.5}" cy="${size*0.8}" r="14" fill="#3B82F6" stroke="#1E40AF" stroke-width="2"/>
        <circle cx="${size*0.65}" cy="${size*0.75}" r="11" fill="#10B981" stroke="#065F46" stroke-width="2"/>
      </svg>
    `,
    red_carpet: `
      <svg viewBox="0 0 ${size} ${size}" class="pedestal-svg">
        <ellipse cx="${size/2}" cy="${size*0.85}" rx="${size*0.4}" ry="${size*0.1}" fill="#DC2626"/>
        <ellipse cx="${size/2}" cy="${size*0.85}" rx="${size*0.38}" ry="${size*0.09}" fill="#EF4444"/>
      </svg>
    `,
    golden_cloud: `
      <svg viewBox="0 0 ${size} ${size}" class="pedestal-svg">
        <defs>
          <radialGradient id="${uid}-cloud">
            <stop offset="0%" stop-color="#FDE047" stop-opacity="0.8"/>
            <stop offset="100%" stop-color="#FDE047" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <ellipse cx="${size/2}" cy="${size*0.8}" rx="${size*0.4}" ry="${size*0.15}" fill="url(#${uid}-cloud)"/>
      </svg>
    `,
    wooden_podium: `
      <svg viewBox="0 0 ${size} ${size}" class="pedestal-svg">
        <rect x="${size*0.25}" y="${size*0.75}" width="${size*0.5}" height="${size*0.15}" fill="#8B4513" rx="3"/>
        <rect x="${size*0.28}" y="${size*0.78}" width="${size*0.44}" height="${size*0.09}" fill="#A0522D" rx="2"/>
      </svg>
    `,
  };

  return pedestals[pedestalId] || '';
}

// Dapatkan semua aksesoris yang dimiliki user
export function getOwnedAccessories() {
  try {
    const data = localStorage.getItem('battleegg_accessories');
    return data ? JSON.parse(data) : [];
  } catch (err) {
    console.warn('Gagal membaca aksesoris:', err);
    return [];
  }
}

// Simpan aksesoris yang dimiliki
export function saveOwnedAccessories(accessories) {
  try {
    localStorage.setItem('battleegg_accessories', JSON.stringify(accessories));
    return true;
  } catch (err) {
    console.error('Gagal menyimpan aksesoris:', err);
    return false;
  }
}

// Cek apakah user memiliki aksesoris tertentu
export function hasAccessory(accessoryId) {
  const owned = getOwnedAccessories();
  return owned.includes(accessoryId);
}

// Tambah aksesoris ke inventaris
export function addAccessory(accessoryId) {
  const owned = getOwnedAccessories();
  if (!owned.includes(accessoryId)) {
    owned.push(accessoryId);
    saveOwnedAccessories(owned);
    return true;
  }
  return false;
}

// Dapatkan aksesoris yang tersedia untuk dibeli
export function getAvailableAccessories() {
  const owned = getOwnedAccessories();
  return Object.values(ACCESSORIES).filter((acc) => !owned.includes(acc.id));
}