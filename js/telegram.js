// ============================================================================
// BattleEgg Portal - Integrasi Telegram Mini App (tanpa impor config)
// ============================================================================
const R = () => (typeof window !== 'undefined' && window.BATTLEEGG_RUNTIME) || {};

export function tg() { return window.Telegram?.WebApp || null; }
export function isTelegram() { return Boolean(tg()?.initData); }
export function getTelegramUser() { return tg()?.initDataUnsafe?.user || null; }
export function getStartParam() { return String(tg()?.initDataUnsafe?.start_param || ''); }

export function initTelegram() {
  const w = tg();
  if (!w) return false;
  try { w.ready(); } catch { /* noop */ }
  try { w.expand(); } catch { /* noop */ }
  try { w.setHeaderColor?.('#FFF6E5'); } catch { /* noop */ }
  try { w.setBackgroundColor?.('#FFF6E5'); } catch { /* noop */ }
  try { w.setBottomBarColor?.('#FFF6E5'); } catch { /* noop */ }
  try { w.disableVerticalSwipes?.(); } catch { /* noop */ }
  return true;
}

export function haptic(kind = 'light') {
  const h = tg()?.HapticFeedback;
  if (!h) return;
  try {
    if (kind === 'success' || kind === 'error' || kind === 'warning') h.notificationOccurred(kind);
    else if (kind === 'select') h.selectionChanged();
    else h.impactOccurred(kind);
  } catch { /* noop */ }
}

let backHandler = null;
export function setBackButton(visible, handler) {
  const b = tg()?.BackButton;
  if (!b) return;
  try {
    if (backHandler) { b.offClick(backHandler); backHandler = null; }
    if (visible && typeof handler === 'function') { backHandler = handler; b.onClick(backHandler); b.show(); }
    else b.hide();
  } catch { /* noop */ }
}

export function setClosingConfirmation(on) {
  const w = tg();
  if (!w) return;
  try { on ? w.enableClosingConfirmation?.() : w.disableClosingConfirmation?.(); } catch { /* noop */ }
}

export function buildInviteLink(code) {
  const bot = String(R().botUsername || '').trim().replace(/^@+/, '');
  const app = String(R().appShortName || '').trim().replace(/^\/+|\/+$/g, '');
  if (isTelegram() && bot) {
    const base = `https://t.me/${bot}`;
    const path = app ? `${base}/${app}` : base;
    return `${path}?startapp=room_${code}`;
  }
  return `${window.location.origin}${window.location.pathname}?room=${code}`;
}

export async function shareInvite(code, betAmount) {
  const url = buildInviteLink(code);
  const text = `🥚 BattleEgg! Ayo balapan mini-game, taruhan ${betAmount} koin. Kode room: ${code}`;
  const w = tg();
  if (w?.openTelegramLink) {
    try {
      w.openTelegramLink(`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`);
      return 'shared';
    } catch { /* noop */ }
  }
  try { await navigator.clipboard.writeText(url); return 'copied'; } catch { return url; }
}

export function parseRoomFromStartParam() {
  const m = getStartParam().match(/^room_([A-Z0-9]{4})$/i);
  return m ? m[1].toUpperCase() : '';
}