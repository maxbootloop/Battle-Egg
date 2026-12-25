// js/shop.js
// ============================================================================
// BattleEgg Portal - Toko Kosmetik + tab Jalur Pet (pengganti jalur tunggal).
// ============================================================================
import { COSMETIC_CATALOG, EGG_SKINS } from './config.js';
import { getCurrentProfile, getInventory, updateProfileStats, isServerProfile } from './auth.js';
import { getCardBackSVG } from './assets/cards.js';
import { haptic } from './telegram.js';
import { notify } from './server-status.js';
import { purchaseItem } from './economy.js';
import { buyPack, starsSupported, PACKS } from './stars.js';
import { FX } from './tuning.js';
import { PET_CATALOG, eggSVG, myPath } from './pet.js';

let activeCat = 'egg_skin';
let onChangeCb = null;
let bound = false;
let buying = false;

const FX_PREVIEW = {
  freeze: { emoji: '❄️', bg: 'bg-sky-100' },
  smoke: { emoji: '💨', bg: 'bg-slate-200' },
  shuffle: { emoji: '🌀', bg: 'bg-purple-100' },
};
const descFor = (item) => (item.category === 'attack_fx' ? (FX[item.id]?.desc || item.description) : item.description);

function ensurePetTab() {
  const tabRow = document.querySelector('.shop-tab')?.parentElement;
  if (!tabRow || tabRow.querySelector('[data-cat="pet_path"]')) return;
  const b = document.createElement('button');
  b.className = 'shop-tab'; b.dataset.cat = 'pet_path'; b.textContent = '🐾 Jalur Pet';
  b.addEventListener('click', () => {
    activeCat = 'pet_path';
    document.querySelectorAll('.shop-tab').forEach((t) => t.classList.toggle('active', t === b));
    haptic('select'); renderShop();
  });
  tabRow.appendChild(b);
}

export function initShop(onChange) {
  onChangeCb = onChange;
  if (bound) return;
  bound = true;
  ensurePetTab();
  const shop = document.getElementById('modal-shop');
  const topup = document.getElementById('modal-topup');
  if (!shop) return;

  document.getElementById('btn-open-shop')?.addEventListener('click', () => { renderShop(); shop.classList.remove('hidden'); haptic('light'); });
  document.getElementById('btn-close-shop')?.addEventListener('click', () => shop.classList.add('hidden'));
  shop.addEventListener('click', (e) => { if (e.target === shop) shop.classList.add('hidden'); });

  document.querySelectorAll('.shop-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      activeCat = tab.dataset.cat;
      document.querySelectorAll('.shop-tab').forEach((t) => t.classList.toggle('active', t === tab));
      haptic('select'); renderShop();
    });
  });
  document.getElementById('shop-grid')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    handleAction(btn.dataset.action, btn.dataset.id, btn.dataset.cat);
  });

  const openTopup = () => {
    const p = getCurrentProfile();
    const label = document.getElementById('topup-gems');
    if (label) label.textContent = p?.gems ?? 0;
    topup?.classList.remove('hidden'); haptic('light');
  };
  document.getElementById('btn-topup')?.addEventListener('click', openTopup);
  document.getElementById('btn-shop-topup')?.addEventListener('click', openTopup);
  document.getElementById('btn-close-topup')?.addEventListener('click', () => topup?.classList.add('hidden'));
  topup?.addEventListener('click', (e) => { if (e.target === topup) topup.classList.add('hidden'); });

  document.querySelectorAll('.topup-pack').forEach((pack) => {
    pack.addEventListener('click', async () => {
      if (buying) return;
      const gems = Number(pack.dataset.gems) || 0;
      const p = PACKS.find((x) => x.gems === gems) || PACKS[0];
      if (!starsSupported()) { haptic('warning'); notify('⭐ Top-up Stars hanya di dalam Telegram (mobile/desktop).', 'gold'); return; }
      buying = true; haptic('medium');
      const res = await buyPack(p.id);
      buying = false;
      if (res.ok) {
        haptic('success'); notify(`💎 +${p.gems} Gems masuk! Terima kasih.`, 'good');
        const label = document.getElementById('topup-gems');
        if (label) label.textContent = getCurrentProfile()?.gems ?? 0;
        renderShop(); onChangeCb?.();
      } else if (res.reason === 'cancelled') notify('Pembayaran dibatalkan.', 'gold');
      else if (res.reason === 'pending') notify('⏳ Pembayaran pending; gems masuk setelah selesai.', 'gold');
      else if (res.reason === 'failed') { haptic('error'); notify('Pembayaran gagal.', 'bad'); }
      else { haptic('error'); notify('Invoice tidak tersedia. Coba lagi nanti.', 'bad'); }
    });
  });
}

function preview(item) {
  // FIX: pet_path pakai stage 5 — tampilkan desain akhir karakter (bukan telur).
  // Sebelumnya stage 4 → masih berupa telur berkerudung yang mirip antar path.
  if (item.category === 'pet_path') return `<div class="w-16 h-16">${eggSVG(5, getCurrentProfile()?.equipped_egg_skin, item.id)}</div>`;
  if (item.category === 'egg_skin') { const skin = EGG_SKINS[item.id] || EGG_SKINS.classic; return `<div class="w-16 h-16">${eggSVG(4, item.id, myPath())}</div>`; }
  if (item.category === 'card_back') return `<div class="w-12 h-16">${getCardBackSVG(item.id)}</div>`;
  if (item.category === 'attack_fx') { const fx = FX_PREVIEW[item.id] || FX_PREVIEW.freeze; return `<div class="w-14 h-14 rounded-full border-2 border-slate-800 ${fx.bg} flex items-center justify-center text-3xl">${fx.emoji}</div>`; }
  return '<div class="w-14 h-14 flex items-center justify-center text-4xl">🛡️</div>';
}

function renderShop() {
  const profile = getCurrentProfile();
  const grid = document.getElementById('shop-grid');
  if (!profile || !grid) return;
  const gemsLabel = document.getElementById('shop-gems');
  if (gemsLabel) gemsLabel.textContent = profile.gems ?? 0;
  const inventory = getInventory();
  const items = activeCat === 'pet_path' ? PET_CATALOG : COSMETIC_CATALOG.filter((i) => i.category === activeCat);
  grid.innerHTML = items.map((item) => {
    const owned = inventory.includes(item.id) || item.price_gems === 0;
    const equipped = profile[`equipped_${item.category}`] === item.id;
    const shieldActive = item.category === 'shield' && profile.shield_active;
    const affordable = (profile.gems ?? 0) >= item.price_gems;
    let btn;
    if (item.category === 'shield') {
      btn = shieldActive ? '<button class="cutout-btn px-3 py-2 text-xs bg-emerald-300" disabled>✓ Aktif</button>'
        : `<button data-action="buy" data-id="${item.id}" data-cat="${item.category}" class="cutout-btn px-3 py-2 text-xs ${affordable ? 'bg-amber-300' : 'bg-slate-200 text-slate-400'}">${item.price_gems} 💎</button>`;
    } else if (equipped) {
      btn = '<button class="cutout-btn px-3 py-2 text-xs bg-emerald-300" disabled>✓ Dipakai</button>';
    } else if (owned) {
      btn = `<button data-action="equip" data-id="${item.id}" data-cat="${item.category}" class="cutout-btn px-3 py-2 text-xs bg-sky-300">Pakai</button>`;
    } else {
      btn = `<button data-action="buy" data-id="${item.id}" data-cat="${item.category}" class="cutout-btn px-3 py-2 text-xs ${affordable ? 'bg-amber-300' : 'bg-slate-200 text-slate-400'}">${item.price_gems} 💎</button>`;
    }
    return `<div class="cutout-card-sm p-3 flex items-center gap-3 bg-white">
      <div class="shrink-0 flex items-center justify-center">${preview(item)}</div>
      <div class="min-w-0 flex-1">
        <div class="font-extrabold text-sm leading-tight">${item.name}</div>
        <div class="text-[11px] text-slate-500 font-semibold leading-snug mt-0.5">${descFor(item)}</div>
      </div>${btn}</div>`;
  }).join('');
}

async function handleAction(action, id, cat) {
  const profile = getCurrentProfile();
  if (!profile) return;
  const item = (cat === 'pet_path' ? PET_CATALOG : COSMETIC_CATALOG).find((i) => i.id === id && i.category === cat);
  if (!item) return;
  if (action === 'buy') {
    if ((profile.gems ?? 0) < item.price_gems) { haptic('error'); notify(`💎 Gems kurang. Butuh ${item.price_gems}, punya ${profile.gems ?? 0}.`, 'bad'); return; }
    const res = await purchaseItem(item);
    if (!res.ok) { haptic('error'); notify(res.reason === 'insufficient' ? '💎 Gems kurang.' : 'Pembelian gagal.', 'bad'); return; }
    haptic('success'); notify(cat === 'shield' ? '🛡️ Egg Shield aktif!' : `🎉 ${item.name} dibeli!`, 'good');
  } else if (action === 'equip') {
    await updateProfileStats({ [`equipped_${cat}`]: id });
    haptic('select'); notify(`✓ ${item.name} dipakai!`, 'good');
  }
  renderShop(); onChangeCb?.();
}
export function isShopReady() { return isServerProfile(); }