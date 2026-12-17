// ============================================================================
// BattleEgg Portal - Attack / Sabotage Visual Effects (freeze, smoke, shuffle)
// ============================================================================

const STROKE = '#2D3748';

function getProjectileSVG(attackType) {
  if (attackType === 'freeze') {
    return `<svg viewBox="0 0 60 60" class="w-full h-full drop-shadow"><polygon points="30,4 37,22 56,22 41,34 46,53 30,42 14,53 19,34 4,22 23,22" fill="#90CDF4" stroke="${STROKE}" stroke-width="3" stroke-linejoin="round"/></svg>`;
  }
  if (attackType === 'smoke') {
    return `<svg viewBox="0 0 60 60" class="w-full h-full drop-shadow"><circle cx="24" cy="34" r="14" fill="#718096" stroke="${STROKE}" stroke-width="3"/><circle cx="38" cy="30" r="13" fill="#718096" stroke="${STROKE}" stroke-width="3"/><circle cx="30" cy="22" r="12" fill="#A0AEC0" stroke="${STROKE}" stroke-width="3"/></svg>`;
  }
  return `<svg viewBox="0 0 60 60" class="w-full h-full drop-shadow"><path d="M12 18 Q30 6 48 18 Q38 28 20 28 Q35 38 42 48 Q24 52 18 40" fill="none" stroke="#9F7AEA" stroke-width="5" stroke-linecap="round"/><circle cx="30" cy="30" r="6" fill="#ECC94B" stroke="${STROKE}" stroke-width="2.5"/></svg>`;
}

function launchProjectile(sourceElement, targetElement, attackType) {
  return new Promise((resolve) => {
    const targetRect = targetElement.getBoundingClientRect();
    const endX = targetRect.left + targetRect.width / 2;
    const endY = targetRect.top + targetRect.height / 2;

    let startX = endX;
    let startY = Math.max(24, targetRect.top - 90);
    if (sourceElement) {
      const srcRect = sourceElement.getBoundingClientRect();
      startX = srcRect.left + srcRect.width / 2;
      startY = srcRect.top + srcRect.height / 2;
    }

    const proj = document.createElement('div');
    proj.className = 'vfx-projectile';
    proj.style.left = `${startX}px`;
    proj.style.top = `${startY}px`;
    proj.innerHTML = getProjectileSVG(attackType);
    document.body.appendChild(proj);

    requestAnimationFrame(() => {
      proj.style.left = `${endX}px`;
      proj.style.top = `${endY}px`;
      proj.style.transform = 'translate(-50%, -50%) scale(1.35) rotate(180deg)';
    });

    setTimeout(() => {
      proj.remove();
      resolve();
    }, 430);
  });
}

function renderFreezeOverlay(targetBoardElement) {
  const overlay = document.createElement('div');
  overlay.className = 'vfx-overlay vfx-freeze';
  overlay.innerHTML = `
    <!-- 4-Corner Sharp Ice Crystals -->
    <svg class="absolute top-0 left-0 w-16 h-16" viewBox="0 0 80 80"><polygon points="0,0 64,0 38,24 46,44 18,32 0,64" fill="#BEE3F8" stroke="${STROKE}" stroke-width="3" stroke-linejoin="round"/></svg>
    <svg class="absolute top-0 right-0 w-16 h-16 rotate-90" viewBox="0 0 80 80"><polygon points="0,0 64,0 38,24 46,44 18,32 0,64" fill="#BEE3F8" stroke="${STROKE}" stroke-width="3" stroke-linejoin="round"/></svg>
    <svg class="absolute bottom-0 right-0 w-16 h-16 rotate-180" viewBox="0 0 80 80"><polygon points="0,0 64,0 38,24 46,44 18,32 0,64" fill="#BEE3F8" stroke="${STROKE}" stroke-width="3" stroke-linejoin="round"/></svg>
    <svg class="absolute bottom-0 left-0 w-16 h-16 -rotate-90" viewBox="0 0 80 80"><polygon points="0,0 64,0 38,24 46,44 18,32 0,64" fill="#BEE3F8" stroke="${STROKE}" stroke-width="3" stroke-linejoin="round"/></svg>

    <div class="px-5 py-2.5 bg-white/95 border-3 border-slate-800 rounded-2xl shadow-lg text-center">
      <div class="text-lg font-extrabold text-sky-600">❄️ BEKU!</div>
      <div class="text-xs font-bold text-slate-700" data-freeze-timer>2.0s</div>
    </div>
  `;

  targetBoardElement.appendChild(overlay);

  const timerEl = overlay.querySelector('[data-freeze-timer]');
  let remaining = 2000;
  const iv = setInterval(() => {
    remaining -= 200;
    if (timerEl && remaining > 0) {
      timerEl.textContent = `${(remaining / 1000).toFixed(1)}s`;
    }
  }, 200);

  setTimeout(() => {
    clearInterval(iv);
    overlay.classList.add('vfx-freeze-crack');
    setTimeout(() => overlay.remove(), 350);
  }, 2000);
}

function renderSmokeOverlay(targetBoardElement) {
  const overlay = document.createElement('div');
  overlay.className = 'vfx-overlay vfx-smoke';

  const cloudPositions = [
    { top: '18%', left: '20%', size: '120px' },
    { top: '22%', left: '52%', size: '130px' },
    { top: '38%', left: '34%', size: '145px' },
    { top: '48%', left: '16%', size: '125px' },
    { top: '46%', left: '54%', size: '130px' },
    { top: '30%', left: '38%', size: '135px' },
  ];

  cloudPositions.forEach((pos, idx) => {
    const cloud = document.createElement('div');
    cloud.className = 'vfx-smoke-cloud';
    cloud.style.top = pos.top;
    cloud.style.left = pos.left;
    cloud.style.width = pos.size;
    cloud.style.height = pos.size;
    cloud.title = 'Tap / usap untuk hilangkan asap!';
    const shade = idx % 2 === 0 ? '#718096' : '#4A5568';
    cloud.innerHTML = `
      <svg viewBox="0 0 120 100" class="w-full h-full drop-shadow-md">
        <path d="M28 76 C12 76, 8 56, 20 46 C18 28, 36 18, 52 26 C64 14, 90 18, 94 38 C108 42, 110 66, 94 74 C88 82, 42 82, 28 76 Z"
              fill="${shade}" stroke="${STROKE}" stroke-width="3.5" stroke-linejoin="round" />
        <circle cx="46" cy="50" r="3" fill="#1A202C" />
        <circle cx="68" cy="50" r="3" fill="#1A202C" />
        <path d="M53 58 Q57 62 61 58" fill="none" stroke="#1A202C" stroke-width="2.5" stroke-linecap="round" />
      </svg>
    `;

    const disperse = () => cloud.classList.add('dispersed');
    cloud.addEventListener('pointerdown', disperse);
    cloud.addEventListener('pointerenter', (e) => {
      if (e.buttons > 0) disperse();
    });
    overlay.appendChild(cloud);
  });

  targetBoardElement.appendChild(overlay);
  setTimeout(() => overlay.remove(), 2900);
}

function renderShuffleOverlay(targetBoardElement, onShuffle) {
  const overlay = document.createElement('div');
  overlay.className = 'vfx-overlay vfx-shuffle';
  overlay.innerHTML = `
    <div class="flex flex-col items-center gap-2">
      <svg class="w-24 h-24 vfx-cyclone-spin" viewBox="0 0 100 100">
        <path d="M50 14 C74 14, 86 30, 82 48 C78 64, 58 72, 42 66 C28 60, 24 44, 34 34 C44 26, 62 30, 62 44 C62 54, 48 58, 44 50"
              fill="none" stroke="#805AD5" stroke-width="7" stroke-linecap="round" />
        <path d="M50 14 C74 14, 86 30, 82 48 C78 64, 58 72, 42 66"
              fill="none" stroke="${STROKE}" stroke-width="2.5" stroke-linecap="round" />
      </svg>
      <span class="px-3 py-1 bg-white border-2 border-slate-800 rounded-xl text-xs font-extrabold text-purple-700">
        🌀 ANGIN ACAK!
      </span>
    </div>
  `;

  const cardEls = targetBoardElement.querySelectorAll('[data-vfx-card], .playing-card');
  cardEls.forEach((el) => el.classList.add('vfx-card-shake'));
  targetBoardElement.appendChild(overlay);

  setTimeout(() => {
    cardEls.forEach((el) => el.classList.remove('vfx-card-shake'));
    overlay.remove();
    if (typeof onShuffle === 'function') {
      onShuffle();
    }
  }, 1000);
}

/**
 * Triggers a sabotage projectile + visual overlay on targetBoardElement.
 * @param {HTMLElement} targetBoardElement - Must have position: relative (or non-static)
 * @param {'freeze'|'smoke'|'shuffle'} attackType
 * @param {{ sourceElement?: HTMLElement, onShuffle?: Function }} options
 */
export async function triggerAttackVFX(targetBoardElement, attackType, options = {}) {
  if (!targetBoardElement) return;

  // Ensure target can host absolute overlay
  const computed = window.getComputedStyle(targetBoardElement);
  if (computed.position === 'static') {
    targetBoardElement.style.position = 'relative';
  }

  // Remove existing VFX overlay if any
  targetBoardElement.querySelectorAll('.vfx-overlay').forEach((el) => el.remove());

  await launchProjectile(options.sourceElement || null, targetBoardElement, attackType);

  if (attackType === 'freeze') {
    renderFreezeOverlay(targetBoardElement);
  } else if (attackType === 'smoke') {
    renderSmokeOverlay(targetBoardElement);
  } else if (attackType === 'shuffle') {
    renderShuffleOverlay(targetBoardElement, options.onShuffle);
  }
}
