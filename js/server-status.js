// ============================================================================
// BattleEgg Portal - Indikator & Diagnosis Server (baca-saja, tanpa pengalih mode)
// ============================================================================
import {
  getCurrentProfile, getServerState, getServerError, getServerAdvice, getServerTitle,
  isServerProfile, isOfflinePractice, retryConnection, startOfflinePractice,
} from './auth.js';
import { isTelegram, haptic } from './telegram.js';

const R = () => (typeof window !== 'undefined' && window.BATTLEEGG_RUNTIME) || {};
let panel = null;
let probing = false;
let probeResult = null;
const chips = [];

const CSS = `
.ss-chip{display:inline-flex;align-items:center;gap:.35rem;font:800 11px 'Nunito',system-ui,sans-serif;
  border:2px solid #2D3748;border-radius:999px;padding:.28rem .7rem;cursor:pointer;color:#2D3748;
  background:#FFFDF7;box-shadow:2px 2px 0 rgba(45,55,72,.8);white-space:nowrap;transition:transform .08s,filter .15s}
.ss-chip:hover{filter:brightness(1.05)}
.ss-chip:active{transform:translateY(2px);box-shadow:none}
.ss-chip .ss-dot{width:8px;height:8px;border-radius:50%;background:#A0AEC0;flex:none}
.ss-chip.online{background:#C6F6D5}
.ss-chip.online .ss-dot{background:#2F855A;animation:ssPulse 2.4s ease-out infinite}
.ss-chip.connecting{background:#BEE3F8}
.ss-chip.connecting .ss-dot{background:#2B6CB0;animation:ssPulse 1.1s ease-out infinite}
.ss-chip.error{background:#FED7D7}
.ss-chip.error .ss-dot{background:#C53030}
.ss-chip.offline{background:#FED7AA}
.ss-chip.offline .ss-dot{background:#C05621}
@keyframes ssPulse{0%{box-shadow:0 0 0 0 rgba(47,133,90,.5)}70%{box-shadow:0 0 0 7px rgba(47,133,90,0)}100%{box-shadow:0 0 0 0 rgba(47,133,90,0)}}
.ss-backdrop{position:fixed;inset:0;z-index:125;background:rgba(45,55,72,.62);backdrop-filter:blur(4px);
  display:flex;align-items:center;justify-content:center;padding:1rem}
.ss-backdrop[hidden]{display:none}
.ss-card{width:100%;max-width:500px;max-height:92vh;display:flex;flex-direction:column;background:#FFFDF7;
  border:3px solid #2D3748;border-radius:1.25rem;box-shadow:6px 6px 0 rgba(45,55,72,.9);overflow:hidden;
  animation:ssPop .28s cubic-bezier(.34,1.56,.64,1)}
@keyframes ssPop{from{transform:scale(.88) translateY(14px);opacity:0}to{transform:scale(1) translateY(0);opacity:1}}
.ss-head{display:flex;align-items:center;gap:.65rem;padding:.9rem 1rem .6rem}
.ss-ico{width:40px;height:40px;flex:none;border:3px solid #2D3748;border-radius:13px;display:flex;align-items:center;
  justify-content:center;font-size:19px;background:linear-gradient(150deg,#9AE6B4,#48BB78);box-shadow:0 3px 0 #2D3748}
.ss-title{font:600 18px 'Fredoka','Nunito',sans-serif;color:#2D3748;line-height:1.15}
.ss-sub{font:700 10px 'Nunito',sans-serif;color:#718096;margin-top:2px}
.ss-x{margin-left:auto;width:32px;height:32px;flex:none;border:3px solid #2D3748;border-radius:11px;background:#FEB2B2;
  font-weight:800;cursor:pointer;color:#2D3748;box-shadow:0 3px 0 #2D3748}
.ss-x:active{transform:translateY(3px);box-shadow:none}
.ss-body{padding:0 1rem 1rem;overflow-y:auto;scrollbar-width:thin;scrollbar-color:#F6AD55 #FFE9C7}
.ss-body::-webkit-scrollbar{width:11px}
.ss-body::-webkit-scrollbar-track{background:#FFE9C7;border-radius:99px}
.ss-body::-webkit-scrollbar-thumb{background:linear-gradient(180deg,#F6E05E,#F6AD55);border:3px solid #FFE9C7;border-radius:99px}
.ss-body::-webkit-scrollbar-thumb:hover{background:#DD6B20}
.ss-verdict{display:flex;gap:.55rem;align-items:flex-start;border:3px solid #2D3748;border-radius:14px;padding:.6rem .7rem;
  background:#FEFCBF;box-shadow:0 3px 0 rgba(45,55,72,.85)}
.ss-verdict.ok{background:#C6F6D5}
.ss-verdict.bad{background:#FED7D7}
.ss-verdict.warn{background:#FED7AA}
.ss-verdict b{display:block;font:600 14px 'Fredoka','Nunito',sans-serif;color:#2D3748}
.ss-verdict small{display:block;font:700 10px 'Nunito',sans-serif;color:#4A5568;line-height:1.55;margin-top:3px}
.ss-row{display:flex;align-items:center;gap:.55rem;padding:.45rem .7rem;border:2px solid #2D3748;border-radius:12px;
  background:#fff;font:700 11px 'Nunito',sans-serif;color:#2D3748;margin-top:.4rem}
.ss-row b{font-weight:800}
.ss-row span{margin-left:auto;color:#718096;text-align:right;max-width:56%;word-break:break-word}
.ss-row.ok span{color:#276749}
.ss-row.bad span{color:#9B2C2C}
.ss-row.warn span{color:#975A16}
.ss-sect{font:800 10px 'Nunito',sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#4A5568;margin:.75rem 0 .1rem}
.ss-probe{border:2px solid #2D3748;border-radius:12px;background:#fff;overflow:hidden}
.ss-step{display:flex;align-items:center;gap:.5rem;padding:.42rem .65rem;border-bottom:1px dashed rgba(45,55,72,.18);font:700 11px 'Nunito',sans-serif}
.ss-step:last-child{border-bottom:0}
.ss-sico{width:19px;height:19px;flex:none;border-radius:50%;border:2px solid #2D3748;display:flex;align-items:center;
  justify-content:center;font-size:10px;background:#EDF2F7}
.ss-step.ok .ss-sico{background:#9AE6B4}
.ss-step.bad .ss-sico{background:#FEB2B2}
.ss-step.warn .ss-sico{background:#FBD38D}
.ss-step.run .ss-sico{background:#BEE3F8;animation:ssSpin .8s linear infinite}
@keyframes ssSpin{to{transform:rotate(360deg)}}
.ss-step b{font-weight:800}
.ss-step span{margin-left:auto;color:#718096;font-weight:800;text-align:right;max-width:50%;font-size:10px}
.ss-note{font:700 10px 'Nunito',sans-serif;color:#4A5568;line-height:1.55;background:#FFF6E5;
  border:2px dashed rgba(45,55,72,.4);border-radius:12px;padding:.6rem;margin-top:.6rem}
.ss-note b{color:#2D3748}
.ss-actions{display:flex;gap:.45rem;margin-top:.7rem;flex-wrap:wrap}
.ss-btn{flex:1;min-width:118px;font:600 13px 'Fredoka','Nunito',sans-serif;border:3px solid #2D3748;border-radius:13px;
  padding:.55rem .6rem;cursor:pointer;color:#2D3748;box-shadow:0 4px 0 #2D3748;transition:transform .08s,filter .15s}
.ss-btn:hover{filter:brightness(1.06)}
.ss-btn:active{transform:translateY(3px);box-shadow:0 1px 0 #2D3748}
.ss-btn:disabled{opacity:.55;cursor:not-allowed;transform:none}
.ss-retry{background:linear-gradient(180deg,#90CDF4,#63B3ED)}
.ss-diag{background:linear-gradient(180deg,#D6BCFA,#B794F4)}
.ss-off{background:linear-gradient(180deg,#FBD38D,#F6AD55)}
.ss-open{background:linear-gradient(180deg,#9AE6B4,#48BB78)}
.ss-mini-row{display:flex;gap:.4rem;flex-wrap:wrap;margin-top:.55rem}
.ss-mini{font:800 11px 'Nunito',sans-serif;border:2px solid #2D3748;border-radius:999px;padding:.28rem .8rem;
  background:#fff;cursor:pointer;box-shadow:0 2px 0 #2D3748;text-decoration:none;color:#2D3748;display:inline-block}
.ss-mini:active{transform:translateY(2px);box-shadow:none}
#ss-toast-layer{position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:135;display:flex;flex-direction:column;
  align-items:center;gap:8px;pointer-events:none;width:max-content;max-width:92vw}
.ss-toast{background:#FFFDF7;border:2px solid #2D3748;border-radius:999px;box-shadow:3px 3px 0 rgba(45,55,72,.8);
  padding:.4rem 1rem;font:800 12px 'Nunito',sans-serif;color:#2D3748;text-align:center;max-width:92vw;
  animation:ssIn .25s cubic-bezier(.34,1.56,.64,1),ssOut .3s ease 2.6s forwards}
.ss-toast.good{background:#C6F6D5}.ss-toast.bad{background:#FED7D7}.ss-toast.gold{background:#FEFCBF}
@keyframes ssIn{from{transform:translateY(-16px) scale(.85);opacity:0}to{transform:translateY(0) scale(1);opacity:1}}
@keyframes ssOut{to{transform:translateY(-10px);opacity:0}}
`;

export function notify(msg, tone = '') {
  let layer = document.getElementById('ss-toast-layer');
  if (!layer) {
    layer = document.createElement('div');
    layer.id = 'ss-toast-layer';
    document.body.appendChild(layer);
  }
  while (layer.children.length >= 4) layer.firstChild.remove();
  const el = document.createElement('div');
  el.className = 'ss-toast ' + tone;
  el.textContent = msg;
  layer.appendChild(el);
  setTimeout(() => el.remove(), 3000);
}

function stateInfo() {
  const s = getServerState();
  if (s === 'offline') return { cls: 'offline', label: 'Latihan Offline' };
  if (s === 'error') return { cls: 'error', label: 'Server Bermasalah' };
  if (s === 'connecting') return { cls: 'connecting', label: 'Menghubungkan…' };
  if (isServerProfile()) return { cls: 'online', label: 'Server Aktif' };
  return { cls: 'connecting', label: 'Menunggu Masuk' };
}

export function refreshServerChips() {
  const info = stateInfo();
  chips.forEach((c) => {
    c.className = 'ss-chip ' + info.cls;
    c.innerHTML = `<span class="ss-dot"></span>${info.label}`;
    c.title = 'Status server — klik untuk diagnosis';
  });
  if (panel && !panel.hidden) renderPanel();
}

const row = (label, value, cls = '') => `<div class="ss-row ${cls}"><b>${label}</b><span>${value}</span></div>`;

function buildReport() {
  const r = R();
  const lines = [
    '=== BattleEgg Diagnosis ===',
    'Waktu: ' + new Date().toISOString(),
    'Build: v' + (r.build || 'dev'),
    'Platform: ' + (isTelegram() ? 'Telegram Mini App' : 'Web Browser'),
    'Project: ' + (r.projectRef || '-'),
    'URL: ' + (r.supabaseUrl || '-'),
    'Kunci: ' + (r.keyFormat || '-') + ' · peran ' + (r.keyRole || '-') + ' · sumber ' + (r.keySource || '-'),
    'Online: ' + navigator.onLine,
    'UA: ' + navigator.userAgent,
  ];
  if (probeResult) {
    lines.push('Vonis: ' + probeResult.title);
    lines.push('--- Langkah ---');
    probeResult.steps.forEach((s) => lines.push(`[${s.state.toUpperCase()}] ${s.label} → ${s.detail}`));
  }
  const err = getServerError();
  if (err) lines.push('Error login: ' + err);
  return lines.join('\n');
}

function renderPanel() {
  const r = R();
  const p = getCurrentProfile();
  const info = stateInfo();
  const err = getServerError();
  const advice = getServerAdvice();
  const title = getServerTitle();
  const audio = window.BattleEggAudio;
  const body = panel.querySelector('[data-body]');

  const verdictCls = probeResult ? (probeResult.ok ? 'ok' : 'bad')
    : info.cls === 'online' ? 'ok' : info.cls === 'error' ? 'bad' : info.cls === 'offline' ? 'warn' : '';
  const verdictTitle = probeResult ? probeResult.title : (title || info.label);
  const verdictAdvice = probeResult ? probeResult.advice : (advice || 'Tekan Diagnosis Jaringan untuk memeriksa koneksi lapis demi lapis.');

  let probeHTML = '';
  if (probing) {
    probeHTML = '<div class="ss-probe"><div class="ss-step run"><span class="ss-sico">•</span><b>Memeriksa jaringan…</b><span>⏳</span></div></div>';
  } else if (probeResult) {
    probeHTML = '<div class="ss-probe">' + probeResult.steps.map((s) => {
      const ico = s.state === 'ok' ? '✓' : s.state === 'bad' ? '✕' : '!';
      return `<div class="ss-step ${s.state}"><span class="ss-sico">${ico}</span><b>${s.label}</b><span>${s.detail}</span></div>`;
    }).join('') + '</div>';
  }

  body.innerHTML =
    `<div class="ss-verdict ${verdictCls}"><div style="font-size:18px;line-height:1.2">${verdictCls === 'ok' ? '✅' : verdictCls === 'bad' ? '⛔' : verdictCls === 'warn' ? '⚠️' : '🛰️'}</div>` +
      `<div><b>${verdictTitle}</b><small>${verdictAdvice}</small></div></div>` +
    '<div class="ss-actions">' +
      '<button class="ss-btn ss-diag" data-diag>🩺 Diagnosis Jaringan</button>' +
      '<button class="ss-btn ss-open" data-open-url>🌐 Buka URL Supabase</button>' +
    '</div>' +
    '<div class="ss-sect">Diagnosis jaringan</div>' +
    (probeHTML || '<div class="ss-note">Belum dijalankan. Tekan <b>Diagnosis Jaringan</b> untuk membedakan: project paused, diblokir browser, CORS, kunci ditolak, atau skema belum ada.</div>') +
    '<div class="ss-sect">Ringkasan</div>' +
    row('Status', info.label, info.cls === 'online' ? 'ok' : info.cls === 'error' ? 'bad' : '') +
    row('Platform', isTelegram() ? '✈️ Telegram Mini App' : '🌐 Web Browser') +
    row('Bot / Mini App', (r.botUsername ? '@' + r.botUsername : '—') + ' / ' + (r.appShortName || '—')) +
    row('Project', r.projectRef || '—') +
    row('Sumber key', r.keySource === 'credentials' ? 'credentials.js' : r.keySource === 'mirror' ? 'mirror perangkat' : r.keySource === 'legacy' ? 'config lama' : r.keySource === 'query' ? 'query string' : 'tidak ada', r.keySource === 'credentials' ? 'ok' : '') +
    row('Format / peran', (r.keyFormat || '—') + ' / ' + (r.keyRole || '—'), r.keyRole === 'anon' ? 'ok' : r.keyRole === 'service_role' ? 'bad' : '') +
    row('Build', 'v' + (r.build || 'dev')) +
    row('Suara global', audio && audio.isMuted() ? '🔇 Mute' : '🔊 Aktif') +
    row('Profil', p ? (isServerProfile() ? 'Server ✓ ' + p.username : (isOfflinePractice() ? 'Latihan lokal' : 'Belum server')) : 'Belum masuk', isServerProfile() ? 'ok' : 'bad') +
    row('Room multiplayer', isServerProfile() ? 'Siap dibuat' : 'Butuh server', isServerProfile() ? 'ok' : '') +
    (r.keyIssue ? `<div class="ss-note">⚠️ ${r.keyIssue}</div>` : '') +
    (err && !probeResult ? `<div class="ss-note">Pesan mentah: <b>${err}</b></div>` : '') +
    '<div class="ss-actions">' +
      '<button class="ss-btn ss-retry" data-retry>🔄 Coba Lagi</button>' +
      '<button class="ss-btn ss-off" data-offline>🎮 Latihan Offline</button>' +
    '</div>' +
    '<div class="ss-mini-row">' +
      '<button class="ss-mini" data-copy-report>📋 Salin Laporan</button>' +
      '<a class="ss-mini" data-link="dash" href="#" target="_blank" rel="noopener">↗ Dashboard</a>' +
      '<a class="ss-mini" data-link="providers" href="#" target="_blank" rel="noopener">↗ Providers</a>' +
      '<button class="ss-mini" data-mute>' + (audio && audio.isMuted() ? '🔇 Nyalakan Suara' : '🔊 Matikan Suara') + '</button>' +
      '<button class="ss-mini" data-reload>♻️ Muat Ulang</button>' +
    '</div>' +
    '<div class="ss-note">Latihan Offline adalah jalan darurat: progres tidak dikirim ke server dan room multiplayer tetap tertutup sampai server pulih.</div>';

  body.querySelector('[data-diag]').addEventListener('click', runProbe);
  body.querySelector('[data-open-url]').addEventListener('click', () => {
    const u = probeResult?.healthURL || (r.supabaseUrl + '/auth/v1/health');
    window.open(u, '_blank', 'noopener');
    notify('Tab baru menampilkan error asli browser (NXDOMAIN = paused, ERR_BLOCKED = shields).', 'gold');
  });
  body.querySelector('[data-copy-report]').addEventListener('click', async () => {
    const text = buildReport();
    try { await navigator.clipboard.writeText(text); notify('📋 Laporan diagnosis disalin.', 'good'); }
    catch { window.prompt('Salin laporan ini:', text); }
  });
  body.querySelector('[data-retry]').addEventListener('click', async () => {
    const btn = body.querySelector('[data-retry]');
    btn.disabled = true; btn.textContent = '⏳ Menghubungkan…';
    try {
      await retryConnection();
      probeResult = null;
      notify('✅ Server terhubung kembali.', 'good');
      haptic('success');
      window.dispatchEvent(new CustomEvent('battleegg:reconnected'));
    } catch (e) {
      notify('⛔ ' + (e?.title || 'Gagal terhubung'), 'bad');
      haptic('error');
    }
    btn.disabled = false; btn.textContent = '🔄 Coba Lagi';
    renderPanel(); refreshServerChips();
  });
  body.querySelector('[data-offline]').addEventListener('click', () => {
    startOfflinePractice();
    haptic('select');
    closePanel();
    window.dispatchEvent(new CustomEvent('battleegg:offline'));
    notify('🎮 Latihan Offline aktif. Progres tidak disimpan ke server.', 'gold');
  });
  body.querySelector('[data-mute]').addEventListener('click', () => {
    window.BattleEggAudio?.toggle();
    renderPanel();
  });
  body.querySelector('[data-reload]').addEventListener('click', () => window.location.reload());
  body.querySelector('[data-link="dash"]').addEventListener('click', (e) => {
    e.preventDefault();
    window.open(r.projectRef ? `https://supabase.com/dashboard/project/${r.projectRef}` : 'https://supabase.com/dashboard', '_blank');
  });
  body.querySelector('[data-link="providers"]').addEventListener('click', (e) => {
    e.preventDefault();
    window.open(r.projectRef ? `https://supabase.com/dashboard/project/${r.projectRef}/auth/providers` : 'https://supabase.com/dashboard', '_blank');
  });
}

async function runProbe() {
  if (probing || !window.BattleEggNet) return;
  probing = true;
  renderPanel();
  try { probeResult = await window.BattleEggNet.probe(); }
  catch (e) { probeResult = { ok: false, steps: [], title: 'Diagnosis gagal', advice: String(e?.message || e) }; }
  probing = false;
  renderPanel();
  notify(probeResult.ok ? '✅ Server sehat sepenuhnya' : '⚠️ ' + probeResult.title, probeResult.ok ? 'good' : 'bad');
}

function buildPanel() {
  if (panel) return;
  panel = document.createElement('div');
  panel.className = 'ss-backdrop';
  panel.hidden = true;
  panel.innerHTML =
    '<div class="ss-card" role="dialog" aria-modal="true" aria-label="Status Server">' +
      '<div class="ss-head"><div class="ss-ico">🛰️</div>' +
      '<div><div class="ss-title">Status Server</div>' +
      '<div class="ss-sub">Room multiplayer selalu berjalan di server</div></div>' +
      '<button class="ss-x" data-close aria-label="Tutup">✕</button></div>' +
      '<div class="ss-body" data-body></div></div>';
  document.body.appendChild(panel);
  panel.addEventListener('click', (e) => { if (e.target === panel) closePanel(); });
  panel.querySelector('[data-close]').addEventListener('click', closePanel);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && panel && !panel.hidden) closePanel(); });
}

export function openServerPanel(autoProbe = false) {
  buildPanel();
  renderPanel();
  panel.hidden = false;
  if (autoProbe && !probeResult) runProbe();
}
export function closePanel() { if (panel) panel.hidden = true; }

function makeChip() {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'ss-chip connecting';
  b.addEventListener('click', () => openServerPanel(false));
  chips.push(b);
  return b;
}

export function initServerStatus() {
  if (!document.querySelector('style[data-ss-css]')) {
    const st = document.createElement('style');
    st.dataset.ssCss = '1';
    st.textContent = CSS;
    document.head.appendChild(st);
  }
  buildPanel();
  const header = document.querySelector('#view-lobby header');
  const anchor = document.getElementById('btn-open-shop') || document.getElementById('btn-logout');
  if (header && anchor && anchor.parentNode === header) header.insertBefore(makeChip(), anchor);
  const authMount = document.getElementById('auth-server-mount');
  if (authMount) authMount.appendChild(makeChip());
  window.addEventListener('battleegg:server', refreshServerChips);
  window.addEventListener('battleegg:audio', () => { if (panel && !panel.hidden) renderPanel(); });
  refreshServerChips();
  setInterval(refreshServerChips, 4000);
  window.BattleEggServerStatus = { open: openServerPanel, refresh: refreshServerChips, probe: runProbe };
}