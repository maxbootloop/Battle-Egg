// js/games/table.js
// ============================================================================
// BattleEgg Portal - CasinoTable: meja kasino gaya Higgs Domino
// Scale-to-fit letterbox + kursi bebas tumpang tindih + progres dibulatkan.
// ============================================================================
import { EGG_SKINS } from '../config.js';
import { getEggSVG } from '../assets/eggs.js';
import { getCardBackSVG } from '../assets/cards.js';
import { getEvolutionInfo } from '../egg.js';
import { play } from '../assets/sound.js';

export const EMOTES = [
  { id: 'laugh', e: '😂' }, { id: 'love', e: '😍' }, { id: 'cool', e: '😎' }, { id: 'cry', e: '😭' },
  { id: 'angry', e: '😡' }, { id: 'thumb', e: '👍' }, { id: 'party', e: '🎉' }, { id: 'shock', e: '😱' },
  { id: 'devil', e: '😈' },
];
const PHRASES = ['GG! 🎉', 'Cepat banget! 😱', 'Aduh sial 😭', 'Bagus! 👍'];
export const GIFTS = [
  { id: 'rose', e: '🌹', name: 'Bunga', react: 'love', premium: false },
  { id: 'egg', e: '🥚', name: 'Telur', react: 'angry', premium: false },
  { id: 'tomato', e: '🍅', name: 'Tomat', react: 'angry', premium: false },
  { id: 'kiss', e: '💋', name: 'Kiss', react: 'love', premium: true },
  { id: 'crown', e: '👑', name: 'Mahkota', react: 'party', premium: true },
];
const BOT_EMOTES = ['cool', 'laugh', 'thumb', 'shock', 'party'];
const GIFT_CD = 6000;
const DESIGN_W = 360, DESIGN_H = 470;

function ensureTableStyles() {
  if (document.querySelector('link[data-table-css]')) return;
  const l = document.createElement('link');
  l.rel = 'stylesheet'; l.href = 'css/table.css'; l.dataset.tableCss = '1';
  document.head.appendChild(l);
}

function opponentSlots(n) {
  if (n <= 1) return [{ x: 50, y: 20 }];
  if (n === 2) return [{ x: 22, y: 22 }, { x: 78, y: 22 }];
  if (n === 3) return [{ x: 12, y: 22 }, { x: 50, y: 12 }, { x: 88, y: 22 }];
  return [{ x: 12, y: 22 }, { x: 32, y: 12 }, { x: 68, y: 12 }, { x: 88, y: 22 }];
}

const pct = (v) => Math.round(Number(v) || 0);

export class CasinoTable {
  constructor(container, { players = [], meId, isBotMatch = false, mode = 'ffa', cardBack = 'classic', miniCards = 2, onEmote, onGift }) {
    ensureTableStyles();
    this.container = container;
    this.meId = meId;
    this.isBotMatch = isBotMatch;
    this.mode = mode;
    this.cardBack = cardBack;
    this.miniCards = miniCards;
    this.onEmote = onEmote;
    this.onGift = onGift;
    this.players = players;
    this.selectedTarget = null;
    this._cd = {};
    this._lastEmote = 0;
    this._timeouts = new Set();
    this._fxNodes = new Set();
    this._lastProgress = {};
    this._panel = null;
    this._panelTick = null;
    this.destroyed = false;
    this.buildScene();
    this.buildSeats();
    this.bindSocial();
    this.fit();
    this._ro = new ResizeObserver(() => this.fit());
    this._ro.observe(container);
    if (isBotMatch) this.startBotSocial();
  }

  fit() {
    if (this.destroyed || !this.sceneEl) return;
    const r = this.container.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const s = Math.min(r.width / DESIGN_W, r.height / DESIGN_H, 1.3);
    this.sceneEl.style.transform = `scale(${s})`;
  }

  later(fn, ms) {
    const t = setTimeout(() => { this._timeouts.delete(t); if (!this.destroyed) fn(); }, ms);
    this._timeouts.add(t);
    return t;
  }

  buildScene() {
    this.container.innerHTML = `
      <div class="ct-fit">
      <div class="ct-scene">
        <div class="ct-top" data-top></div>
        <div class="ct-tablewrap">
          <div class="ct-felt"><div class="ct-felt-line"></div><div class="ct-logo">🥚 BATTLE EGG CASINO</div></div>
          <div class="ct-chips ct-chips-l">
            <div class="ct-chipstack" style="--c:#E53E3E"></div><div class="ct-chipstack" style="--c:#3182CE"></div><div class="ct-chipstack" style="--c:#2D3748"></div>
          </div>
          <div class="ct-chips ct-chips-r">
            <div class="ct-chipstack" style="--c:#D69E2E"></div><div class="ct-chipstack" style="--c:#E53E3E"></div>
          </div>
          <div class="ct-center">
            <div class="ct-status" data-status></div>
            <div data-center style="width:100%;display:flex;flex-direction:column;align-items:center;gap:6px"></div>
          </div>
          <div data-seats></div>
          <div data-banner></div>
          <div class="ct-panel hidden" data-panel></div>
        </div>
        <div class="ct-controls">
          <div class="ct-social">
            <button class="ct-round-btn" data-ct="emote" title="Kirim emot">😜</button>
            <div class="ct-target" data-target></div>
            <button class="ct-round-btn" data-ct="gift" title="Kirim hadiah / skill efek">🎁</button>
          </div>
          <div class="ct-actions" data-actions></div>
        </div>
      </div>
      </div>`;
    this.fitEl = this.container.querySelector('.ct-fit');
    this.sceneEl = this.container.querySelector('.ct-scene');
    this.sceneEl.style.width = `${DESIGN_W}px`;
    this.sceneEl.style.height = `${DESIGN_H}px`;
    this.sceneEl.style.flex = 'none';
    this.sceneEl.style.transformOrigin = 'center center';
    this.topEl = this.container.querySelector('[data-top]');
    this.statusEl = this.container.querySelector('[data-status]');
    this.centerEl = this.container.querySelector('[data-center]');
    this.seatsEl = this.container.querySelector('[data-seats]');
    this.bannerEl = this.container.querySelector('[data-banner]');
    this.panelEl = this.container.querySelector('[data-panel]');
    this.actionsEl = this.container.querySelector('[data-actions]');
    this.targetEl = this.container.querySelector('[data-target]');
    const centerWrap = this.container.querySelector('.ct-center');
    centerWrap.style.top = '56%';
    centerWrap.style.width = '74%';
  }

  opponents() { return this.players.filter((p) => p.id !== this.meId).slice(0, 4); }

  buildSeats() {
    const opps = this.opponents();
    const slots = opponentSlots(opps.length);
    const me = this.players.find((p) => p.id === this.meId);
    const seatHTML = (p, pos, mine) => {
      const skin = EGG_SKINS[p.skin] || EGG_SKINS.classic;
      const stage = p.egg_stage || getEvolutionInfo(p.coins ?? 250).stage;
      const teamCls = p.team === 'red' ? 'ct-team-red' : p.team === 'blue' ? 'ct-team-blue' : '';
      const mini = mine ? '' : `<div class="ct-mini">${Array.from({ length: this.miniCards }, () => `<div>${getCardBackSVG(this.cardBack)}</div>`).join('')}</div>`;
      return `<div class="ct-seat ${mine ? 'ct-mine' : ''} ${teamCls}" data-seat="${p.id}" style="left:${pos.x}%;top:${pos.y}%">
        <div class="ct-bubble-slot"></div>
        <div class="ct-avatar-ring"><div class="ct-avatar">${getEggSVG(stage, skin.shell, skin.accent)}</div><span class="ct-pct" data-pct>${pct(p.progress)}%</span></div>
        <div class="ct-name">${mine ? '⭐ ' : ''}${p.username}</div>
        <div class="ct-coins">🪙 ${(p.coins ?? 250).toLocaleString('id-ID')}</div>
        <div class="ct-pbar"><i data-bar style="width:${pct(p.progress)}%"></i></div>
        ${mini}
      </div>`;
    };
    this.seatsEl.innerHTML =
      opps.map((p, i) => seatHTML(p, slots[i], false)).join('') +
      (me ? seatHTML(me, { x: 50, y: 86 }, true) : '');
    this.seatsEl.querySelectorAll('.ct-seat').forEach((el) => {
      el.addEventListener('click', () => {
        const id = el.dataset.seat;
        if (id === this.meId) { this.openPanel('emote'); return; }
        this.selectTarget(this.selectedTarget === id ? null : id);
        play('tap');
      });
    });
    this.updateTargetChip();
  }

  seatEl(id) { return this.seatsEl.querySelector(`[data-seat="${id}"]`); }

  syncPlayers(players) {
    if (this.destroyed) return;
    this.players = players;
    for (const p of players) {
      const el = this.seatEl(p.id);
      if (!el) continue;
      el.querySelector('[data-pct]').textContent = `${pct(p.progress)}%`;
      el.querySelector('[data-bar]').style.width = `${pct(p.progress)}%`;
      const prev = this._lastProgress[p.id] ?? 0;
      if (p.isBot && this.isBotMatch) {
        if (prev < 50 && p.progress >= 50) this.showEmote(p.id, 'cool');
        else if (prev < 80 && p.progress >= 80) this.showEmote(p.id, 'party');
      }
      if (p.id === this.meId && p.progress - prev >= 12) {
        const opps = this.opponents().filter((o) => o.isBot);
        if (opps.length && Math.random() < 0.5) this.later(() => this.showEmote(opps[0].id, 'shock'), 500);
      }
      this._lastProgress[p.id] = p.progress || 0;
    }
    this.updateTargetChip();
  }

  selectTarget(id) {
    this.selectedTarget = id;
    this.seatsEl.querySelectorAll('.ct-seat').forEach((el) => el.classList.toggle('ct-targeted', el.dataset.seat === id));
    this.updateTargetChip();
    if (this._panel === 'gift') this.renderGiftPanel();
  }

  resolveTarget() {
    if (this.selectedTarget && this.seatEl(this.selectedTarget)) return this.selectedTarget;
    const opps = this.opponents();
    if (!opps.length) return null;
    return [...opps].sort((a, b) => (b.progress || 0) - (a.progress || 0))[0].id;
  }

  updateTargetChip() {
    const tid = this.resolveTarget();
    const t = this.players.find((p) => p.id === tid);
    this.targetEl.innerHTML = t ? `🎯 Target: <b>${t.username}</b> · tap kursi untuk ganti` : '🎯 Meja sosial BattleEgg';
  }

  setTop(html) { this.topEl.innerHTML = html; }
  setStatus(text) { this.statusEl.textContent = text; }
  setCenter(html) { this.centerEl.innerHTML = html; }
  setControls(html) { this.actionsEl.innerHTML = html; }

  showEmote(playerId, emoteId, phrase = null) {
    const seat = this.seatEl(playerId);
    if (!seat) return;
    const slot = seat.querySelector('.ct-bubble-slot');
    slot.innerHTML = '';
    const em = EMOTES.find((x) => x.id === emoteId);
    const b = document.createElement('div');
    b.className = 'ct-bubble' + (phrase ? ' ct-phrase' : '');
    b.textContent = phrase || em?.e || '😎';
    slot.appendChild(b);
    this.later(() => b.classList.add('out'), 2100);
    this.later(() => b.remove(), 2450);
  }

  myEmote(emoteId, phrase = null) {
    const now = Date.now();
    if (now - this._lastEmote < 800) return;
    this._lastEmote = now;
    play('pop');
    this.showEmote(this.meId, emoteId, phrase);
    this.onEmote?.({ fromId: this.meId, emote: emoteId, phrase });
    if (this.isBotMatch && Math.random() < 0.45) {
      const bots = this.opponents().filter((o) => o.isBot);
      if (bots.length) this.later(() => this.showEmote(bots[Math.floor(Math.random() * bots.length)].id, BOT_EMOTES[Math.floor(Math.random() * BOT_EMOTES.length)]), 900);
    }
  }

  floatText(playerId, text, tone = 'good') {
    const seat = this.seatEl(playerId);
    if (!seat) return;
    const f = document.createElement('span');
    f.className = `ct-float ${tone}`;
    f.textContent = text;
    seat.appendChild(f);
    this.later(() => f.remove(), 950);
  }

  fireMyGift(giftId) {
    const now = Date.now();
    if ((this._cd[giftId] || 0) > now) { play('error'); return; }
    const toId = this.resolveTarget();
    if (!toId) return;
    this._cd[giftId] = now + GIFT_CD;
    this.sendGift(this.meId, toId, giftId);
    this.onGift?.({ fromId: this.meId, toId, gift: giftId });
    if (this._panel === 'gift') this.renderGiftPanel();
  }

  sendGift(fromId, toId, giftId) {
    const gift = GIFTS.find((g) => g.id === giftId);
    const from = this.seatEl(fromId);
    const to = this.seatEl(toId);
    if (!gift || !to) return;
    const tr = to.getBoundingClientRect();
    const tx = tr.left + tr.width / 2, ty = tr.top + 30;
    let sx = tx, sy = ty - 120;
    if (from) { const fr = from.getBoundingClientRect(); sx = fr.left + fr.width / 2; sy = fr.top + 20; }
    play('attack');
    const fly = document.createElement('div');
    fly.className = 'ct-gift-fly';
    fly.textContent = gift.e;
    document.body.appendChild(fly);
    this._fxNodes.add(fly);
    const finish = () => { fly.remove(); this._fxNodes.delete(fly); this.giftImpact(toId, gift, fromId); };
    if (typeof fly.animate === 'function') {
      const anim = fly.animate([
        { transform: `translate(${sx - 19}px,${sy - 19}px) scale(.55) rotate(0deg)` },
        { transform: `translate(${(sx + tx) / 2 - 19}px,${Math.min(sy, ty) - 95}px) scale(1.3) rotate(180deg)`, offset: 0.5 },
        { transform: `translate(${tx - 19}px,${ty - 19}px) scale(1) rotate(360deg)` },
      ], { duration: 640, easing: 'cubic-bezier(.3,.7,.4,1)' });
      anim.onfinish = finish;
    } else {
      fly.style.transform = `translate(${tx - 19}px,${ty - 19}px)`;
      this.later(finish, 500);
    }
    if (gift.premium) {
      const fname = this.players.find((p) => p.id === fromId)?.username || 'Pemain';
      const tname = this.players.find((p) => p.id === toId)?.username || 'Pemain';
      const banner = document.createElement('div');
      banner.className = 'ct-gift-banner';
      banner.textContent = `✨ ${fname} mengirim ${gift.e} ${gift.name.toUpperCase()} ke ${tname}!`;
      this.bannerEl.appendChild(banner);
      this.later(() => banner.remove(), 2150);
      play('buy');
    }
  }

  giftImpact(toId, gift, fromId) {
    const seat = this.seatEl(toId);
    if (!seat) return;
    const r = seat.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + 30;
    play(gift.react === 'angry' ? 'splash' : 'coin');
    const impact = document.createElement('div');
    impact.className = 'ct-impact';
    impact.style.transform = `translate(${cx}px,${cy}px)`;
    impact.innerHTML = '<div class="ct-impact-ring"></div>';
    const bits = gift.react === 'angry' ? ['💥', '💢', gift.e, '💦', '💥', '💢'] : ['✨', '💖', '⭐', '✨', '💛', '⭐'];
    bits.forEach((b, i) => {
      const bit = document.createElement('span');
      bit.className = 'ct-impact-bit';
      bit.textContent = b;
      impact.appendChild(bit);
      const ang = (i / bits.length) * Math.PI * 2;
      const dx = Math.cos(ang) * 46, dy = Math.sin(ang) * 46 - 12;
      if (typeof bit.animate === 'function') {
        bit.animate([
          { transform: 'translate(0,0) scale(.6)', opacity: 1 },
          { transform: `translate(${dx}px,${dy}px) scale(1.2)`, opacity: 0 },
        ], { duration: 620, easing: 'cubic-bezier(.2,.7,.4,1)' });
      }
    });
    document.body.appendChild(impact);
    this._fxNodes.add(impact);
    this.later(() => { impact.remove(); this._fxNodes.delete(impact); }, 700);
    seat.classList.remove('ct-hit');
    void seat.offsetWidth;
    seat.classList.add('ct-hit');
    if (toId === this.meId) {
      this.sceneEl.classList.remove('ct-quake');
      void this.sceneEl.offsetWidth;
      this.sceneEl.classList.add('ct-quake');
    }
    this.later(() => this.showEmote(toId, gift.react), 380);
    if (this.isBotMatch && toId !== this.meId && fromId === this.meId) {
      const bot = this.players.find((p) => p.id === toId);
      if (bot?.isBot && Math.random() < 0.4) {
        this.later(() => this.sendGift(toId, this.meId, gift.react === 'angry' ? 'tomato' : 'rose'), 1600);
      }
    }
  }

  notifyAttack(fromId) {
    if (fromId && this.seatEl(fromId)) this.showEmote(fromId, 'devil');
    this.showEmote(this.meId, 'shock');
  }

  handleRemote(payload) {
    if (!payload || payload.fromId === this.meId) return;
    if (payload.type === 'emote') this.showEmote(payload.fromId, payload.emote, payload.phrase);
    else if (payload.type === 'gift') this.sendGift(payload.fromId, payload.toId, payload.gift);
  }

  bindSocial() {
    this.container.querySelector('[data-ct="emote"]').addEventListener('click', () => { play('tap'); this.openPanel('emote'); });
    this.container.querySelector('[data-ct="gift"]').addEventListener('click', () => { play('tap'); this.openPanel('gift'); });
  }

  openPanel(kind) {
    this._panel = kind;
    this.panelEl.classList.remove('hidden');
    clearInterval(this._panelTick);
    if (kind === 'emote') this.renderEmotePanel();
    else {
      this.renderGiftPanel();
      this._panelTick = setInterval(() => { if (this._panel === 'gift') this.renderGiftPanel(); }, 500);
    }
  }

  closePanel() {
    this._panel = null;
    clearInterval(this._panelTick);
    this._panelTick = null;
    this.panelEl.classList.add('hidden');
  }

  renderEmotePanel() {
    this.panelEl.innerHTML = `
      <div class="ct-panel-head"><span>😜 Kirim Emot</span><button class="ct-panel-x" data-x>✕</button></div>
      <div class="ct-emote-grid">${EMOTES.filter((e) => e.id !== 'devil').map((e) => `<button class="ct-emote-btn" data-em="${e.id}">${e.e}</button>`).join('')}</div>
      <div class="ct-phrases">${PHRASES.map((p, i) => `<button class="ct-phrase-btn" data-ph="${i}">${p}</button>`).join('')}</div>`;
    this.panelEl.querySelector('[data-x]').addEventListener('click', () => this.closePanel());
    this.panelEl.querySelectorAll('[data-em]').forEach((b) => b.addEventListener('click', () => { this.myEmote(b.dataset.em); this.closePanel(); }));
    this.panelEl.querySelectorAll('[data-ph]').forEach((b) => b.addEventListener('click', () => { this.myEmote(null, PHRASES[Number(b.dataset.ph)]); this.closePanel(); }));
  }

  renderGiftPanel() {
    const now = Date.now();
    const tname = this.players.find((p) => p.id === this.resolveTarget())?.username || '-';
    this.panelEl.innerHTML = `
      <div class="ct-panel-head"><span>🎁 Kirim Hadiah & Skill Efek</span><button class="ct-panel-x" data-x>✕</button></div>
      <div class="ct-gift-grid">${GIFTS.map((g) => {
        const left = Math.max(0, (this._cd[g.id] || 0) - now);
        return `<button class="ct-gift-btn ${left > 0 ? 'cooling' : ''}" data-gift="${g.id}">
          <span class="g-e">${g.e}</span><span class="g-n">${g.name}</span>
          <span class="g-p">${g.premium ? '★ PREMIUM' : 'GRATIS'}</span>
          ${left > 0 ? `<span class="ct-gift-cd">${Math.ceil(left / 1000)}s</span>` : ''}
        </button>`;
      }).join('')}</div>
      <div class="ct-panel-hint">Dikirim ke <b>${tname}</b> — tap kursi pemain lain di meja untuk ganti target.</div>`;
    this.panelEl.querySelector('[data-x]').addEventListener('click', () => this.closePanel());
    this.panelEl.querySelectorAll('[data-gift]').forEach((b) => b.addEventListener('click', () => this.fireMyGift(b.dataset.gift)));
  }

  startBotSocial() {
    const bots = this.opponents().filter((o) => o.isBot);
    if (!bots.length) return;
    this.later(() => this.showEmote(bots[0].id, 'thumb'), 1100);
    this._ambient = setInterval(() => {
      if (this.destroyed) return;
      const b = bots[Math.floor(Math.random() * bots.length)];
      this.showEmote(b.id, BOT_EMOTES[Math.floor(Math.random() * BOT_EMOTES.length)]);
    }, 5600);
    this._giftLoop = setInterval(() => {
      if (this.destroyed) return;
      const b = bots[Math.floor(Math.random() * bots.length)];
      const pool = Math.random() < 0.18 ? GIFTS.filter((g) => g.premium) : GIFTS.filter((g) => !g.premium);
      const g = pool[Math.floor(Math.random() * pool.length)];
      const toMe = Math.random() < 0.65;
      const others = bots.filter((x) => x.id !== b.id);
      const target = toMe || !others.length ? this.meId : others[Math.floor(Math.random() * others.length)].id;
      this.sendGift(b.id, target, g.id);
    }, 15000);
  }

  destroy() {
    this.destroyed = true;
    this._ro?.disconnect();
    clearInterval(this._ambient);
    clearInterval(this._giftLoop);
    clearInterval(this._panelTick);
    this._timeouts.forEach((t) => clearTimeout(t));
    this._timeouts.clear();
    this._fxNodes.forEach((n) => n.remove());
    this._fxNodes.clear();
    this.container.innerHTML = '';
  }
}