// ============================================================================
// BattleEgg Portal - Shared UI Helpers (Toast & Confetti)
// ============================================================================
const PALETTE = ['#FACC15', '#F56565', '#4299E1', '#48BB78', '#9F7AEA', '#F687B3'];

export function toast(msg, tone = 'info') {
  const layer = document.getElementById('toast-layer');
  if (!layer) return;
  while (layer.children.length >= 4) layer.firstChild.remove();
  const el = document.createElement('div');
  el.className = `toast${tone === 'good' ? ' toast-good' : tone === 'bad' ? ' toast-bad' : tone === 'gold' ? ' toast-gold' : ''}`;
  el.innerHTML = msg;
  layer.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}

export function confettiBurst(count = 44) {
  const layer = document.createElement('div');
  layer.className = 'confetti-layer';
  for (let i = 0; i < count; i++) {
    const p = document.createElement('span');
    p.className = 'confetti-piece';
    p.style.left = `${Math.random() * 100}%`;
    p.style.background = PALETTE[i % PALETTE.length];
    p.style.animationDuration = `${1.6 + Math.random() * 1.1}s`;
    p.style.animationDelay = `${Math.random() * 0.35}s`;
    p.style.transform = `rotate(${Math.random() * 360}deg)`;
    layer.appendChild(p);
  }
  document.body.appendChild(layer);
  setTimeout(() => layer.remove(), 3200);
}