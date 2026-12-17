// ============================================================================
// BattleEgg Portal - Panel Koneksi Server: isi kredensial, uji, simpan, pulihkan
// ============================================================================
import {
  getSupabaseConfig, setSupabaseConfig, clearSupabaseConfig, validateConfig, isSupabaseConfigured,
} from './config.js';
import { getCurrentProfile } from './auth.js';

let modal = null;
let badge = null;
let authBadge = null;
let busy = false;

function ensureStyles() {
  if (document.querySelector('link[data-connection-css]')) return;
  const l = document.createElement('link');
  l.rel = 'stylesheet'; l.href = 'css/connection.css'; l.dataset.connectionCss = '1';
  document.head.appendChild(l);
}

export function notify(msg, tone = '') {
  let layer = document.getElementById('cn-toast-layer');
  if (!layer) {
    layer = document.createElement('div');
    layer.id = 'cn-toast-layer';
    document.body.appendChild(layer);
  }
  while (layer.children.length >= 4) layer.firstChild.remove();
  const el = document.createElement('div');
  el.className = `cn-toast ${tone}`;
  el.innerHTML = msg;
  layer.appendChild(el);
  setTimeout(() => el.remove(), 2800);
}

export function isServerProfile() {
  const p = getCurrentProfile();
  return Boolean(p && !String(p.id).startsWith('local-') && isSupabaseConfigured());
}

export function refreshConnectionBadge() {
  const online = isServerProfile();
  const cfg = getSupabaseConfig();
  const label = online ? 'Server Online' : cfg.configured ? 'Server (profil lokal)' : 'Mode Demo';
  for (const b of [badge, authBadge]) {
    if (!b) continue;
    b.classList.toggle('online', online);
    b.classList.toggle('demo', !online);
    b.innerHTML = `<span class="cn-dot"></span>${label}`;
    b.title = online ? 'Terhubung ke Supabase — klik untuk kelola' : 'Belum terhubung — klik untuk atur koneksi';
  }
  const status = modal?.querySelector('[data-status]');
  if (status) {
    status.className = `cn-status ${online ? 'online' : 'demo'}`;
    status.innerHTML = `<span class="cn-dot"></span><div><div>${online ? '🟢 Terhubung sebagai pemain server' : cfg.configured ? '🟡 Kredensial ada, tapi profil masih lokal' : '🟡 Mode Demo Lokal — room hanya lintas-tab di browser ini'}</div><small>${cfg.configured ? cfg.url : 'Belum ada server. Isi kredensial untuk multiplayer lintas perangkat.'}</small></div>`;
  }
}

const DIAG_STEPS = [
  { id: 'lib', label: 'Library Supabase', run: async () => {
      if (!window.supabase) throw new Error('Script CDN belum termuat');
      return 'supabase-js siap';
    } },
  { id: 'rest', label: 'REST API', run: async (url, key) => {
      const r = await fetch(`${url}/rest/v1/`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return 'Server merespons';
    } },
  { id: 'profiles', label: 'Tabel profiles', run: async (url, key) => {
      const r = await fetch(`${url}/rest/v1/profiles?select=id&limit=1`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
      if (!r.ok) throw new Error(r.status === 404 ? 'Tabel belum ada' : `HTTP ${r.status}`);
      return 'Siap dipakai';
    } },
  { id: 'rooms', label: 'Tabel rooms', run: async (url, key) => {
      const r = await fetch(`${url}/rest/v1/rooms?select=code&limit=1`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
      if (!r.ok) throw new Error(r.status === 404 ? 'Tabel belum ada' : `HTTP ${r.status}`);
      return 'Siap dipakai';
    } },
  { id: 'cosmetics', label: 'Katalog kosmetik', run: async (url, key) => {
      const r = await fetch(`${url}/rest/v1/cosmetic_items?select=id&limit=20`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
      if (!r.ok) throw new Error(r.status === 404 ? 'Tabel belum ada' : `HTTP ${r.status}`);
      const rows = await r.json();
      if (!rows.length) return { warn: true, message: 'Kosong — jalankan SQL' };
      return `${rows.length} item terisi`;
    } },
  { id: 'auth', label: 'Auth (guest/Google)', run: async (url, key) => {
      const r = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const s = await r.json();
      const google = s?.external?.google ? 'Google ✓' : 'Google ✗';
      return `${google} · signup ${s?.disable_signup ? 'off' : 'on'}`;
    } },
];

function buildUI() {
  if (modal) return;
  modal = document.createElement('div');
  modal.id = 'modal-connection';
  modal.className = 'cn-backdrop hidden';
  modal.innerHTML = `
    <div class="cn-card" role="dialog" aria-modal="true" aria-label="Koneksi Server">
      <div class="cn-head">
        <div class="cn-icon">📡</div>
        <div>
          <div class="cn-title">Koneksi Server</div>
          <div class="cn-sub">Hubungkan Supabase untuk multiplayer lintas perangkat</div>
        </div>
        <button class="cn-x" data-close aria-label="Tutup">✕</button>
      </div>

      <div class="cn-status demo" data-status></div>

      <div class="cn-field">
        <div class="cn-label">Supabase Project URL</div>
        <div class="cn-inputwrap"><input class="cn-input" data-url type="url" spellcheck="false" placeholder="https://abcdefgh.supabase.co"></div>
        <div class="cn-err" data-err-url></div>
      </div>
      <div class="cn-field">
        <div class="cn-label">Anon Public Key</div>
        <div class="cn-inputwrap">
          <input class="cn-input" data-key type="password" spellcheck="false" placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6...">
          <button class="cn-eye" data-eye title="Tampilkan / sembunyikan">👁️</button>
        </div>
        <div class="cn-err" data-err-key></div>
      </div>

      <div class="cn-actions">
        <button class="cn-btn cn-test" data-test>🔍 Tes Koneksi</button>
        <button class="cn-btn cn-save" data-save>💾 Simpan &amp; Hubungkan</button>
        <button class="cn-btn cn-demo" data-demo>🎮 Mode Demo</button>
      </div>

      <div class="cn-diag">
        <div class="cn-diag-head">Diagnostik</div>
        <div data-diag>${DIAG_STEPS.map((s) => `<div class="cn-row" data-row="${s.id}"><span class="cn-ico">•</span><b>${s.label}</b><span data-msg>belum diuji</span></div>`).join('')}</div>
      </div>

      <div class="cn-guide">
        <h4>3 langkah mengaktifkan server</h4>
        <div class="cn-step"><span class="cn-num">1</span><span>Buat project gratis di supabase.com, lalu buka <b>Project Settings → API</b>.</span></div>
        <div class="cn-step"><span class="cn-num">2</span><span>Salin <b>Project URL</b> dan <b>anon public key</b> ke kolom di atas.</span></div>
        <div class="cn-step"><span class="cn-num">3</span><span>Buka <b>SQL Editor</b>, jalankan skema BattleEgg (tombol di bawah), lalu tekan Simpan &amp; Hubungkan.</span></div>
        <div class="cn-guide-actions">
          <button class="cn-mini" data-copy-sql>📋 Salin SQL Skema</button>
          <a class="cn-mini" href="https://supabase.com/dashboard" target="_blank" rel="noopener">↗ Buka Dashboard</a>
          <button class="cn-mini" data-local-help>🧪 Cara tes tanpa server</button>
        </div>
      </div>

      <p class="cn-note">Anon key memang publik dan aman dipakai di browser selama Row Level Security aktif — skema BattleEgg sudah memasang policy <b>hanya pemilik data</b> yang bisa mengubah profilnya. Kredensial disimpan di perangkat ini saja.</p>
    </div>`;
  document.body.appendChild(modal);

  const urlInput = modal.querySelector('[data-url]');
  const keyInput = modal.querySelector('[data-key]');
  const cfg = getSupabaseConfig();
  if (cfg.configured) { urlInput.value = cfg.url; keyInput.value = cfg.key; }

  modal.addEventListener('click', (e) => { if (e.target === modal) closeConnectionPanel(); });
  modal.querySelector('[data-close]').addEventListener('click', closeConnectionPanel);
  modal.querySelector('[data-eye]').addEventListener('click', () => {
    keyInput.type = keyInput.type === 'password' ? 'text' : 'password';
  });
  modal.querySelector('[data-test]').addEventListener('click', () => runDiagnostics(urlInput.value, keyInput.value));
  modal.querySelector('[data-save]').addEventListener('click', () => save(urlInput.value, keyInput.value));
  modal.querySelector('[data-demo]').addEventListener('click', () => {
    clearSupabaseConfig();
    notify('🎮 Mode Demo aktif — memuat ulang…', 'gold');
    setTimeout(() => window.location.reload(), 800);
  });
  modal.querySelector('[data-copy-sql]').addEventListener('click', copySchema);
  modal.querySelector('[data-local-help]').addEventListener('click', () => {
    notify('Buat Room → salin link undangan → buka di tab lain. Pemain, progres, dan serangan tersinkron.', 'gold');
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !modal.classList.contains('hidden')) closeConnectionPanel(); });
}

function setRow(id, state, message) {
  const row = modal.querySelector(`[data-row="${id}"]`);
  if (!row) return;
  row.className = `cn-row ${state}`;
  row.querySelector('.cn-ico').textContent = state === 'ok' ? '✓' : state === 'fail' ? '✕' : state === 'warn' ? '!' : '•';
  row.querySelector('[data-msg]').textContent = message;
}

async function runDiagnostics(rawUrl, rawKey) {
  if (busy) return;
  const v = validateConfig(rawUrl, rawKey);
  modal.querySelector('[data-err-url]').textContent = '';
  modal.querySelector('[data-err-key]').textContent = '';
  if (!v.ok) {
    modal.querySelector(`[data-err-${v.field}]`).textContent = v.message;
    modal.querySelector(`[data-${v.field === 'url' ? 'url' : 'key'}]`).classList.add('bad');
    notify('⚠️ ' + v.message, 'bad');
    return;
  }
  modal.querySelectorAll('.cn-input').forEach((i) => i.classList.remove('bad'));
  busy = true;
  const btn = modal.querySelector('[data-test]');
  btn.disabled = true; btn.textContent = '⏳ Menguji…';
  let failed = 0;
  for (const step of DIAG_STEPS) {
    setRow(step.id, 'run', 'menghubungkan…');
    try {
      const res = await step.run(v.url, v.key);
      if (res && typeof res === 'object' && res.warn) { setRow(step.id, 'warn', res.message); failed += 1; }
      else setRow(step.id, 'ok', String(res));
    } catch (err) {
      failed += 1;
      setRow(step.id, 'fail', err.message === 'Failed to fetch' ? 'Gagal terhubung / CORS' : err.message);
    }
  }
  btn.disabled = false; btn.textContent = '🔍 Tes Koneksi';
  busy = false;
  notify(failed === 0 ? '✅ Semua pemeriksaan lolos — siap disimpan!' : `⚠️ ${failed} pemeriksaan bermasalah`, failed === 0 ? 'good' : 'bad');
}

async function save(rawUrl, rawKey) {
  const res = setSupabaseConfig(rawUrl, rawKey);
  if (!res.ok) {
    modal.querySelector(`[data-err-${res.field}]`).textContent = res.message;
    notify('⚠️ ' + res.message, 'bad');
    return;
  }
  notify('💾 Tersimpan — menghubungkan ulang…', 'good');
  const btn = modal.querySelector('[data-save]');
  btn.disabled = true; btn.textContent = '🔄 Memuat ulang…';
  setTimeout(() => window.location.reload(), 900);
}

async function copySchema() {
  try {
    const r = await fetch('supabase/battleegg_schema.sql');
    if (!r.ok) throw new Error('berkas tidak ditemukan');
    const sql = await r.text();
    await navigator.clipboard.writeText(sql);
    notify('📋 SQL skema disalin — tempel di Supabase SQL Editor', 'good');
  } catch {
    window.open('supabase/battleegg_schema.sql', '_blank');
    notify('📄 SQL dibuka di tab baru (salin manual)', 'gold');
  }
}

export function openConnectionPanel() {
  buildUI();
  const cfg = getSupabaseConfig();
  if (cfg.configured) {
    modal.querySelector('[data-url]').value = cfg.url;
    modal.querySelector('[data-key]').value = cfg.key;
  }
  refreshConnectionBadge();
  modal.classList.remove('hidden');
}
export function closeConnectionPanel() { modal?.classList.add('hidden'); }

export function initConnection() {
  ensureStyles();
  buildUI();
  const header = document.querySelector('#view-lobby header');
  if (header && !badge) {
    badge = document.createElement('button');
    badge.type = 'button';
    badge.id = 'btn-connection';
    badge.className = 'cn-badge demo';
    badge.addEventListener('click', openConnectionPanel);
    header.insertBefore(badge, document.getElementById('btn-logout') || null);
  }
  const authBadgeHost = document.getElementById('auth-platform-badge');
  if (authBadgeHost && !authBadge) {
    authBadge = document.createElement('button');
    authBadge.type = 'button';
    authBadge.className = 'cn-badge demo';
    authBadge.style.marginTop = '6px';
    authBadge.addEventListener('click', openConnectionPanel);
    authBadgeHost.insertAdjacentElement('afterend', authBadge);
  }
  refreshConnectionBadge();
  setInterval(refreshConnectionBadge, 5000);
}