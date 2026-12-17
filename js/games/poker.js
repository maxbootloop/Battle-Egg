// js/games/poker.js
// ============================================================================
// BattleEgg Portal - Video Poker di Meja Kasino (CasinoTable / Higgs-Domino style)
// Hold & Draw (timer 10 dtk) | 2x Two Pair+ beruntun = Attack
// ============================================================================
import { getCardFrontSVG, getCardBackSVG } from '../assets/cards.js';
import { play } from '../assets/sound.js';
import { CasinoTable } from './table.js';
import { GAME_TUNING } from '../tuning.js';

const T = GAME_TUNING.poker;
const SUITS = ['hearts', 'diamonds', 'spades', 'clubs'];
const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];

function createMulberry32(seedInput) {
  let a = typeof seedInput === 'number' ? seedInput : 0;
  if (typeof seedInput !== 'number') {
    const str = String(seedInput);
    for (let i = 0; i < str.length; i++) a = (Math.imul(31, a) + str.charCodeAt(i)) | 0;
  }
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function evaluatePokerHand(hand) {
  const rankVals = hand.map((c) => RANKS.indexOf(c.rank)).sort((a, b) => a - b);
  const counts = {}, suitCounts = {};
  for (const c of hand) {
    counts[c.rank] = (counts[c.rank] || 0) + 1;
    suitCounts[c.suit] = (suitCounts[c.suit] || 0) + 1;
  }
  const freq = Object.values(counts).sort((a, b) => b - a);
  const isFlush = Object.values(suitCounts).some((v) => v === 5);
  const isSequential = rankVals.every((v, i) => i === 0 || v === rankVals[i - 1] + 1);
  const isWheel = rankVals.join(',') === '0,1,2,3,12';
  const isStraight = isSequential || isWheel;
  if (isStraight && isFlush) return { name: 'Straight Flush!', gain: T.gains.strong, strong: true };
  if (freq[0] === 4) return { name: 'Four of a Kind!', gain: T.gains.strong, strong: true };
  if (freq[0] === 3 && freq[1] === 2) return { name: 'Full House!', gain: T.gains.strong, strong: true };
  if (isFlush) return { name: 'Flush!', gain: T.gains.strong, strong: true };
  if (isStraight) return { name: 'Straight!', gain: T.gains.strong, strong: true };
  if (freq[0] === 3) return { name: 'Three of a Kind!', gain: T.gains.trips, strong: true };
  if (freq[0] === 2 && freq[1] === 2) return { name: 'Two Pair!', gain: T.gains.twoPair, strong: true };
  if (freq[0] === 2) return { name: 'One Pair!', gain: T.gains.onePair, strong: false };
  return { name: 'High Card', gain: 0, strong: false };
}

export class BattlePokerGame {
  constructor(container, opts) {
    const { seed, cardBack = 'classic', onProgress, onCombo, onComboAttack, onWin } = opts;
    this.rng = createMulberry32(seed);
    this.cardBack = cardBack;
    this.onProgress = onProgress;
    this.onCombo = onCombo;
    this.onComboAttack = onComboAttack;
    this.onWin = onWin;
    this.meId = opts.meId;
    this.betAmount = opts.betAmount || 50;
    this.progress = 0;
    this.strongStreak = 0;
    this.deck = [];
    this.hand = [];
    this.held = [false, false, false, false, false];
    this.roundLocked = false;
    this.roundSeconds = T.roundSeconds;
    this.statusText = 'Tap kartu untuk HOLD, lalu tekan DRAW!';
    this.destroyed = false;
    this._nextT = null;
    this._winT = null;
    this._animIdx = new Set([0, 1, 2, 3, 4]);
    this.table = new CasinoTable(container, { ...opts, miniCards: 5 });
    this.startRound();
  }
  destroy() {
    this.destroyed = true;
    clearInterval(this.roundTimer);
    clearTimeout(this._nextT);
    clearTimeout(this._winT);
    this.table.destroy();
  }
  syncPlayers(players) { this.table.syncPlayers(players); }
  handleTableEvent(payload) { this.table.handleRemote(payload); }
  notifyAttack(fromId) { this.table.notifyAttack(fromId); }
  applySabotageDelta(d) {
    if (this.destroyed || this.roundLocked) return;
    this.progress = Math.max(0, Math.min(100, this.progress + d));
    this.onProgress?.(this.progress);
    this.table.floatText(this.meId, `${d}%`, 'bad');
  }
  buildShuffledDeck() {
    const deck = [];
    for (const suit of SUITS) for (const rank of RANKS) deck.push({ suit, rank });
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return deck;
  }
  shuffleBoard() {
    if (this.destroyed || this.roundLocked) return;
    this.held = [false, false, false, false, false];
    this.deck = this.buildShuffledDeck();
    this.hand = this.deck.splice(0, 5);
    this.statusText = '🌀 Kartu diacak oleh lawan!';
    this._animIdx = new Set([0, 1, 2, 3, 4]);
    this.renderAll();
  }
  startRound() {
    if (this.destroyed) return;
    clearInterval(this.roundTimer);
    this.roundLocked = false;
    this.roundSeconds = T.roundSeconds;
    this.held = [false, false, false, false, false];
    this.deck = this.buildShuffledDeck();
    this.hand = this.deck.splice(0, 5);
    this.statusText = 'Tap kartu untuk HOLD, lalu tekan DRAW!';
    this._animIdx = new Set([0, 1, 2, 3, 4]);
    play('card');
    this.renderAll();
    this.roundTimer = setInterval(() => {
      if (this.destroyed || this.roundLocked) return;
      this.roundSeconds -= 1;
      const timerEl = this.table.topEl.querySelector('#poker-timer');
      if (timerEl) {
        timerEl.textContent = `⏱️ ${this.roundSeconds}s`;
        timerEl.classList.toggle('low', this.roundSeconds <= 3);
      }
      if (this.roundSeconds <= 0) this.draw();
    }, 1000);
  }
  toggleHold(idx) {
    if (this.destroyed || this.roundLocked) return;
    this.held[idx] = !this.held[idx];
    play('tap');
    this._animIdx = new Set();
    this.renderAll();
  }
  draw() {
    if (this.destroyed || this.roundLocked) return;
    this.roundLocked = true;
    clearInterval(this.roundTimer);
    this._animIdx = new Set();
    for (let i = 0; i < 5; i++) {
      if (!this.held[i]) { this.hand[i] = this.deck.shift(); this._animIdx.add(i); }
    }
    play('card');
    const evalRes = evaluatePokerHand(this.hand);
    this.statusText = `${evalRes.name} (+${evalRes.gain}%)`;
    if (evalRes.strong) this.strongStreak += 1; else this.strongStreak = 0;
    if (evalRes.gain > 0) { play('coin'); this.table.floatText(this.meId, `+${evalRes.gain}%`, 'good'); }
    if (this.strongStreak >= 2) { this.strongStreak = 0; this.onComboAttack?.(); }
    this.progress = Math.min(100, this.progress + evalRes.gain);
    this.onCombo?.(this.strongStreak, 2);
    this.onProgress?.(this.progress);
    this.renderAll();
    if (this.progress >= 100) {
      this.table.floatText(this.meId, '🏁 FINIS!', 'gold');
      this._winT = setTimeout(() => { if (!this.destroyed) this.onWin?.(); }, 500);
      return;
    }
    this._nextT = setTimeout(() => this.startRound(), 1100);
  }
  renderAll() {
    if (this.destroyed) return;
    this.table.setTop(`
      <div class="ct-shoe"><div>${getCardBackSVG(this.cardBack)}</div><div>${getCardBackSVG(this.cardBack)}</div><div>${getCardBackSVG(this.cardBack)}</div></div>
      <div><div class="ct-top-label">🃏 Video Poker</div><div class="ct-pot">Meja ${this.betAmount.toLocaleString('id-ID')} 🪙</div></div>
      <span id="poker-timer" class="ct-timer-pill ${this.roundSeconds <= 3 ? 'low' : ''}">⏱️ ${this.roundSeconds}s</span>`);
    this.table.setStatus(this.statusText);
    this.table.setCenter(`
      <div class="ct-poker-grid">
        ${this.hand.map((card, idx) => `
          <button data-hold="${idx}" data-vfx-card class="ct-poker-slot ${this.held[idx] ? 'ct-held' : ''}">
            <div class="ct-card ${this._animIdx.has(idx) ? 'ct-deal' : ''}" style="animation-delay:${this._animIdx.has(idx) ? idx * 80 : 0}ms">${getCardFrontSVG(card.suit, card.rank)}</div>
            <span class="ct-hold-tag">${this.held[idx] ? 'HOLD' : 'TAP'}</span>
          </button>`).join('')}
      </div>`);
    this.table.setControls(`
      <button id="poker-draw" ${this.roundLocked ? 'disabled' : ''} class="ct-action ct-action-draw">🎲 DRAW KARTU</button>`);
    this.table.centerEl.querySelectorAll('[data-hold]').forEach((btn) => {
      btn.addEventListener('click', () => this.toggleHold(Number(btn.dataset.hold)));
    });
    this.table.actionsEl.querySelector('#poker-draw')?.addEventListener('click', () => this.draw());
    this._animIdx = new Set();
  }
}