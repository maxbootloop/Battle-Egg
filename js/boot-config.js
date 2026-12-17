/* ============================================================================
   BattleEgg Portal - Runtime Bootstrap (skrip KLASIK, jalan paling awal)
   1. Master audio: satu sakelar mute untuk semua suara
   2. Kredensial: publishable key (baru) maupun anon JWT (legacy)
   3. Probe jaringan berlapis yang membedakan DNS/paused, blokir, CORS, kunci
   ============================================================================ */
(function () {
  'use strict';

  /* ---------- 1) MASTER AUDIO ---------- */
  (function installAudioMaster() {
    try {
      if (!window.AudioNode || !AudioNode.prototype || !AudioNode.prototype.connect) return;
      var orig = AudioNode.prototype.connect;
      var masters = new WeakMap();
      var live = [];
      var muted = false;
      try { muted = localStorage.getItem('battleegg_master_mute') === '1'; } catch (e) { /* noop */ }

      function masterFor(ctx) {
        var m = masters.get(ctx);
        if (!m) {
          m = ctx.createGain();
          m.gain.value = muted ? 0 : 1;
          orig.call(m, ctx.destination);
          masters.set(ctx, m);
          live.push(m);
        }
        return m;
      }

      AudioNode.prototype.connect = function () {
        var args = Array.prototype.slice.call(arguments);
        var dest = args[0];
        if (dest && typeof dest === 'object' && dest.context && dest === dest.context.destination) {
          args[0] = masterFor(dest.context);
        }
        return orig.apply(this, args);
      };

      window.BattleEggAudio = {
        isMuted: function () { return muted; },
        setMuted: function (v) {
          muted = Boolean(v);
          try { localStorage.setItem('battleegg_master_mute', muted ? '1' : '0'); } catch (e) { /* noop */ }
          live.forEach(function (m) { try { m.gain.value = muted ? 0 : 1; } catch (e) { /* noop */ } });
          try { window.dispatchEvent(new CustomEvent('battleegg:audio', { detail: { muted: muted } })); } catch (e) { /* noop */ }
        },
        toggle: function () { this.setMuted(!muted); return muted; },
      };
    } catch (e) {
      window.BattleEggAudio = { isMuted: function () { return false; }, setMuted: function () {}, toggle: function () { return false; } };
    }
  })();

  /* ---------- 2) KREDENSIAL ---------- */
  var MIRROR_KEY = 'battleegg_credentials_mirror_v1';
  var LEGACY_KEY = 'battleegg_supabase_cfg_v1';

  function readJSON(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function writeJSON(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* noop */ } }
  function cleanUrl(v) { return String(v || '').trim().replace(/\/+$/, ''); }
  function cleanKey(v) { return String(v || '').replace(/\s+/g, '').trim(); }
  function isPlaceholder(v) { return !v || String(v).indexOf('PASTE_') === 0 || String(v).indexOf('YOUR_') === 0; }

  function decodeJwt(token) {
    try {
      var part = String(token).split('.')[1];
      if (!part) return null;
      var b64 = part.replace(/-/g, '+').replace(/_/g, '/');
      while (b64.length % 4) b64 += '=';
      return JSON.parse(decodeURIComponent(escape(atob(b64))));
    } catch (e) { return null; }
  }

  function inspectKey(raw) {
    var key = cleanKey(raw);
    if (isPlaceholder(key)) return { key: '', kind: 'missing', format: '—', role: '', issue: 'Kunci publik belum diisi di js/credentials.js.' };
    if (key.indexOf('sb_secret_') === 0) return { key: key, kind: 'secret', format: 'Secret', role: 'service_role', issue: 'Ini SECRET key. Jangan dipakai di browser — ganti Publishable key.' };
    if (key.indexOf('sb_publishable_') === 0) {
      if (key.length < 24) return { key: key, kind: 'publishable', format: 'Publishable', role: 'anon', issue: 'Publishable key terpotong. Salin utuh dari dashboard.' };
      return { key: key, kind: 'publishable', format: 'Publishable', role: 'anon', issue: '' };
    }
    var parts = key.split('.');
    if (parts.length === 3 && key.indexOf('eyJ') === 0) {
      var p = decodeJwt(key);
      if (!p) return { key: key, kind: 'unknown', format: 'JWT rusak', role: '', issue: 'Anon JWT tidak terbaca. Salin ulang dari dashboard.' };
      if (p.role === 'service_role') return { key: key, kind: 'legacy-jwt', format: 'Legacy JWT', role: 'service_role', issue: 'Ini service_role key. Ganti dengan anon public key.' };
      if (p.exp && p.exp * 1000 < Date.now()) return { key: key, kind: 'legacy-jwt', format: 'Legacy JWT', role: p.role || 'anon', issue: 'Anon JWT kedaluwarsa. Pakai Publishable key yang tidak kedaluwarsa.' };
      return { key: key, kind: 'legacy-jwt', format: 'Legacy JWT', role: p.role || 'anon', issue: '' };
    }
    return { key: key, kind: 'unknown', format: 'Tidak dikenal', role: '', issue: 'Format kunci tidak dikenal. Tempel sb_publishable_… atau anon JWT (eyJ…).' };
  }

  var C = window.BATTLEEGG_CREDENTIALS || {};
  var url = cleanUrl(C.supabaseUrl);
  var info = inspectKey(C.anonKey);
  var keySource = info.kind === 'missing' ? 'missing' : 'credentials';

  if (info.kind === 'missing') {
    var mirror = readJSON(MIRROR_KEY);
    if (mirror && mirror.key) {
      var mi = inspectKey(mirror.key);
      if (mi.kind !== 'missing' && mi.kind !== 'unknown') {
        info = mi;
        if (isPlaceholder(url)) url = cleanUrl(mirror.url);
        keySource = 'mirror';
      }
    }
    if (info.kind === 'missing') {
      var legacy = readJSON(LEGACY_KEY);
      if (legacy && legacy.key) {
        var li = inspectKey(legacy.key);
        if (li.kind !== 'missing' && li.kind !== 'unknown') {
          info = li;
          if (isPlaceholder(url)) url = cleanUrl(legacy.url);
          keySource = 'legacy';
        }
      }
    }
  }

  try {
    var qs = new URLSearchParams(window.location.search);
    var qu = cleanUrl(qs.get('sb_url')), qi = inspectKey(qs.get('sb_key'));
    if (qu && qi.kind !== 'missing' && qi.kind !== 'unknown') { url = qu; info = qi; keySource = 'query'; }
  } catch (e) { /* noop */ }

  var urlOk = /^https:\/\/[a-z0-9-]+\.[a-z0-9.-]+/i.test(url) && !isPlaceholder(url);
  var configured = Boolean(urlOk && info.key && !info.issue);
  if (configured) writeJSON(MIRROR_KEY, { url: url, key: info.key });

  var refMatch = url.match(/^https?:\/\/([a-z0-9-]+)\./i);
  var projectRef = refMatch ? refMatch[1] : '';

  window.BATTLEEGG_RUNTIME = {
    supabaseUrl: url,
    anonKey: info.key,
    keySource: keySource,
    keyKind: info.kind,
    keyFormat: info.format,
    keyRole: info.role,
    keyIssue: info.issue || (urlOk ? '' : 'Supabase URL belum valid di js/credentials.js.'),
    projectRef: projectRef,
    botUsername: String(C.botUsername || 'battle_egg_bot').trim().replace(/^@+/, ''),
    appShortName: String(C.appShortName || 'battleegg').trim().replace(/^\/+|\/+$/g, ''),
    features: { telegramPrimary: true, googleLogin: Boolean(C.googleLogin), guestLogin: true },
    build: String(window.BATTLEEGG_BUILD || 'dev'),
    configured: configured,

    evolutionStages: [
      { stage: 1, minCoins: 0, maxCoins: 499, name: 'Telur Utuh' },
      { stage: 2, minCoins: 500, maxCoins: 1499, name: 'Telur Retak' },
      { stage: 3, minCoins: 1500, maxCoins: 3999, name: 'Telur Berkaki Mungil' },
      { stage: 4, minCoins: 4000, maxCoins: 9999, name: 'Anak Dino Bertopi Cangkang' },
      { stage: 5, minCoins: 10000, maxCoins: Infinity, name: 'Raja Telur Bersayap' },
    ],
    betTiers: {
      easy: { id: 'easy', label: '🌱 Pemula', betAmount: 50, botIntervalMs: 2000, botMinStep: 1, botMaxStep: 3, botAttackChance: 0.03 },
      normal: { id: 'normal', label: '⚔️ Menengah', betAmount: 200, botIntervalMs: 1600, botMinStep: 3, botMaxStep: 6, botAttackChance: 0.08 },
      hard: { id: 'hard', label: '👑 Sultan', betAmount: 1000, botIntervalMs: 1200, botMinStep: 5, botMaxStep: 9, botAttackChance: 0.15 },
    },
    eggSkins: {
      classic: { name: 'Classic Cream', shell: '#FFFDF7', accent: '#FF8A65', price: 0 },
      golden_shell: { name: 'Golden Crown Egg', shell: '#FDE047', accent: '#CA8A04', price: 150 },
      cyber_mint: { name: 'Cyber Mint', shell: '#6EE7B7', accent: '#059669', price: 100 },
      sakura_blush: { name: 'Sakura Blush', shell: '#FBCFE8', accent: '#DB2777', price: 120 },
    },
    cosmeticCatalog: [
      { id: 'classic', category: 'egg_skin', name: 'Classic Cream', description: 'Cangkang telur klasik bersih & ikonik.', price_gems: 0 },
      { id: 'golden_shell', category: 'egg_skin', name: 'Golden Crown Egg', description: 'Cangkang emas berkilau untuk para juara.', price_gems: 150 },
      { id: 'cyber_mint', category: 'egg_skin', name: 'Cyber Mint', description: 'Telur neon mint bergaya retro 2000-an.', price_gems: 100 },
      { id: 'sakura_blush', category: 'egg_skin', name: 'Sakura Blush', description: 'Cangkang merah muda lembut dengan aksen bunga.', price_gems: 120 },
      { id: 'classic', category: 'card_back', name: 'Classic Sky', description: 'Punggung kartu biru langit klasik BattleEgg.', price_gems: 0 },
      { id: 'gold', category: 'card_back', name: 'Golden Star', description: 'Desain kartu emas mewah bermotif bintang.', price_gems: 80 },
      { id: 'galaxy', category: 'card_back', name: 'Galaxy Moon', description: 'Pola malam galaksi dengan bulan sabit.', price_gems: 90 },
      { id: 'freeze', category: 'attack_fx', name: 'Ice Freeze', description: 'Membekukan layar lawan selama 2 detik.', price_gems: 0 },
      { id: 'smoke', category: 'attack_fx', name: 'Ink Smoke', description: 'Menutupi papan lawan dengan asap tebal.', price_gems: 100 },
      { id: 'shuffle', category: 'attack_fx', name: 'Cyclone Shuffle', description: 'Mengguncang & mengacak papan lawan.', price_gems: 140 },
      { id: 'egg_shield', category: 'shield', name: '🛡️ Egg Shield', description: 'Melindungi telurmu dari Devolve saat kalah taruhan (1× pakai).', price_gems: 50 },
    ],
  };

  window.BATTLEEGG_SUPABASE_URL = url;
  window.BATTLEEGG_SUPABASE_ANON_KEY = info.key;

  /* ---------- 3) PROBE JARINGAN BERLAPIS ---------- */
  function apiHeaders(bearer) {
    var R = window.BATTLEEGG_RUNTIME;
    var h = { apikey: R.anonKey };
    if (bearer) h.Authorization = 'Bearer ' + bearer;
    else if (R.keyKind === 'legacy-jwt') h.Authorization = 'Bearer ' + R.anonKey;
    return h;
  }
  window.BattleEggHeaders = apiHeaders;

  function timed(u, opts, ms) {
    var t0 = performance.now();
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, ms || 9000);
    return fetch(u, Object.assign({}, opts, ctrl ? { signal: ctrl.signal } : {}))
      .then(function (r) { clearTimeout(timer); return { r: r, ms: Math.round(performance.now() - t0) }; })
      .catch(function (e) { clearTimeout(timer); e.__ms = Math.round(performance.now() - t0); throw e; });
  }

  window.BattleEggNet = {
    probe: function () {
      var R = window.BATTLEEGG_RUNTIME;
      var steps = [];
      var push = function (label, state, detail) { steps.push({ label: label, state: state, detail: detail }); };
      var healthURL = R.supabaseUrl + '/auth/v1/health';
      var flags = { online: false, control: false, reach: false, cors: false, authOK: false, restOK: false };

      push('Browser online', navigator.onLine ? 'ok' : 'bad', navigator.onLine ? 'ya' : 'offline');
      flags.online = Boolean(navigator.onLine);

      push('Format kredensial', R.configured ? 'ok' : 'bad', R.keyIssue || (R.keyFormat + ' · peran ' + R.keyRole));
      push('Library Supabase', window.supabase ? 'ok' : 'bad', window.supabase ? 'termuat' : 'CDN gagal');

      if (!R.configured || !window.supabase) {
        return Promise.resolve({
          ok: false, steps: steps, flags: flags,
          title: 'Konfigurasi belum siap',
          advice: R.keyIssue || 'Isi js/credentials.js dengan Publishable key atau anon JWT.',
        });
      }

      /* Lapis 1: kontrol internet lewat CDN yang sudah terbukti */
      return timed('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/package.json', { cache: 'no-store' }, 8000)
        .then(function (res) {
          flags.control = res.r.ok;
          push('Kontrol internet (CDN)', res.r.ok ? 'ok' : 'warn', (res.r.ok ? 'hidup' : 'HTTP ' + res.r.status) + ' · ' + res.ms + 'ms');
        })
        .catch(function (e) {
          push('Kontrol internet (CDN)', 'bad', 'gagal · ' + (e.__ms || 0) + 'ms');
        })
        /* Lapis 2: no-cors membuktikan domain hidup tanpa urusan CORS */
        .then(function () {
          return timed(healthURL, { mode: 'no-cors', cache: 'no-store' }, 9000)
            .then(function (res) {
              flags.reach = true;
              push('Domain Supabase hidup', 'ok', 'TCP+TLS OK · ' + res.ms + 'ms');
            })
            .catch(function (e) {
              flags.reach = false;
              var aborted = String(e && e.name) === 'AbortError';
              push('Domain Supabase hidup', 'bad', aborted ? 'timeout ' + (e.__ms || 0) + 'ms' : 'tidak resolve/diblokir · ' + (e.__ms || 0) + 'ms');
            });
        })
        /* Lapis 3: CORS + apikey sebenarnya */
        .then(function () {
          if (!flags.reach) return null;
          return timed(healthURL, { headers: { apikey: R.anonKey }, cache: 'no-store' }, 9000)
            .then(function (res) {
              flags.cors = true;
              flags.authOK = res.r.ok;
              push('API Auth + CORS', res.r.ok ? 'ok' : 'bad', (res.r.ok ? 'sehat' : 'HTTP ' + res.r.status) + ' · ' + res.ms + 'ms');
            })
            .catch(function (e) {
              flags.cors = false;
              push('API Auth + CORS', 'bad', 'diblokir CORS/ekstensi · ' + (e.__ms || 0) + 'ms');
            });
        })
        /* Lapis 4: REST + skema */
        .then(function () {
          if (!flags.authOK) return null;
          return timed(R.supabaseUrl + '/rest/v1/profiles?select=id&limit=1', { headers: apiHeaders(), cache: 'no-store' }, 9000)
            .then(function (res) {
              flags.restOK = res.r.ok;
              var st = res.r.ok ? 'ok' : (res.r.status === 404 ? 'bad' : 'warn');
              push('Tabel profiles', st, (res.r.ok ? 'terbaca' : 'HTTP ' + res.r.status) + ' · ' + res.ms + 'ms');
            })
            .catch(function (e) {
              push('Tabel profiles', 'bad', 'gagal · ' + (e.__ms || 0) + 'ms');
            });
        })
        .then(function () {
          var title, advice, ok = false;

          if (!flags.online) {
            title = 'Perangkat sedang offline';
            advice = 'Tidak ada koneksi internet. Sambungkan Wi-Fi/data lalu ulangi diagnosis.';
          } else if (!flags.reach) {
            title = flags.control ? 'Domain Supabase tidak dapat dijangkau' : 'Koneksi internet bermasalah';
            advice = flags.control
              ? 'Internet正常 (CDN hidup) tetapi domain project tidak resolve. Tiga penyebab: (1) project free-tier PAUSED — buka dashboard Supabase, bila ada banner "Project paused" tekan Restore; (2) Brave Shields / ad-block / antivirus memblokir supabase.co — matikan Shields untuk situs ini lalu ulangi; (3) DNS ISP memblokir — coba ganti ke DNS 1.1.1.1 atau pakai jaringan lain. Tekan "Buka URL Supabase" untuk melihat error asli dari browser.'
              : 'CDN maupun Supabase sama-sama gagal. Periksa koneksi, proxy, atau jam sistem perangkat.';
          } else if (!flags.cors) {
            title = 'Permintaan diblokir CORS atau ekstensi';
            advice = 'Domain hidup tetapi browser menolak responsnya. Matikan Brave Shields/ad-block untuk situs ini, pastikan URL di credentials.js memakai https dan tanpa garis miring di akhir, lalu cek Supabase → Authentication → URL Configuration apakah origin situs diizinkan.';
          } else if (!flags.authOK) {
            title = 'Kunci publik ditolak server';
            advice = 'Server sehat tetapi menolak apikey. Salin ulang Publishable key dari Project Settings → API Keys, pastikan milik project yang sama dengan URL.';
          } else if (!flags.restOK) {
            title = 'Skema database belum lengkap';
            advice = 'Server dan kunci sehat, tetapi tabel profiles tidak terbaca. Jalankan supabase/telegram_focus.sql di SQL Editor, lalu periksa GRANT dan Row Level Security.';
          } else {
            ok = true;
            title = 'Server sehat sepenuhnya';
            advice = 'Jaringan, kunci, dan skema semua lolos. Bila login masih gagal, penyebabnya tinggal pengaturan Auth: nyalakan "Allow anonymous sign-ins" di Authentication → Sign In / Providers → User Signups, lalu Save changes.';
          }

          return { ok: ok, steps: steps, flags: flags, title: title, advice: advice, healthURL: healthURL };
        });
    },
  };
})();