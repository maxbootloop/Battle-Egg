// js/boot-guard.js
// ============================================================================
// BattleEgg Portal - Boot Guard (REVISI: diagnosis import-graph sebenarnya).
// Daftar wajib kini memuat modul baru (pet/tuning/economy/stars) dan memindai
// seluruh rantai import app.js secara rekursif, sehingga berkas yang benar-
// benar hilang / salah ketik langsung disebut, bukan sekadar "app.js gagal".
// ============================================================================
(function () {
  'use strict';

  var BUILD = String(window.BATTLEEGG_BUILD || 'dev');
  var WATCHDOG_MS = 15000;
  var settled = false;
  var watchdog = null;
  var capturedError = '';

  var REQUIRED = [
    'js/config.js', 'js/auth.js', 'js/telegram.js', 'js/server-status.js',
    'js/lobby.js', 'js/progression.js', 'js/egg.js', 'js/pet.js',
    'js/tuning.js', 'js/economy.js', 'js/stars.js', 'js/app.js',
    'js/assets/eggs.js', 'js/assets/cards.js', 'js/assets/vfx.js', 'js/assets/sound.js',
    'js/games/arcade-core.js', 'js/games/table.js',
    'js/games/balloon.js', 'js/games/mole.js', 'js/games/frog.js',
    'js/games/blackjack.js', 'js/games/poker.js',
    'css/styles.css', 'css/egg-animations.css', 'css/game-vfx.css'
  ];
  var OPTIONAL = ['js/shop.js', 'css/arena-layout.css', 'css/lobby-social.css', 'css/arcade.css', 'css/table.css', 'css/frog.css'];

  var CSS = [
    '.bg-diag{font-family:"Nunito",system-ui,sans-serif;color:#2D3748;text-align:left}',
    '.bg-diag h3{font:600 17px "Fredoka","Nunito",sans-serif;color:#9B2C2C;margin-bottom:.35rem}',
    '.bg-diag p{font:700 11px "Nunito",sans-serif;color:#4A5568;line-height:1.55}',
    '.bg-list{margin-top:.6rem;max-height:210px;overflow-y:auto;border:2px solid #2D3748;border-radius:12px;background:#fff;scrollbar-width:thin;scrollbar-color:#F6AD55 #FFE9C7}',
    '.bg-list::-webkit-scrollbar{width:10px}',
    '.bg-list::-webkit-scrollbar-track{background:#FFE9C7;border-radius:99px}',
    '.bg-list::-webkit-scrollbar-thumb{background:linear-gradient(180deg,#FACC15,#F6AD55);border:2px solid #FFE9C7;border-radius:99px}',
    '.bg-list::-webkit-scrollbar-thumb:hover{background:#DD6B20}',
    '.bg-item{display:flex;align-items:center;gap:.5rem;padding:.4rem .65rem;border-bottom:1px dashed rgba(45,55,72,.18);font:700 11px "Nunito",sans-serif}',
    '.bg-item:last-child{border-bottom:0}',
    '.bg-item b{font-weight:800;word-break:break-all}',
    '.bg-item span{margin-left:auto;font-weight:800;white-space:nowrap}',
    '.bg-item.bad span{color:#9B2C2C}',
    '.bg-item.ok span{color:#276749}',
    '.bg-item.warn span{color:#975A16}',
    '.bg-err{margin-top:.55rem;font:700 10px ui-monospace,Menlo,monospace;color:#742A2A;background:#FED7D7;border:2px solid #C53030;border-radius:10px;padding:.45rem .55rem;word-break:break-word;line-height:1.45}',
    '.bg-note{margin-top:.55rem;font:700 10px "Nunito",sans-serif;color:#4A5568;background:#FFF6E5;border:2px dashed rgba(45,55,72,.4);border-radius:10px;padding:.5rem;line-height:1.5}',
    '.bg-actions{display:flex;gap:.45rem;margin-top:.7rem;flex-wrap:wrap}',
    '.bg-btn{flex:1;min-width:120px;font:600 13px "Fredoka","Nunito",sans-serif;border:3px solid #2D3748;border-radius:13px;padding:.55rem .6rem;cursor:pointer;color:#2D3748;box-shadow:0 4px 0 #2D3748;transition:transform .08s,filter .15s}',
    '.bg-btn:hover{filter:brightness(1.06)}',
    '.bg-btn:active{transform:translateY(3px);box-shadow:none}',
    '.bg-retry{background:linear-gradient(180deg,#90CDF4,#63B3ED)}',
    '.bg-reload{background:linear-gradient(180deg,#FBD38D,#F6AD55)}',
    '.bg-spin{width:34px;height:34px;flex:none;border-radius:50%;border:3px solid #2D3748;border-top-color:#F6AD55;animation:bgSpin .9s linear infinite}',
    '@keyframes bgSpin{to{transform:rotate(360deg)}}'
  ].join('');

  function injectCSS() {
    if (document.querySelector('style[data-bg-css]')) return;
    var s = document.createElement('style');
    s.dataset.bgCss = '1';
    s.textContent = CSS;
    document.head.appendChild(s);
  }
  function stage(text) {
    var el = document.querySelector('#auth-connecting [data-boot-stage]');
    if (el) el.textContent = text;
  }
  function ready() { settled = true; if (watchdog) { clearTimeout(watchdog); watchdog = null; } }
  function fail(reason) {
    if (settled) return;
    settled = true;
    if (watchdog) { clearTimeout(watchdog); watchdog = null; }
    capturedError = capturedError || String(reason || '');
    diagnose();
  }
  function probe(path) {
    return fetch(path + '?_=' + Date.now(), { method: 'GET', cache: 'no-store', credentials: 'same-origin' })
      .then(function (r) { return { path: path, ok: r.ok, status: r.status }; })
      .catch(function () { return { path: path, ok: false, status: 0 }; });
  }
  function resolveSpec(fromFile, spec) {
    if (!/^\.{1,2}\//.test(spec)) return null;
    var base = fromFile.split('/').slice(0, -1);
    var parts = spec.split('/');
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (p === '.' || p === '') continue;
      if (p === '..') base.pop();
      else base.push(p);
    }
    return base.join('/');
  }
  function scanGraph(entry, maxDepth) {
    var visited = {};
    var missing = [];
    function walk(file, depth) {
      if (visited[file] || depth > maxDepth) return Promise.resolve();
      visited[file] = true;
      return fetch(file + '?_=' + Date.now(), { cache: 'no-store', credentials: 'same-origin' })
        .then(function (r) {
          if (!r.ok) { missing.push({ path: file, status: r.status }); return null; }
          return r.text();
        })
        .then(function (src) {
          if (!src) return;
          var specs = [];
          var re = /(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g;
          var m;
          while ((m = re.exec(src))) specs.push(m[1]);
          var chain = Promise.resolve();
          specs.forEach(function (sp) {
            var target = resolveSpec(file, sp);
            if (!target) return;
            chain = chain.then(function () { return walk(target, depth + 1); });
          });
          return chain;
        })
        .catch(function () { missing.push({ path: file, status: 0 }); });
    }
    return walk(entry, 0).then(function () { return { missing: missing, visited: Object.keys(visited) }; });
  }

  function diagnose() {
    injectCSS();
    var host = document.getElementById('auth-connecting');
    if (!host) return;
    host.classList.remove('hidden');
    host.innerHTML =
      '<div class="bg-diag"><h3>⛔ Aplikasi gagal dimuat</h3>' +
      '<p>Memindai berkas wajib + seluruh rantai import app.js…</p>' +
      '<div class="bg-list" data-list><div class="bg-item"><b>Memindai…</b><span>⏳</span></div></div></div>';

    Promise.all([
      Promise.all(REQUIRED.concat(OPTIONAL).map(probe)),
      scanGraph('js/app.js', 5)
    ]).then(function (res) {
      var results = res[0];
      var graph = res[1];
      var missingRequired = results.filter(function (r) { return !r.ok && REQUIRED.indexOf(r.path) !== -1; });
      var missingOpt = results.filter(function (r) { return !r.ok && OPTIONAL.indexOf(r.path) !== -1; });
      var graphMissing = graph.missing.filter(function (m) { return !results.some(function (r) { return r.path === m.path && !r.ok; }); });
      var libOk = Boolean(window.supabase);
      var urlOk = /^https:\/\//.test(String(window.BATTLEEGG_SUPABASE_URL || ''));
      var keyOk = String(window.BATTLEEGG_SUPABASE_ANON_KEY || '').length > 40;

      var rows = '';
      graphMissing.forEach(function (m) {
        rows += '<div class="bg-item bad"><b>' + m.path + ' (import)</b><span>' + (m.status === 404 ? 'TIDAK ADA' : 'HTTP ' + m.status) + '</span></div>';
      });
      results.forEach(function (r) {
        var opt = OPTIONAL.indexOf(r.path) !== -1;
        var cls = r.ok ? 'ok' : (opt ? 'warn' : 'bad');
        var label = r.ok ? 'ada' : (r.status === 404 ? 'TIDAK ADA' : 'HTTP ' + r.status);
        rows += '<div class="bg-item ' + cls + '"><b>' + r.path + '</b><span>' + label + '</span></div>';
      });
      rows += '<div class="bg-item ' + (libOk ? 'ok' : 'bad') + '"><b>Library Supabase (CDN)</b><span>' + (libOk ? 'termuat' : 'GAGAL') + '</span></div>';
      rows += '<div class="bg-item ' + (urlOk ? 'ok' : 'bad') + '"><b>URL server</b><span>' + (urlOk ? 'terisi' : 'kosong') + '</span></div>';
      rows += '<div class="bg-item ' + (keyOk ? 'ok' : 'bad') + '"><b>Anon key</b><span>' + (keyOk ? 'terisi' : 'BELUM diisi') + '</span></div>';

      var advice;
      var allMissing = graphMissing.concat(missingRequired);
      if (allMissing.length) {
        var names = allMissing.map(function (m) { return '<code>' + m.path + '</code>'; }).join(', ');
        advice = 'Berkas ini hilang di server: ' + names + '. Upload ke path yang sama persis (huruf kecil), lalu tekan Coba Lagi.';
      } else if (!libOk) {
        advice = 'Library Supabase dari CDN tidak termuat. Periksa koneksi, atau simpan supabase.min.js lokal sebagai js/vendor/supabase.min.js.';
      } else if (!keyOk) {
        advice = 'Anon key belum ada. Tempel publishable/anon key ke js/credentials.js.';
      } else if (missingOpt.length) {
        advice = 'Berkas opsional hilang tetapi aplikasi tetap bisa jalan. Tekan Coba Lagi; bila masih gagal, pesan error di bawah menunjukkan penyebabnya.';
      } else {
        advice = 'Semua berkas ada dan rantai import lengkap. Kemungkinan error sintaks / export tidak cocok pada salah satu modul. Pesan error di bawah menunjukkan berkas & nama export penyebabnya.';
      }

      host.innerHTML =
        '<div class="bg-diag"><h3>⛔ Aplikasi gagal dimuat</h3>' +
        '<p>Build <b>v' + BUILD + '</b> · ' + (allMissing.length ? allMissing.length + ' berkas hilang' : 'rantai import lengkap (' + graph.visited.length + ' modul)') + '</p>' +
        '<div class="bg-list" data-list>' + rows + '</div>' +
        (capturedError ? '<div class="bg-err">' + capturedError.replace(/[<>&]/g, function (c) { return ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' })[c]; }) + '</div>' : '') +
        '<div class="bg-note">' + advice + '</div>' +
        '<div class="bg-actions">' +
        '<button class="bg-btn bg-retry" data-retry>🔄 Coba Lagi</button>' +
        '<button class="bg-btn bg-reload" data-reload>♻️ Muat Ulang Paksa</button>' +
        '</div></div>';

      host.querySelector('[data-retry]').addEventListener('click', function () {
        settled = false; capturedError = '';
        host.innerHTML = '<div class="flex items-center justify-center gap-3"><div class="bg-spin"></div><div class="text-left"><div class="font-display font-semibold text-base">Menghubungkan ke server…</div><div class="text-[11px] font-bold text-slate-500" data-boot-stage>Memuat ulang modul aplikasi</div></div></div>';
        loadApp(); armWatchdog();
      });
      host.querySelector('[data-reload]').addEventListener('click', function () {
        var u = new URL(window.location.href);
        u.searchParams.set('_r', BUILD + '-' + Date.now());
        window.location.replace(u.toString());
      });
    });
  }

  function armWatchdog() {
    if (watchdog) clearTimeout(watchdog);
    watchdog = setTimeout(function () {
      if (!settled) fail('Boot tidak selesai dalam ' + Math.round(WATCHDOG_MS / 1000) + ' detik.');
    }, WATCHDOG_MS);
  }
  function loadApp() {
    var old = document.querySelector('script[data-battleegg-app]');
    if (old) old.remove();
    var s = document.createElement('script');
    s.type = 'module';
    s.dataset.battleeggApp = '1';
    s.src = 'js/app.js?v=' + encodeURIComponent(BUILD);
    s.onerror = function () { fail('Gagal memuat js/app.js atau salah satu import-nya.'); };
    document.body.appendChild(s);
  }

  window.addEventListener('error', function (e) {
    if (settled) return;
    var msg = e && (e.message || (e.error && e.error.message));
    if (msg) capturedError = String(msg);
    if (e && e.target && e.target.tagName === 'SCRIPT' && e.target.dataset && e.target.dataset.battleeggApp) {
      fail('Gagal memuat js/app.js atau salah satu import-nya.');
    }
  }, true);
  window.addEventListener('unhandledrejection', function (e) {
    if (settled) return;
    var r = e && e.reason;
    var msg = r && (r.message || String(r));
    if (msg) capturedError = String(msg);
  });

  window.BattleEggBoot = { ready: ready, fail: fail, stage: stage, build: BUILD };

  function start() { injectCSS(); stage('Memuat modul aplikasi…'); loadApp(); armWatchdog(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();