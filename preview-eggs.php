<?php
declare(strict_types=1);
require __DIR__ . '/bootstrap.php';
$build = battleegg_build();
?>
<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
  <meta name="theme-color" content="#FFF6E5">
  <title>Preview Evolusi Telur — BattleEgg Portal</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Fredoka:wght@400;500;600;700&family=Nunito:wght@400;600;700;800;900&family=Noto+Color+Emoji&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="<?= asset('css/styles.css') ?>">
  <link rel="stylesheet" href="<?= asset('css/egg-animations.css') ?>">
  <link rel="stylesheet" href="<?= asset('css/egg-accessories.css') ?>">
  <script>window.BATTLEEGG_BUILD = <?= json_encode($build) ?>;</script>
  <script type="importmap"><?= battleegg_import_map_json() ?></script>
  <style>
    body{background:var(--paper);font-family:'Nunito','Noto Color Emoji',sans-serif;color:#2D3748;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)}
    h1,h2,h3,.font-display{font-family:'Fredoka','Nunito','Noto Color Emoji',sans-serif}
    .pe-wrap{max-width:1100px;margin:0 auto;padding:20px 16px 40px}
    .pe-back{display:inline-flex;align-items:center;gap:6px;font:800 12px 'Nunito',sans-serif;color:#2D3748;background:#FFFDF7;border:2px solid #2D3748;border-radius:999px;padding:6px 14px;text-decoration:none;box-shadow:2px 2px 0 rgba(45,55,72,.7)}
    .pe-back:active{transform:translateY(2px);box-shadow:none}
    .pe-title{font-size:clamp(24px,5vw,34px);margin:14px 0 4px;color:#2D3748;text-align:center}
    .pe-sub{font:700 12px 'Nunito',sans-serif;color:#718096;text-align:center;margin-bottom:22px}
    .pe-card{background:#FFFDF7;border:3px solid #2D3748;border-radius:18px;box-shadow:5px 5px 0 rgba(45,55,72,.9);padding:18px;margin-bottom:22px}
    .pe-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:14px}
    .pe-item{background:#FFF6E5;border:3px solid #2D3748;border-radius:14px;padding:12px;text-align:center;box-shadow:3px 3px 0 rgba(45,55,72,.7);transition:transform .15s}
    .pe-item:hover{transform:translateY(-3px)}
    .pe-item.locked{opacity:.55;filter:grayscale(.4)}
    .pe-preview{width:96px;height:96px;margin:0 auto 8px;display:flex;align-items:center;justify-content:center}
    .pe-stage{font:800 9px 'Nunito',sans-serif;color:#718096;text-transform:uppercase;letter-spacing:.06em}
    .pe-name{font:700 12px 'Nunito',sans-serif;color:#2D3748;margin:2px 0 6px;min-height:32px}
    .pe-rarity{display:inline-block;font:800 9px 'Nunito',sans-serif;padding:2px 8px;border-radius:999px;color:#fff;text-transform:uppercase}
    .pe-r-common{background:#94A3B8}.pe-r-rare{background:#3B82F6}.pe-r-epic{background:#A855F7}.pe-r-legendary{background:#F59E0B}
    .pe-status{display:inline-block;font:800 9px 'Nunito',sans-serif;padding:2px 8px;border-radius:999px;margin-left:4px}
    .pe-s-active{background:#10B981;color:#fff}.pe-s-planned{background:#F59E0B;color:#fff}
    .pe-hero{display:grid;grid-template-columns:1fr 1fr;gap:18px;align-items:center}
    .pe-hero-stage{display:flex;align-items:center;justify-content:center;min-height:280px;background:linear-gradient(180deg,#E0F2FE 0%,#FEF3C7 100%);border:3px solid #2D3748;border-radius:14px;overflow:hidden;position:relative}
    .pe-hero-info{display:flex;flex-direction:column;gap:12px}
    .pe-field{display:flex;flex-direction:column;gap:4px}
    .pe-label{font:800 10px 'Nunito',sans-serif;color:#4A5568;text-transform:uppercase;letter-spacing:.06em}
    .pe-select,.pe-range{font:700 13px 'Nunito',sans-serif;color:#2D3748;background:#fff;border:2px solid #2D3748;border-radius:10px;padding:8px 10px;outline:none}
    .pe-select:focus{box-shadow:0 0 0 3px rgba(246,173,85,.5)}
    .pe-section-title{font:600 18px 'Fredoka',sans-serif;color:#2D3748;margin:0 0 12px;padding-bottom:8px;border-bottom:3px solid #F6AD55}
    .pe-family-head{font:800 13px 'Fredoka',sans-serif;color:#2D3748;margin:16px 0 8px;display:flex;align-items:center;gap:8px}
    .pe-family-head::after{content:"";flex:1;height:2px;background:linear-gradient(90deg,#F6AD55 0%,transparent 100%)}
    .pe-acc-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:10px;margin-top:8px}
    .pe-acc{background:#fff;border:2px solid #E2E8F0;border-radius:10px;padding:10px;text-align:center;cursor:pointer;font:700 11px 'Nunito',sans-serif;transition:all .15s}
    .pe-acc:hover{border-color:#F6AD55;transform:translateY(-2px)}
    .pe-acc.selected{border-color:#10B981;background:#F0FDF4;box-shadow:0 0 0 3px rgba(16,185,129,.15)}
    .pe-acc-icon{font-size:26px;line-height:1;margin-bottom:4px}
    .pe-acc-name{color:#2D3748;font-weight:800}
    .pe-acc-rarity{font-size:9px;font-weight:800;text-transform:uppercase;color:#718096;margin-top:2px}
    .pe-coll{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
    .pe-coll-item{width:72px;text-align:center;font:800 9px 'Nunito',sans-serif;color:#2D3748}
    .pe-coll-egg{width:64px;height:64px;margin:0 auto;display:flex;align-items:center;justify-content:center;background:#FFFDF7;border:2px solid #2D3748;border-radius:10px}
    .pe-btn{font:600 14px 'Fredoka',sans-serif;color:#2D3748;background:linear-gradient(180deg,#F6E05E,#F6AD55);border:3px solid #2D3748;border-radius:12px;padding:10px 18px;cursor:pointer;box-shadow:0 4px 0 #2D3748;transition:transform .08s}
    .pe-btn:hover{filter:brightness(1.06)}
    .pe-btn:active{transform:translateY(3px);box-shadow:0 1px 0 #2D3748}
    .pe-btn:disabled{opacity:.5;cursor:not-allowed;transform:none}
    .pe-btn.secondary{background:#FFFDF7}
    .pe-actions{display:flex;gap:10px;flex-wrap:wrap;margin-top:14px}
    .pe-toast{position:fixed;bottom:24px;left:50%;transform:translateX(-50%) translateY(120%);background:#2D3748;color:#FFFDF7;font:800 13px 'Nunito',sans-serif;padding:10px 18px;border-radius:999px;box-shadow:0 4px 12px rgba(0,0,0,.2);transition:transform .3s;z-index:1000}
    .pe-toast.show{transform:translateX(-50%) translateY(0)}
    @media (max-width:720px){.pe-hero{grid-template-columns:1fr}.pe-hero-stage{min-height:220px}}
  </style>
</head>
<body>
  <div class="pe-wrap">
    <a class="pe-back" href="./index.php">← Kembali ke Portal</a>
    <h1 class="pe-title">🥚 Preview Evolusi Telur & Koleksi</h1>
    <p class="pe-sub">Tes visual SVG 3D prosedural · Jalur Cozy · Aksesoris Universal · Koleksi Permanen</p>

    <!-- ====== HERO PREVIEW ====== -->
    <section class="pe-card">
      <div class="pe-hero">
        <div class="pe-hero-stage" id="hero-stage"></div>
        <div class="pe-hero-info">
          <div class="pe-field">
            <label class="pe-label" for="stage-range">💰 Stage (0–10000 koin)</label>
            <input class="pe-range" id="stage-range" type="range" min="0" max="10000" step="100" value="0">
            <div style="font:800 12px 'Nunito',sans-serif;color:#2D3748" id="stage-label">Stage 1 · Telur Utuh · 0 🪙</div>
          </div>
          <div class="pe-field">
            <label class="pe-label" for="skin-select">🎨 Skin Telur</label>
            <select class="pe-select" id="skin-select">
              <option value="classic">Classic Cream (Common)</option>
              <option value="golden_shell">Golden Crown Egg (Rare)</option>
              <option value="cyber_mint">Cyber Mint (Epic)</option>
              <option value="sakura_blush">Sakura Blush (Legendary)</option>
            </select>
          </div>
          <div class="pe-field">
            <label class="pe-label" for="path-select">🐾 Jalur Pet (Active)</label>
            <select class="pe-select" id="path-select"></select>
          </div>
          <div class="pe-field">
            <div style="font:700 11px 'Nunito',sans-serif;color:#718096;min-height:32px" id="path-desc">Jalur naga klasik: telur → anak naga → Dragon Master.</div>
          </div>
          <div class="pe-actions">
            <button class="pe-btn" id="save-collection">💾 Simpan ke Koleksi</button>
            <button class="pe-btn secondary" id="reset-collection">🗑️ Reset Koleksi</button>
          </div>
        </div>
      </div>
    </section>

    <!-- ====== AKSESORIS UNIVERSAL ====== -->
    <section class="pe-card">
      <h2 class="pe-section-title">✨ Aksesoris Universal (Cross-Family)</h2>
      <div class="pe-field">
        <label class="pe-label">🌟 Aura (Layer Belakang)</label>
        <div class="pe-acc-grid" id="acc-aura"></div>
      </div>
      <div class="pe-field">
        <label class="pe-label">💫 Floating (Layer Depan)</label>
        <div class="pe-acc-grid" id="acc-floating"></div>
      </div>
      <div class="pe-field">
        <label class="pe-label">🏆 Pedestal (Layer Bawah)</label>
        <div class="pe-acc-grid" id="acc-pedestal"></div>
      </div>
    </section>

    <!-- ====== JALUR ACTIVE (COZY + CLASSIC) ====== -->
    <section class="pe-card">
      <h2 class="pe-section-title">🐾 Jalur Tersedia (Active)</h2>
      <div class="pe-grid" id="active-grid"></div>
    </section>

    <!-- ====== JALUR PLANNED (MYTHICAL / HUMANOID / COZY EKSPANSI) ====== -->
    <section class="pe-card">
      <h2 class="pe-section-title">🔜 Segera Hadir (Planned)</h2>
      <div id="planned-container"></div>
    </section>

    <!-- ====== KOLEKSI ====== -->
    <section class="pe-card">
      <h2 class="pe-section-title">📦 Koleksi Kamu (localStorage)</h2>
      <p style="font:700 11px 'Nunito',sans-serif;color:#718096;margin:0 0 10px">
        Pet Stage 5 otomatis tersimpan permanen. Tidak hilang saat koin turun atau devolve.
      </p>
      <div class="pe-coll" id="collection-list">
        <div style="font:700 11px 'Nunito',sans-serif;color:#A0AEC0">Belum ada koleksi. Capai Stage 5 untuk menyimpan!</div>
      </div>
    </section>
  </div>

  <div class="pe-toast" id="pe-toast">Tersimpan!</div>

  <script type="module">
    import {
      EGG_PATHS_CONFIG, EGG_SKINS, SKIN_RARITIES, EGG_FAMILIES, ACCESSORIES,
      getActivePaths, getPlannedPaths, getPathsByFamily, getRarityConfig,
    } from './js/config.js';
    import { renderEggSVG, getEvolutionInfo, savePetToCollection, getCollection, clearActivePet } from './js/egg.js';
    import { wrapWithAccessories } from './js/accessories.js';

    // ====== STATE ======
    const state = {
      coins: 0,
      skinId: 'classic',
      pathId: 'classic',
      accessories: { aura: null, floating: null, pedestal: null },
    };

    // ====== UTIL ======
    const $ = (id) => document.getElementById(id);
    const escapeHtml = (s) => String(s).replace(/[<>&"']/g, (c) => ({ '<':'&lt;', '>':'&gt;', '&':'&amp;', '"':'&quot;', "'":'&#39;' }[c]));
    function toast(msg) {
      const el = $('pe-toast');
      el.textContent = msg;
      el.classList.add('show');
      clearTimeout(toast._t);
      toast._t = setTimeout(() => el.classList.remove('show'), 2400);
    }

    // ====== RENDER HERO ======
    function renderHero() {
      const stage = $('hero-stage');
      const info = getEvolutionInfo(state.coins);
      const eggSVG = renderEggSVG(state.coins, state.skinId, state.pathId);
      stage.innerHTML = wrapWithAccessories(eggSVG, state.accessories, info.stage);
      $('stage-label').textContent = `Stage ${info.stage} · ${info.name} · ${state.coins.toLocaleString('id-ID')} 🪙`;
    }

    // ====== RENDER PATH SELECT ======
    function renderPathSelect() {
      const sel = $('path-select');
      const active = getActivePaths();
      sel.innerHTML = active.map((p) => `<option value="${p.id}">${p.name} (${p.id})</option>`).join('');
      sel.value = state.pathId;
      sel.addEventListener('change', () => {
        state.pathId = sel.value;
        const cfg = EGG_PATHS_CONFIG[state.pathId];
        $('path-desc').textContent = cfg?.description || '';
        renderHero();
        renderActiveGrid();
      });
      $('path-desc').textContent = EGG_PATHS_CONFIG[state.pathId]?.description || '';
    }

    // ====== RENDER ACTIVE GRID ======
    function renderActiveGrid() {
      const grid = $('active-grid');
      const stages = [
        { coins: 0, label: 'Stage 1' },
        { coins: 500, label: 'Stage 2' },
        { coins: 1500, label: 'Stage 3' },
        { coins: 4000, label: 'Stage 4' },
        { coins: 10000, label: 'Stage 5' },
      ];
      const paths = getActivePaths();
      grid.innerHTML = paths.map((p) => {
        const rarity = getRarityConfig(p.rarity);
        const cells = stages.map((s) => {
          const svg = renderEggSVG(s.coins, state.skinId, p.id);
          const info = getEvolutionInfo(s.coins);
          return `<div class="pe-item">
            <div class="pe-stage">${s.label}</div>
            <div class="pe-preview">${wrapWithAccessories(svg, state.accessories, info.stage)}</div>
            <div class="pe-name">${s.coins === 10000 ? p.stage5Name : s.coins === 4000 ? p.stage4Name : info.name}</div>
            <span class="pe-rarity pe-r-${p.rarity}">${rarity.name}</span>
            <span class="pe-status pe-s-active">Tersedia</span>
          </div>`;
        }).join('');
        return `<div style="grid-column:1/-1;margin-bottom:6px">
          <div class="pe-family-head">${p.name} <span style="font:700 10px 'Nunito',sans-serif;color:#718096;font-weight:400">(${p.id})</span></div>
          <div class="pe-grid">${cells}</div>
        </div>`;
      }).join('');
    }

    // ====== RENDER PLANNED (GROUPED BY FAMILY) ======
    function renderPlanned() {
      const container = $('planned-container');
      const families = ['cozy', 'mythical', 'humanoid'];
      const labels = {
        cozy: '🛋️ Cozy (Ekspansi)',
        mythical: '🐲 Mythical (Beast)',
        humanoid: '🧙 Humanoid (Chibi)',
      };
      container.innerHTML = families.map((fam) => {
        const paths = getPathsByFamily(fam).filter((p) => p.status === 'planned');
        if (!paths.length) return '';
        const cells = paths.map((p) => {
          const rarity = getRarityConfig(p.rarity);
          return `<div class="pe-item locked">
            <div class="pe-stage">Stage 4 → 5</div>
            <div class="pe-preview" style="font-size:40px;opacity:.4">🔒</div>
            <div class="pe-name">${p.name}</div>
            <div style="font:700 10px 'Nunito',sans-serif;color:#718096;margin-bottom:6px;min-height:28px">${escapeHtml(p.description)}</div>
            <span class="pe-rarity pe-r-${p.rarity}">${rarity.name}</span>
            <span class="pe-status pe-s-planned">Segera</span>
            <div style="font:800 9px 'Nunito',sans-serif;color:#B7791F;margin-top:6px">Trigger: ${p.triggerRule}</div>
            <div style="font:800 9px 'Nunito',sans-serif;color:#718096;margin-top:2px">Render: ${p.renderType.toUpperCase()}</div>
          </div>`;
        }).join('');
        return `<div class="pe-family-head">${labels[fam]}</div><div class="pe-grid">${cells}</div>`;
      }).join('');
    }

    // ====== RENDER ACCESSORIES ======
    function renderAccessories() {
      const icons = {
        fire_ring: '🔥', sakura_petals: '🌸', lightning_bolt: '⚡', magic_circle: '🔮',
        floating_coins: '🪙', royal_flush: '🃏', mahjong_gold: '🀄', win_streak_stars: '⭐',
        poker_chips: '🎰', red_carpet: '🎪', golden_cloud: '☁️', wooden_podium: '🏆',
      };
      ['aura', 'floating', 'pedestal'].forEach((slot) => {
        const grid = $(`acc-${slot}`);
        const items = Object.values(ACCESSORIES).filter((a) => a.slot === slot);
        grid.innerHTML = `<div class="pe-acc ${state.accessories[slot] === null ? 'selected' : ''}" data-slot="${slot}" data-id="">
          <div class="pe-acc-icon">✖️</div>
          <div class="pe-acc-name">Tidak Ada</div>
        </div>` + items.map((a) => {
          const r = getRarityConfig(a.rarity);
          const sel = state.accessories[slot] === a.id ? 'selected' : '';
          return `<div class="pe-acc ${sel}" data-slot="${slot}" data-id="${a.id}">
            <div class="pe-acc-icon">${icons[a.id] || '✨'}</div>
            <div class="pe-acc-name">${a.name}</div>
            <div class="pe-acc-rarity" style="color:${r.color}">${r.name}</div>
          </div>`;
        }).join('');
        grid.querySelectorAll('.pe-acc').forEach((el) => {
          el.addEventListener('click', () => {
            const id = el.dataset.id;
            state.accessories[slot] = id || null;
            renderAccessories();
            renderHero();
          });
        });
      });
    }

    // ====== RENDER COLLECTION ======
    function renderCollection() {
      const list = $('collection-list');
      const coll = getCollection();
      if (!coll.length) {
        list.innerHTML = '<div style="font:700 11px \'Nunito\',sans-serif;color:#A0AEC0">Belum ada koleksi. Capai Stage 5 untuk menyimpan!</div>';
        return;
      }
      list.innerHTML = coll.map((entry) => {
        const info = getEvolutionInfo(entry.coinsAtCompletion);
        const svg = renderEggSVG(entry.coinsAtCompletion, entry.skinId, entry.pathId);
        const date = new Date(entry.completedAt).toLocaleDateString('id-ID', { day: '2-digit', month: 'short' });
        return `<div class="pe-coll-item">
          <div class="pe-coll-egg">${svg}</div>
          <div style="color:#2D3748">${escapeHtml(entry.pathName)}</div>
          <div style="color:#718096">${date}</div>
        </div>`;
      }).join('');
    }

    // ====== EVENT BINDINGS ======
    $('stage-range').addEventListener('input', (e) => {
      state.coins = Number(e.target.value);
      renderHero();
    });
    $('skin-select').addEventListener('change', (e) => {
      state.skinId = e.target.value;
      renderHero();
      renderActiveGrid();
    });

    $('save-collection').addEventListener('click', () => {
      const info = getEvolutionInfo(state.coins);
      if (info.stage < 5) {
        toast('⚠️ Hanya Stage 5 yang bisa disimpan ke koleksi');
        return;
      }
      const pathCfg = EGG_PATHS_CONFIG[state.pathId];
      const skinCfg = EGG_SKINS[state.skinId];
      const exists = getCollection().some((e) => e.pathId === state.pathId && e.skinId === state.skinId);
      if (exists) {
        toast('Sudah ada di koleksi!');
        return;
      }
      savePetToCollection({
        pathId: state.pathId,
        skinId: state.skinId,
        coins: state.coins,
      });
      toast(`✅ ${pathCfg.name} (${skinCfg.name}) tersimpan!`);
      renderCollection();
    });

    $('reset-collection').addEventListener('click', () => {
      if (!confirm('Yakin ingin menghapus semua koleksi? Tindakan ini tidak bisa dibatalkan.')) return;
      localStorage.removeItem('battleegg_collection');
      renderCollection();
      toast('🗑️ Koleksi direset');
    });

    // ====== INIT ======
    renderPathSelect();
    renderAccessories();
    renderHero();
    renderActiveGrid();
    renderPlanned();
    renderCollection();
  </script>
</body>
</html>