/* ============================================================================
   BattleEgg Portal - Update Guard (classic script, tanpa dependensi)
   1. Migrasi data lokal SEBELUM modul aplikasi jalan (sesi login tidak disentuh)
   2. Deteksi build baru dari version.php
   3. Banner update non-blocking; reload otomatis hanya saat aman & idle
   ============================================================================ */
(function () {
  'use strict';

  var CURRENT_BUILD = String(window.BATTLEEGG_BUILD || 'dev');
  var TARGET_DATA = Number(window.BATTLEEGG_DATA_VERSION || 2);

  var DATA_KEY = 'battleegg_data_version';
  var RELOAD_KEY = 'battleegg_reloaded_build';
  var JUST_KEY = 'battleegg_just_updated';
  var PROFILE_KEY = 'battleegg_local_profile_v2';
  var INV_KEY = 'battleegg_local_inventory_v2';

  var POLL_MS = 240000;
  var IDLE_MS = 9000;
  var COUNTDOWN = 10;

  /* ==========================================================================
     1) MIGRASI DATA — sinkron, sebelum modul apa pun dievaluasi.
        Tidak pernah menyentuh sb-*-auth-token (akun guest bisa hilang permanen)
        maupun battleegg_supabase_cfg_v1.
     ========================================================================== */
  var migrated = false;
  try {
    var have = parseInt(localStorage.getItem(DATA_KEY) || '0', 10);
    if (!isFinite(have)) have = 0;

    if (have < TARGET_DATA) {
      var raw = localStorage.getItem(PROFILE_KEY);
      if (raw) {
        var p = null;
        try { p = JSON.parse(raw); } catch (e) { p = null; }
        if (p && typeof p === 'object') {
          if (typeof p.id !== 'string' || !p.id) p.id = 'local-' + Math.random().toString(36).slice(2, 10);
          if (typeof p.username !== 'string' || !p.username) p.username = 'EggRacer';
          if (typeof p.coins !== 'number' || !isFinite(p.coins)) p.coins = 250;
          if (typeof p.gems !== 'number' || !isFinite(p.gems)) p.gems = 120;
          if (typeof p.wins !== 'number') p.wins = 0;
          if (typeof p.matches_played !== 'number') p.matches_played = 0;
          if (typeof p.shield_active !== 'boolean') p.shield_active = false;
          if (typeof p.equipped_egg_skin !== 'string') p.equipped_egg_skin = 'classic';
          if (typeof p.equipped_card_back !== 'string') p.equipped_card_back = 'classic';
          if (typeof p.equipped_attack_fx !== 'string') p.equipped_attack_fx = 'freeze';
          p.coins = Math.max(0, Math.round(p.coins));
          p.gems = Math.max(0, Math.round(p.gems));
          delete p.exp;
          localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
        } else {
          localStorage.removeItem(PROFILE_KEY);
        }
      }

      var inv = null;
      try { inv = JSON.parse(localStorage.getItem(INV_KEY) || 'null'); } catch (e) { inv = null; }
      if (!Array.isArray(inv)) inv = [];
      inv = inv.filter(function (x) { return typeof x === 'string' && x; });
      ['classic', 'freeze'].forEach(function (id) { if (inv.indexOf(id) === -1) inv.push(id); });
      localStorage.setItem(INV_KEY, JSON.stringify(inv));

      ['battleegg_local_profile', 'battleegg_profile_v1', 'battleegg_inventory_v1', 'battleegg_local_inventory']
        .forEach(function (k) { try { localStorage.removeItem(k); } catch (e) { /* noop */ } });

      localStorage.setItem(DATA_KEY, String(TARGET_DATA));
      migrated = true;
    }
  } catch (e) {
    console.warn('Update guard: storage tidak tersedia, migrasi dilewati.', e);
  }

  /* ==========================================================================
     2) UTILITAS
     ========================================================================== */
  var pending = null;
  var countdown = COUNTDOWN;
  var lastInput = Date.now();
  var banner = null;
  var dismissed = false;
  var pollTimer = null;
  var tickTimer = null;
  var checking = false;
  var lastCheck = 0;
  var failures = 0;

  function hidden(el) {
    if (!el) return true;
    if (el.hidden) return true;
    if (el.classList && el.classList.contains('hidden')) return true;
    return window.getComputedStyle(el).display === 'none';
  }

  function inMatch() {
    var arena = document.getElementById('view-arena');
    return !!arena && !hidden(arena);
  }

  function blockingOverlay() {
    var ids = ['modal-result', 'modal-evolution', 'modal-shop', 'modal-topup', 'modal-connection', 'mp-modal'];
    for (var i = 0; i < ids.length; i++) {
      var el = document.getElementById(ids[i]);
      if (el && !hidden(el)) return true;
    }
    var mp = document.querySelector('.mp-backdrop');
    if (mp && !hidden(mp)) return true;
    return false;
  }

  function safeToReload() {
    return !inMatch() && !blockingOverlay() && (Date.now() - lastInput) >= IDLE_MS;
  }

  function markInput() { lastInput = Date.now(); countdown = COUNTDOWN; }

  /* ==========================================================================
     3) GAYA
     ========================================================================== */
  var CSS = [
    '.ug-banner{position:fixed;left:50%;bottom:16px;transform:translateX(-50%) translateY(140%);z-index:140;',
    'width:min(430px,calc(100vw - 24px));background:#FFFDF7;border:3px solid #2D3748;border-radius:18px;',
    'box-shadow:6px 6px 0 rgba(45,55,72,.9);padding:.8rem .9rem;opacity:0;pointer-events:none;',
    'transition:transform .38s cubic-bezier(.34,1.56,.64,1),opacity .28s ease;',
    'font-family:"Nunito",system-ui,sans-serif;color:#2D3748}',
    '.ug-banner.show{transform:translateX(-50%) translateY(0);opacity:1;pointer-events:auto}',
    '.ug-banner[hidden]{display:none}',
    '.ug-row{display:flex;align-items:flex-start;gap:.65rem}',
    '.ug-ico{width:40px;height:40px;flex:none;border:3px solid #2D3748;border-radius:13px;display:flex;',
    'align-items:center;justify-content:center;font-size:19px;background:linear-gradient(150deg,#F6E05E,#F6AD55);',
    'box-shadow:0 3px 0 #2D3748;animation:ugSpin 3.2s linear infinite}',
    '@keyframes ugSpin{0%,70%{transform:rotate(0)}85%{transform:rotate(180deg)}100%{transform:rotate(360deg)}}',
    '.ug-title{font:600 15px "Fredoka","Nunito",sans-serif;line-height:1.2}',
    '.ug-sub{font:700 10px "Nunito",sans-serif;color:#718096;margin-top:2px;word-break:break-all}',
    '.ug-sub b{color:#B7791F}',
    '.ug-x{margin-left:auto;width:28px;height:28px;flex:none;border:2px solid #2D3748;border-radius:9px;',
    'background:#FFF6E5;cursor:pointer;font-weight:800;font-size:12px;color:#2D3748;box-shadow:0 2px 0 #2D3748}',
    '.ug-x:active{transform:translateY(2px);box-shadow:none}',
    '.ug-bar{height:6px;margin-top:.6rem;border:2px solid #2D3748;border-radius:99px;background:#FFF6E5;overflow:hidden}',
    '.ug-bar i{display:block;height:100%;width:0;background:linear-gradient(90deg,#F6E05E,#48BB78);transition:width .95s linear}',
    '.ug-note{font:700 10px "Nunito",sans-serif;color:#975A16;margin-top:.4rem;min-height:13px}',
    '.ug-actions{display:flex;gap:.45rem;margin-top:.55rem}',
    '.ug-btn{flex:1;font:600 13px "Fredoka","Nunito",sans-serif;border:3px solid #2D3748;border-radius:12px;',
    'padding:.5rem .6rem;cursor:pointer;color:#2D3748;box-shadow:0 4px 0 #2D3748;transition:transform .08s,filter .15s}',
    '.ug-btn:hover{filter:brightness(1.06)}',
    '.ug-btn:active{transform:translateY(3px);box-shadow:0 1px 0 #2D3748}',
    '.ug-go{background:linear-gradient(180deg,#9AE6B4,#48BB78)}',
    '.ug-later{background:#FFFDF7;flex:0 0 88px}',
    '.ug-build{display:inline-flex;align-items:center;gap:.3rem;font:800 10px "Nunito",sans-serif;color:#718096;',
    'border:2px solid rgba(45,55,72,.45);border-radius:999px;padding:.15rem .6rem;background:#FFFDF7;cursor:pointer}',
    '.ug-build:hover{background:#FEFCBF;color:#2D3748}',
    '#ug-toast-layer{position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:150;display:flex;',
    'flex-direction:column;align-items:center;gap:8px;pointer-events:none;width:max-content;max-width:92vw}',
    '.ug-toast{background:#C6F6D5;border:2px solid #2D3748;border-radius:999px;box-shadow:3px 3px 0 rgba(45,55,72,.8);',
    'padding:.4rem 1rem;font:800 12px "Nunito",sans-serif;color:#2D3748;text-align:center;max-width:92vw;',
    'animation:ugIn .28s cubic-bezier(.34,1.56,.64,1),ugOut .3s ease 3s forwards}',
    '@keyframes ugIn{from{transform:translateY(-16px) scale(.85);opacity:0}to{transform:translateY(0) scale(1);opacity:1}}',
    '@keyframes ugOut{to{transform:translateY(-10px);opacity:0}}',
    '@media (max-width:420px){.ug-title{font-size:14px}.ug-later{flex:0 0 74px}}'
  ].join('');

  /* ==========================================================================
     4) UI
     ========================================================================== */
  function toast(msg) {
    var layer = document.getElementById('ug-toast-layer');
    if (!layer) {
      layer = document.createElement('div');
      layer.id = 'ug-toast-layer';
      document.body.appendChild(layer);
    }
    var el = document.createElement('div');
    el.className = 'ug-toast';
    el.textContent = msg;
    layer.appendChild(el);
    setTimeout(function () { el.remove(); }, 3400);
  }

  function buildBanner() {
    if (banner) return;
    banner = document.createElement('div');
    banner.className = 'ug-banner';
    banner.hidden = true;
    banner.setAttribute('role', 'status');
    banner.innerHTML =
      '<div class="ug-row">' +
        '<div class="ug-ico">🔄</div>' +
        '<div style="min-width:0">' +
          '<div class="ug-title">Versi baru tersedia</div>' +
          '<div class="ug-sub" data-sub></div>' +
        '</div>' +
        '<button class="ug-x" data-later-x aria-label="Tutup">✕</button>' +
      '</div>' +
      '<div class="ug-bar"><i data-bar></i></div>' +
      '<div class="ug-note" data-note></div>' +
      '<div class="ug-actions">' +
        '<button class="ug-btn ug-go" data-go>🔄 Muat Ulang Sekarang</button>' +
        '<button class="ug-btn ug-later" data-later>Nanti</button>' +
      '</div>';
    document.body.appendChild(banner);

    banner.querySelector('[data-go]').addEventListener('click', doReload);
    banner.querySelector('[data-later]').addEventListener('click', dismiss);
    banner.querySelector('[data-later-x]').addEventListener('click', dismiss);
  }

  function dismiss() {
    dismissed = true;
    if (banner) banner.classList.remove('show');
    setTimeout(function () { if (banner && dismissed) banner.hidden = true; }, 400);
  }

  function showBanner() {
    buildBanner();
    banner.hidden = false;
    banner.querySelector('[data-sub]').innerHTML =
      'Kamu memakai <b>v' + CURRENT_BUILD + '</b> · server sudah <b>v' + pending + '</b>';
    requestAnimationFrame(function () { banner.classList.add('show'); });
  }

  function renderTick() {
    if (!pending || !banner || dismissed) return;

    if (inMatch()) {
      banner.classList.remove('show');
      banner.hidden = true;
      countdown = COUNTDOWN;
      return;
    }

    banner.hidden = false;
    banner.classList.add('show');

    var bar = banner.querySelector('[data-bar]');
    var note = banner.querySelector('[data-note]');
    var already = false;
    try { already = localStorage.getItem(RELOAD_KEY) === pending; } catch (e) { /* noop */ }

    if (already) {
      bar.style.width = '0%';
      note.textContent = 'Tekan Muat Ulang untuk memakai versi terbaru.';
      return;
    }

    if (safeToReload()) {
      countdown -= 1;
      bar.style.width = ((COUNTDOWN - countdown) / COUNTDOWN * 100) + '%';
      note.textContent = 'Muat ulang otomatis dalam ' + Math.max(0, countdown) + ' detik…';
      if (countdown <= 0) doReload();
    } else {
      countdown = COUNTDOWN;
      bar.style.width = '0%';
      note.textContent = blockingOverlay()
        ? 'Menunggu jendela tertutup sebelum memperbarui.'
        : 'Menunggu kamu selesai berinteraksi…';
    }
  }

  function doReload() {
    if (!pending) return;
    try {
      localStorage.setItem(RELOAD_KEY, pending);
      sessionStorage.setItem(JUST_KEY, pending);
    } catch (e) { /* noop */ }
    var url = new URL(window.location.href);
    url.searchParams.set('_r', pending);
    window.location.replace(url.toString());
  }

  /* ==========================================================================
     5) DETEKSI VERSI
     ========================================================================== */
  function checkVersion(force) {
    if (checking || pending) return;
    var now = Date.now();
    if (!force && now - lastCheck < 20000) return;
    lastCheck = now;
    checking = true;

    fetch('version.php?_=' + now, { cache: 'no-store', credentials: 'same-origin' })
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function (j) {
        failures = 0;
        var build = String(j && j.build || '');
        if (!build || build === CURRENT_BUILD) return;
        pending = build;
        dismissed = false;
        countdown = COUNTDOWN;
        showBanner();
        if (!tickTimer) tickTimer = setInterval(renderTick, 1000);
      })
      .catch(function () {
        failures += 1;
        if (failures >= 4 && pollTimer) {
          clearInterval(pollTimer);
          pollTimer = null;
        }
      })
      .then(function () { checking = false; });
  }

  function mountBuildBadge() {
    var footer = document.querySelector('#view-lobby footer');
    if (!footer || footer.querySelector('.ug-build')) return;
    var chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'ug-build';
    chip.textContent = '⚙︎ v' + CURRENT_BUILD;
    chip.title = 'Versi aplikasi yang sedang kamu jalankan — klik untuk cek pembaruan';
    chip.addEventListener('click', function () {
      if (pending) { dismissed = false; showBanner(); return; }
      chip.textContent = '⏳ memeriksa…';
      checkVersion(true);
      setTimeout(function () { if (!pending) chip.textContent = '✓ v' + CURRENT_BUILD + ' terbaru'; }, 1600);
      setTimeout(function () { chip.textContent = '⚙︎ v' + CURRENT_BUILD; }, 5000);
    });
    footer.appendChild(chip);
  }

  function cleanUrlAndGreet() {
    var url = new URL(window.location.href);
    var r = url.searchParams.get('_r');
    if (!r) return;
    url.searchParams.delete('_r');
    try { window.history.replaceState({}, '', url.toString()); } catch (e) { /* noop */ }
    var flag = null;
    try { flag = sessionStorage.getItem(JUST_KEY); sessionStorage.removeItem(JUST_KEY); } catch (e) { /* noop */ }
    if (flag && flag === CURRENT_BUILD) {
      setTimeout(function () { toast('✅ Diperbarui ke v' + CURRENT_BUILD); }, 700);
    }
  }

  function init() {
    var style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);

    ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(function (ev) {
      window.addEventListener(ev, markInput, { passive: true });
    });

    cleanUrlAndGreet();
    mountBuildBadge();
    setInterval(mountBuildBadge, 5000);

    if (migrated) setTimeout(function () { toast('🧹 Data profil dirapikan ke format terbaru'); }, 1400);

    setTimeout(function () { checkVersion(true); }, 6000);
    pollTimer = setInterval(function () { checkVersion(false); }, POLL_MS);

    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') checkVersion(false);
    });
    window.addEventListener('focus', function () { checkVersion(false); });
    window.addEventListener('pageshow', function (e) { if (e.persisted) checkVersion(true); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.BattleEggUpdateGuard = {
    build: CURRENT_BUILD,
    check: function () { checkVersion(true); },
    reload: doReload
  };
})();