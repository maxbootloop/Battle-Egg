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
<title>BattleEgg Portal — Balap Mini-Game & Evolusi Telur</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Fredoka:wght@400;500;600;700&family=Nunito:wght@400;600;700;800;900&family=Noto+Color+Emoji&display=swap" rel="stylesheet">
<script src="https://cdn.tailwindcss.com"></script>
<script>
tailwind.config = {
  theme: { extend: {
    fontFamily: { display: ['Fredoka','Nunito','Noto Color Emoji','sans-serif'], body: ['Nunito','Noto Color Emoji','sans-serif'] },
    borderWidth: { 3: '3px' },
    spacing: { 18: '4.5rem' },
    colors: { ink: '#2D3748', paper: '#FFF6E5' }
  } }
};
</script>
<link rel="stylesheet" href="<?= asset('css/styles.css') ?>">
<link rel="stylesheet" href="<?= asset('css/egg-animations.css') ?>">
<link rel="stylesheet" href="<?= asset('css/game-vfx.css') ?>">
<link rel="stylesheet" href="<?= asset('css/arena-layout.css') ?>">
<link rel="stylesheet" href="<?= asset('css/lobby-social.css') ?>">
<script>window.BATTLEEGG_BUILD = <?= json_encode($build) ?>;window.BATTLEEGG_DATA_VERSION = <?= (int) BATTLEEGG_DATA_VERSION ?>;</script>
<script type="importmap"><?= battleegg_import_map_json() ?></script>
<script src="<?= asset('js/credentials.js') ?>"></script>
<script src="<?= asset('js/boot-config.js') ?>"></script>
<script src="<?= asset('js/boot-guard.js') ?>"></script>
<script src="<?= asset('js/update-guard.js') ?>"></script>
<script src="https://telegram.org/js/telegram-web-app.js"></script>
<script defer src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js"></script>
</head>
<body class="font-body text-slate-800">

<div id="bg-stage" aria-hidden="true">
  <div class="bg-rays"></div>
  <div class="bg-blob bg-blob-a"></div>
  <div class="bg-blob bg-blob-b"></div>
  <div class="bg-dots"></div>
  <span class="bg-float" style="left:6%;top:18%">🪙</span>
  <span class="bg-float" style="right:8%;top:26%;animation-delay:-3s">🃏</span>
  <span class="bg-float" style="left:12%;bottom:14%;animation-delay:-5s">🎈</span>
  <span class="bg-float" style="right:10%;bottom:20%;animation-delay:-7s">💎</span>
</div>
<div id="toast-layer"></div>

<main class="relative z-10 max-w-5xl mx-auto px-3 sm:px-5 pb-12">

  <!-- ================= AUTH ================= -->
  <section id="view-auth" class="min-h-screen flex flex-col items-center justify-center gap-5 py-10 text-center">
    <div class="w-full flex items-center justify-between">
      <span class="chip bg-amber-200">🕹️ GameBang Style Portal</span>
      <button class="btn-sound" aria-label="Toggle suara">🔊</button>
    </div>
    <div class="relative pop-in">
      <div id="auth-deco-a" class="absolute -left-16 top-8 w-12 h-12 egg-anim-idle opacity-80"></div>
      <div id="auth-deco-b" class="absolute -right-16 top-2 w-14 h-14 egg-anim-idle opacity-90" style="animation-delay:-1s"></div>
      <div id="auth-hero-egg" class="w-40 h-40 sm:w-48 sm:h-48 mx-auto"></div>
    </div>
    <h1 class="logo-title text-5xl sm:text-6xl pop-in" style="animation-delay:80ms">BattleEgg!</h1>
    <p class="font-bold text-slate-600 max-w-md text-sm sm:text-base pop-in" style="animation-delay:140ms">
      Balap 5 mini-game seru 2–5 pemain. Buat combo, kirim sabotase, kumpulkan koin, dan evolusikan telurmu jadi Raja Bersayap! 🐉
    </p>
    <div id="auth-platform-badge" class="chip bg-sky-100 pop-in" style="animation-delay:200ms">Mendeteksi platform...</div>

    <div id="auth-connecting" class="cutout-card-sm px-5 py-4 flex items-center gap-3 bg-white">
      <div class="boot-spin" aria-hidden="true"></div>
      <div class="text-left">
        <div class="font-display font-semibold text-base">Menghubungkan ke server…</div>
        <div class="text-[11px] font-bold text-slate-500" data-boot-stage>Menyiapkan tampilan…</div>
      </div>
    </div>

    <div id="auth-ready" class="hidden w-full flex flex-col items-center gap-3">
      <div class="flex flex-col sm:flex-row gap-3 w-full max-w-sm">
        <button id="btn-login-google" class="cutout-btn flex-1 py-3 bg-white text-slate-800 text-base flex items-center justify-center gap-2">
          <svg viewBox="0 0 24 24" class="w-5 h-5"><path fill="#4285F4" d="M23 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.2a5.3 5.3 0 0 1-2.3 3.5v2.9h3.7c2.2-2 3.4-5 3.4-8.6z"/><path fill="#34A853" d="M12 24c3.1 0 5.7-1 7.6-2.8l-3.7-2.9c-1 .7-2.4 1.1-3.9 1.1-3-1.1-5.5-2-6.4-4.7H1.8v3A12 12 0 0 0 12 24z"/><path fill="#FBBC05" d="M5.6 14.7a7.2 7.2 0 0 1 0-4.6v-3H1.8a12 12 0 0 0 0 10.6l3.8-3z"/><path fill="#EA4335" d="M12 4.8c1.7 0 3.2.6 4.4 1.7L19.7 3A12 12 0 0 0 1.8 7l3.8 3c.9-2.7 3.4-4.7 6.4-4.7z"/></svg>
          Masuk dengan Google
        </button>
        <button id="btn-login-guest" class="cutout-btn flex-1 py-3 bg-amber-300 text-slate-900 text-base">🐣 Main sebagai Guest</button>
      </div>
      <p id="auth-status-msg" class="text-xs font-bold text-slate-500 min-h-[1rem]">Pilih cara masuk untuk mulai bermain.</p>
      <div id="auth-server-mount" class="flex justify-center"></div>
    </div>

    <div id="auth-error" class="hidden cutout-card w-full max-w-md p-4 bg-rose-50 text-left space-y-2">
      <div id="auth-error-title" class="font-display font-semibold text-lg text-rose-700">⛔ Server belum terjangkau</div>
      <div id="auth-error-msg" class="text-xs font-bold text-slate-600 break-words"></div>
      <div id="auth-error-advice" class="text-[11px] font-bold text-slate-500 bg-white border-2 border-slate-800 rounded-xl p-2.5"></div>
      <div class="flex gap-2 flex-wrap pt-1">
        <button id="btn-auth-retry" class="cutout-btn flex-1 py-2.5 bg-sky-300 text-sm">🔄 Coba Lagi</button>
        <button id="btn-auth-diagnose" class="cutout-btn flex-1 py-2.5 bg-purple-300 text-sm">🩺 Diagnosis</button>
        <button id="btn-offline-practice" class="cutout-btn flex-1 py-2.5 bg-amber-300 text-sm">🎮 Latihan Offline</button>
      </div>
    </div>

    <div class="flex gap-2 flex-wrap justify-center pop-in" style="animation-delay:320ms">
      <span class="chip">🎈 Balon</span><span class="chip">🔨 Mole</span><span class="chip">🐸 Frog</span><span class="chip">♠️ Blackjack</span><span class="chip">🃏 Poker</span>
    </div>
  </section>

  <!-- ================= LOBBY ================= -->
  <section id="view-lobby" class="hidden">
    <header class="sticky top-0 z-40 -mx-3 sm:-mx-5 px-3 sm:px-5 py-2.5 bg-paper/95 backdrop-blur border-b-3 border-slate-800 flex items-center gap-2 flex-wrap">
      <span class="logo-title text-xl mr-auto">🥚 BattleEgg!</span>
      <span class="chip bg-amber-100">🪙 <span id="lobby-coins">250</span></span>
      <span class="chip bg-purple-100">💎 <span id="lobby-gems">120</span>
        <button id="btn-topup" class="w-5 h-5 rounded-full bg-purple-500 text-white text-xs font-black leading-none border border-slate-800" title="Isi ulang gems">+</button>
      </span>
      <button id="btn-open-shop" class="cutout-btn px-3 py-1.5 bg-amber-300 text-sm">🛍️ Toko</button>
      <button class="btn-sound" aria-label="Toggle suara">🔊</button>
      <button id="btn-logout" class="cutout-btn px-3 py-1.5 bg-white text-sm">Keluar</button>
    </header>

    <div class="cutout-card p-4 mt-4 flex items-center gap-3 sm:gap-4 flex-wrap pop-in">
      <div id="lobby-egg-avatar" class="w-14 h-14 shrink-0 egg-anim-idle"></div>
      <div class="min-w-0 flex-1">
        <div class="flex items-center gap-2 flex-wrap">
          <span id="lobby-username" class="font-display font-semibold text-lg truncate">Player</span>
          <span id="lobby-stage-badge" class="chip bg-amber-300">Stage 1</span>
          <span id="lobby-shield-badge" class="chip bg-sky-200 hidden">🛡️ Shield Aktif</span>
          <span id="lobby-offline-badge" class="chip bg-orange-200 hidden">🎮 Latihan Offline</span>
        </div>
        <div id="lobby-stage-name" class="text-xs font-extrabold text-slate-500">Telur Utuh</div>
        <div class="mt-1.5 h-4 bg-white border-2 border-slate-800 rounded-full overflow-hidden">
          <div id="lobby-exp-bar" class="h-full bg-gradient-to-r from-amber-300 via-yellow-300 to-amber-400 transition-all duration-500" style="width:50%"></div>
        </div>
        <div id="lobby-coins-bar-text" class="text-[10px] font-extrabold text-slate-500 mt-0.5">250 / 500 🪙</div>
      </div>
      <button id="btn-claim-coins" class="cutout-btn px-3 py-2 bg-emerald-300 text-xs hidden">🎁 Klaim Bantuan (+100 Koin)</button>
    </div>

    <!-- Social lobby: online + list minimize + chat -->
    <div id="lobby-social" class="cutout-card mt-4">
      <div class="ls-head">
        <span class="ls-dot off"></span>
        <span class="ls-title">Lobby</span>
        <span class="ls-count"><span id="online-count">—</span> online</span>
        <button id="btn-social-toggle" class="ls-toggle" aria-label="Minimize lobby">▾</button>
      </div>
      <div class="ls-body">
        <div id="online-list" class="ls-online"></div>
        <div class="ls-chat">
          <div id="chat-log" class="ls-chat-log"></div>
          <form id="chat-form" class="ls-form">
            <input id="chat-input" class="ls-input" maxlength="120" placeholder="Tulis pesan ke lobby…" autocomplete="off">
            <button type="submit" class="ls-send">Kirim</button>
          </form>
        </div>
        <div class="ls-hint">Chat sopan ya 🙂 Pesan terlihat oleh semua pemain di lobby.</div>
      </div>
    </div>

    <h2 class="font-display font-semibold text-xl mt-6 mb-2">🎮 Pilih Arena Pertandingan</h2>
    <div class="flex gap-2 mb-3 flex-wrap">
      <button class="mode-toggle-btn bg-amber-300 text-sm" data-mode="ffa">FFA (2-5)</button>
      <button class="mode-toggle-btn text-slate-600 text-sm" data-mode="2v2">Tim 2 vs 2 (Merah vs Biru)</button>
    </div>
    <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
      <button class="game-select-card ring-4 ring-amber-400 pop-in" data-game="balloon" style="animation-delay:0ms">
        <div class="text-4xl">🎈</div><div class="font-display font-semibold mt-1">Balon</div>
        <div class="text-[11px] font-bold text-slate-500 leading-tight mt-0.5">Pecahkan warna target!</div>
        <div class="chip mt-2 !text-[9px] bg-rose-100">Combo 5 = Serang</div>
      </button>
      <button class="game-select-card pop-in" data-game="mole" style="animation-delay:60ms">
        <div class="text-4xl">🔨</div><div class="font-display font-semibold mt-1">Mole</div>
        <div class="text-[11px] font-bold text-slate-500 leading-tight mt-0.5">Pukul tikus & hindari landak!</div>
        <div class="chip mt-2 !text-[9px] bg-amber-100">Combo 4 = Serang</div>
      </button>
      <button class="game-select-card pop-in" data-game="frog" style="animation-delay:120ms">
        <div class="text-4xl">🐸</div><div class="font-display font-semibold mt-1">Frog</div>
        <div class="text-[11px] font-bold text-slate-500 leading-tight mt-0.5">Lompat teratai ke finis!</div>
        <div class="chip mt-2 !text-[9px] bg-emerald-100">Combo 5 = Serang</div>
      </button>
      <button class="game-select-card pop-in" data-game="blackjack" style="animation-delay:180ms">
        <div class="text-4xl">♠️</div><div class="font-display font-semibold mt-1">Blackjack</div>
        <div class="text-[11px] font-bold text-slate-500 leading-tight mt-0.5">Kalahkan Dealer ke 100%!</div>
        <div class="chip mt-2 !text-[9px] bg-sky-100">3 Menang = Serang</div>
      </button>
      <button class="game-select-card pop-in" data-game="poker" style="animation-delay:240ms">
        <div class="text-4xl">🃏</div><div class="font-display font-semibold mt-1">Poker</div>
        <div class="text-[11px] font-bold text-slate-500 leading-tight mt-0.5">Hold & Draw 5 kartu!</div>
        <div class="chip mt-2 !text-[9px] bg-purple-100">2 Kuat = Serang</div>
      </button>
    </div>

    <h3 class="font-display font-semibold text-lg mt-5 mb-1">Stake Meja</h3>
    <p class="text-[11px] font-bold text-slate-500 mb-2">Stake dipilih host saat START / Buat Room. Pemain yang gabung mengikuti stake meja tersebut.</p>
    <div class="grid grid-cols-3 gap-3">
      <button class="bet-tier-btn ring-4 ring-amber-400" data-tier="easy">
        <div class="text-2xl">🌱</div><div class="font-display font-semibold">50 Koin</div>
        <div class="text-[10px] text-slate-500">Pemula (Easy)</div>
      </button>
      <button class="bet-tier-btn" data-tier="normal">
        <div class="text-2xl">⚔️</div><div class="font-display font-semibold">200 Koin</div>
        <div class="text-[10px] text-slate-500">Menengah (Normal)</div>
      </button>
      <button class="bet-tier-btn" data-tier="hard">
        <div class="text-2xl">👑</div><div class="font-display font-semibold">1.000 Koin</div>
        <div class="text-[10px] text-slate-500">Sultan (Hard)</div>
      </button>
    </div>

    <button id="btn-start-match" class="cutout-btn w-full py-4 mt-4 bg-emerald-400 text-white text-lg">▶ START — Cari Lawan</button>
    <p class="text-[10px] font-bold text-slate-500 mt-1 text-center">START mencarikan pemain random semode & sestake. Bila kurang, bot mengisi meja otomatis.</p>
    <div class="flex gap-2 mt-3 flex-wrap">
      <button id="btn-quick-play" class="cutout-btn px-4 py-2.5 bg-white text-sm">🤖 Latihan Bot</button>
      <button id="btn-create-room" class="cutout-btn px-4 py-2.5 bg-sky-400 text-white text-sm">➕ Buat Room</button>
      <input id="input-room-code" maxlength="4" placeholder="KODE" class="w-24 px-3 py-2 border-3 border-slate-800 rounded-xl font-display font-semibold text-center uppercase tracking-widest bg-white focus:outline-none focus:ring-4 focus:ring-amber-300">
      <button id="btn-join-room" class="cutout-btn px-4 py-2.5 bg-white text-sm">Gabung</button>
    </div>

    <div id="room-waiting-panel" class="cutout-card p-4 mt-4 hidden">
      <div class="flex items-center gap-2 flex-wrap">
        <span class="font-display font-semibold text-lg">Ruang Tunggu</span>
        <span id="waiting-room-code" class="chip bg-amber-300 text-base tracking-widest">-----</span>
        <span id="waiting-stake" class="chip">🪙 Meja 50</span>
        <span id="match-countdown" class="chip hidden">⏳ Mulai dalam 8s</span>
        <button id="btn-copy-invite" class="cutout-btn px-3 py-1.5 bg-white text-xs ml-auto">🔗 Salin Link</button>
      </div>
      <div id="waiting-players-list" class="mt-3 space-y-2"></div>
      <div class="flex gap-2 mt-3 flex-wrap">
        <button id="btn-toggle-ready" class="cutout-btn px-4 py-2 bg-emerald-300 text-sm">✓ Siap</button>
        <button id="btn-start-room" class="cutout-btn px-4 py-2 bg-amber-400 text-sm hidden">Start Game!</button>
        <button id="btn-fill-bots" class="cutout-btn px-4 py-2 bg-purple-300 text-sm hidden">🤖 Isi Bot & Mulai</button>
        <button id="btn-leave-room" class="cutout-btn px-4 py-2 bg-rose-300 text-sm ml-auto">Batal</button>
      </div>
    </div>

    <div id="evolution-guide-panel" class="cutout-card p-4 mt-5">
      <h3 class="font-display font-semibold text-lg mb-3">🥚 Kurva Koin Evolusi (Evolve / Devolve)</h3>
      <div id="evolution-guide-stages" class="grid grid-cols-5 gap-2"></div>
      <p class="text-[11px] font-bold text-slate-500 mt-3 bg-sky-50 border-2 border-slate-800 rounded-xl p-2.5">
        🛡️ <b>Egg Shield:</b> Beli pelindung di Toko (50 💎) agar telurmu tidak turun stage saat kalah taruhan! Koin di bawah 50? Klaim bantuan +100 koin gratis.
      </p>
    </div>

    <footer class="mt-6 flex gap-3 justify-center text-xs font-extrabold text-slate-500 flex-wrap">
      <a href="preview-eggs.html" class="chip hover:bg-amber-100">🧪 Preview Telur</a>
      <a href="preview-cards-vfx.html" class="chip hover:bg-amber-100">🃏 Preview Kartu & VFX</a>
    </footer>
  </section>

  <!-- ================= ARENA (satu layar) ================= -->
  <section id="view-arena" class="hidden">
    <div class="arena-shell">
      <div class="arena-topbar cutout-card-sm bg-white">
        <button id="btn-arena-exit" class="cutout-btn px-3 py-1.5 bg-rose-300 text-xs">← Keluar</button>
        <span id="arena-game-title" class="font-display font-semibold text-base sm:text-lg truncate">Battle</span>
        <span id="arena-seed-badge" class="chip bg-amber-100 ml-auto">Bet: 50 🪙</span>
        <span id="arena-timer-badge" class="chip bg-white">⏱️ 03:00</span>
        <span id="arena-combo-badge" class="chip bg-purple-100">Combo: 0/5</span>
        <button class="btn-sound" aria-label="Toggle suara">🔊</button>
      </div>

      <div id="race-track" class="race-track race-compact">
        <div class="race-start"></div>
        <div class="finish-flag"></div>
        <div id="race-runners-layer" class="absolute inset-0"></div>
      </div>

      <div class="arena-body">
        <div id="arena-main-card" class="cutout-card arena-board-card">
          <div id="arena-board-container"></div>
        </div>
        <aside class="arena-side">
          <h3 class="arena-side-title font-display font-semibold">⚔️ Pemain Lain</h3>
          <div id="arena-opponents-strip"></div>
        </aside>
      </div>
    </div>
  </section>
</main>

<!-- ================= MODAL TOKO ================= -->
<div id="modal-shop" class="modal-backdrop hidden">
  <div class="cutout-card modal-pop w-full max-w-2xl p-4 sm:p-5">
    <div class="flex items-center gap-2 flex-wrap">
      <h2 class="font-display font-semibold text-xl mr-auto">🛍️ Toko Kosmetik BattleEgg</h2>
      <span class="chip bg-purple-100">💎 <span id="shop-gems">0</span></span>
      <button id="btn-shop-topup" class="cutout-btn px-3 py-1.5 bg-purple-400 text-white text-xs">+ Isi Gems</button>
      <button id="btn-close-shop" class="cutout-btn w-9 h-9 bg-rose-300 text-sm">✕</button>
    </div>
    <div class="flex gap-2 mt-3 flex-wrap">
      <button class="shop-tab active" data-cat="egg_skin">🥚 Skin Telur</button>
      <button class="shop-tab" data-cat="card_back">🃏 Card Back</button>
      <button class="shop-tab" data-cat="attack_fx">⚡ Efek Serangan</button>
      <button class="shop-tab" data-cat="shield">🛡️ Pelindung</button>
    </div>
    <div id="shop-grid" class="grid sm:grid-cols-2 gap-3 mt-3 max-h-[55vh] overflow-y-auto pr-1"></div>
  </div>
</div>

<!-- ================= MODAL TOPUP ================= -->
<div id="modal-topup" class="modal-backdrop hidden">
  <div class="cutout-card modal-pop w-full max-w-sm p-5 text-center space-y-3">
    <div class="flex items-center justify-between">
      <h2 class="font-display font-semibold text-lg">💎 Isi Ulang Gems</h2>
      <button id="btn-close-topup" class="cutout-btn w-9 h-9 bg-rose-300 text-sm">✕</button>
    </div>
    <p class="text-xs font-bold text-slate-500">Saldo saat ini: <span id="topup-gems" class="text-purple-600">0</span> 💎</p>
    <button class="topup-pack cutout-btn w-full py-3 bg-purple-100 text-slate-800" data-gems="100">
      <div class="font-display font-semibold text-base">💎 100 Gems</div>
      <div class="text-[11px] font-bold text-slate-500">Rp 15.000 / 50 ⭐</div>
    </button>
    <button class="topup-pack cutout-btn w-full py-3 bg-amber-100 text-slate-800" data-gems="400">
      <div class="font-display font-semibold text-base">💎 350 Gems <span class="text-emerald-600">(Bonus +50)</span></div>
      <div class="text-[11px] font-bold text-slate-500">Rp 45.000 / 150 ⭐</div>
    </button>
    <p class="text-[10px] font-bold text-slate-400 leading-snug">Mode demo: gems langsung ditambahkan lokal. Pembayaran Telegram Stars aktif setelah backend invoice dipasang.</p>
  </div>
</div>

<!-- ================= MODAL HASIL ================= -->
<div id="modal-result" class="modal-backdrop hidden">
  <div class="cutout-card modal-pop w-full max-w-md p-5 text-center space-y-3">
    <h2 id="result-title" class="font-display font-semibold text-2xl">🏆 Menang!</h2>
    <p id="result-subtitle" class="text-xs font-bold text-slate-500"></p>
    <div id="result-egg-preview" class="w-28 h-28 mx-auto egg-anim-win"></div>
    <div class="grid grid-cols-2 gap-2">
      <div class="cutout-card-sm p-2.5 bg-amber-50">
        <div class="text-[10px] font-extrabold text-slate-500 uppercase">Hasil Taruhan Koin</div>
        <div id="result-coins" class="font-extrabold text-lg text-emerald-600">+50 🪙</div>
      </div>
      <div class="cutout-card-sm p-2.5 bg-purple-50">
        <div class="text-[10px] font-extrabold text-slate-500 uppercase">Diamond Didapat</div>
        <div id="result-gems" class="font-extrabold text-lg text-purple-600">+15 💎</div>
      </div>
    </div>
    <div id="result-evolved-banner" class="hidden"></div>
    <div id="result-podium-list" class="space-y-1 max-h-32 overflow-y-auto"></div>
    <div class="flex gap-2 pt-1">
      <button id="btn-result-lobby" class="cutout-btn flex-1 py-3 bg-white text-sm">Kembali ke Lobi</button>
      <button id="btn-result-replay" class="cutout-btn flex-1 py-3 bg-amber-300 text-sm">Main Lagi</button>
    </div>
  </div>
</div>

<!-- ================= MODAL EVOLUSI ================= -->
<div id="modal-evolution" class="modal-backdrop hidden">
  <div id="evolution-modal-card" class="cutout-card modal-pop w-full max-w-sm p-6 text-center space-y-4 bg-amber-100">
    <span id="evolution-modal-badge" class="chip bg-white">✨ Evolution!</span>
    <h2 id="evolution-modal-heading" class="font-display font-semibold text-2xl">EVOLUSI TELUR!</h2>
    <div id="evolution-anim-stage" class="w-32 h-32 mx-auto"></div>
    <p id="evolution-stage-label" class="text-xs font-extrabold text-slate-600"></p>
    <button id="btn-close-evolution" class="cutout-btn w-full py-3 bg-amber-300 text-base">Lanjutkan</button>
  </div>
</div>

</body>
</html>