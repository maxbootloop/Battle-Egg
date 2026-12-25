// js/games/poker.js
// ============================================================================
// BattleEgg Portal - Video Poker (Turn-Based)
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

  if (isStraight && isFlush) return { name: 'Straight Flush!', score: 9000, strong: true };
  if (freq[0] === 4) return { name: 'Four of a Kind!', score: 8000, strong: true };
  if (freq[0] === 3 && freq[1] === 2) return { name: 'Full House!', score: 7000, strong: true };
  if (isFlush) return { name: 'Flush!', score: 6000, strong: true };
  if (isStraight) return { name: 'Straight!', score: 5000, strong: true };
  if (freq[0] === 3) return { name: 'Three of a Kind!', score: 4000, strong: true };
  if (freq[0] === 2 && freq[1] === 2) return { name: 'Two Pair!', score: 3000, strong: true };
  if (freq[0] === 2) return { name: 'One Pair!', score: 2000, strong: false };
  return { name: 'High Card', score: 1000, strong: false };
}

export class BattlePokerGame {
  static supportsTurnBased = true;

  constructor(container, opts = {}) {
    this.rng = createMulberry32(opts.seed);
    this.cardBack = opts.cardBack || 'classic';
    this.meId = opts.meId;
    this.betAmount = opts.betAmount || 50;
    this.players = opts.players || [];
    this.onTurnEnd = typeof opts.onTurnEnd === 'function' ? opts.onTurnEnd : () => {};
    this._botIds = new Set((opts.players || []).filter((p) => p.isBot).map((p) => p.id));

    this.deck = [];
    this.hand = [];
    this.held = [false, false, false, false, false];
    this.roundLocked = false;
    this.currentTurnId = null;
    this.currentPlayerIsMe = false;
    this.currentPlayerIsBot = false;
    this.statusText = '⏳ Menunggu giliran…';
    this.destroyed = false;

    this._animIdx = new Set();
    this._botTimer = null;
    this._finishTimer = null;

    this.table = new CasinoTable(container, { ...opts, miniCards: 5 });
    this.renderAll();
  }

  destroy() {
    this.destroyed = true;
    clearTimeout(this._botTimer);
    clearTimeout(this._finishTimer);
    this.table.destroy();
  }
  syncPlayers(players) {
    this.players = players || this.players;
    this.table.syncPlayers?.(this.players);
  }
  handleTableEvent(payload) { this.table.handleRemote?.(payload); }

  // ---------------------------------------------------------------------------
  // TurnManager API
  // ---------------------------------------------------------------------------
  startTurn(playerId) {
    if (this.destroyed) return;
    clearTimeout(this._botTimer);
    clearTimeout(this._finishTimer);

    const player = this.players.find((p) => p.id === playerId);
    if (!player) return;

    this.currentTurnId = playerId;
    this.currentPlayerIsBot = this._botIds.has(playerId);
    this.currentPlayerIsMe = playerId === this.meId;
    this.roundLocked = false;
    this.held = [false, false, false, false, false];

    if (this.currentPlayerIsMe || this.currentPlayerIsBot) {
      this.deck = this._buildShuffledDeck();
      this.hand = this.deck.splice(0, 5);
      this._animIdx = new Set([0, 1, 2, 3, 4]);
      play('card');
    } else {
      this.deck = [];
      this.hand = [];
      this.roundLocked = true;
    }

    this.statusText = this.currentPlayerIsMe
      ? 'Pilih kartu untuk HOLD, lalu tekan DRAW!'
      : this.currentPlayerIsBot
        ? `🎲 ${player.username} sedang bermain…`
        : `⏳ Menunggu ${player.username}…`;
    this.renderAll();

    if (this.currentPlayerIsBot) this._scheduleBotPlay(playerId);
  }

  handleTimeout(playerId) {
    if (this.destroyed || this.currentTurnId !== playerId) return;
    clearTimeout(this._botTimer);
    clearTimeout(this._finishTimer);
    if (this.currentPlayerIsMe && !this.roundLocked) {
      this.draw(true);
    } else if (this.currentPlayerIsBot && !this.roundLocked) {
      this._finishTurn(playerId, 0, 'timeout');
    }
  }

  // ---------------------------------------------------------------------------
  // Aksi pemain
  // ---------------------------------------------------------------------------
  toggleHold(idx) {
    if (this.destroyed || this.roundLocked || !this.currentPlayerIsMe) return;
    this.held[idx] = !this.held[idx];
    play('tap');
    this._animIdx = new Set();
    this.renderAll();
  }

  draw(immediate = false) {
    if (this.destroyed || this.roundLocked || !this.currentPlayerIsMe) return;
    this.roundLocked = true;
    this._animIdx = new Set();
    for (let i = 0; i < 5; i++) {
      if (!this.held[i]) { this.hand[i] = this.deck.shift(); this._animIdx.add(i); }
    }
    play('card');
    const evalRes = evaluatePokerHand(this.hand);
    this.statusText = evalRes.name;
    this.renderAll();
    const score = this._computeScore(evalRes);
    const turnId = this.currentTurnId;
    this._scheduleFinish(turnId, score, evalRes.name, immediate ? 0 : 1000);
  }

  // ---------------------------------------------------------------------------
  // Bot
  // ---------------------------------------------------------------------------
  _scheduleBotPlay(playerId) {
    const delay = 900;
    this._botTimer = setTimeout(() => {
      if (this.destroyed || this.currentTurnId !== playerId) return;
      const held = this._botDecideHolds();
      for (let i = 0; i < 5; i++) {
        if (!held[i]) this.hand[i] = this.deck.shift();
      }
      const evalRes = evaluatePokerHand(this.hand);
      this.statusText = evalRes.name;
      this.roundLocked = true;
      play('card');
      this.renderAll();
      const score = this._computeScore(evalRes);
      this._scheduleFinish(playerId, score, evalRes.name, 800);
    }, delay);
  }

  _botDecideHolds() {
    const counts = {};
    for (const c of this.hand) counts[c.rank] = (counts[c.rank] || 0) + 1;
    const holdsPair = this.hand.map((c) => counts[c.rank] >= 2);
    if (holdsPair.some((h) => h)) return holdsPair;
    return this.hand.map((c) => ['J', 'Q', 'K', 'A'].includes(c.rank));
  }

  // ---------------------------------------------------------------------------
  // Internal
  // ---------------------------------------------------------------------------
  _scheduleFinish(playerId, score, outcome, delayMs) {
    clearTimeout(this._finishTimer);
    if (delayMs <= 0) { this._finishTurn(playerId, score, outcome); return; }
    this._finishTimer = setTimeout(() => {
      if (this.destroyed) return;
      if (this.currentTurnId !== playerId) return;
      this._finishTurn(playerId, score, outcome);
    }, delayMs);
  }

  _finishTurn(playerId, score, outcome) {
    this.currentTurnId = null;
    this.currentPlayerIsMe = false;
    this.currentPlayerIsBot = false;
    this.onTurnEnd({
      playerId,
      score,
      action: outcome,
      hand: this.hand.map((c) => ({ suit: c.suit, rank: c.rank })),
      handLabel: outcome,
    });
    this.renderAll();
  }

  _computeScore(evalRes) {
    const base = evalRes?.score || 1000;
    const maxRank = this.hand.reduce((m, c) => Math.max(m, RANKS.indexOf(c.rank)), 0);
    return base + maxRank;
  }

  _buildShuffledDeck() {
    const deck = [];
    for (const suit of SUITS) for (const rank of RANKS) deck.push({ suit, rank });
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return deck;
  }

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------
  renderAll() {
    if (this.destroyed) return;

    this.table.setTop(`
      <div class="ct-shoe">
        <div>${getCardBackSVG(this.cardBack)}</div>
        <div>${getCardBackSVG(this.cardBack)}</div>
        <div>${getCardBackSVG(this.cardBack)}</div>
      </div>
      <div>
        <div class="ct-top-label">🃏 Video Poker</div>
        <div class="ct-pot">Meja ${this.betAmount.toLocaleString('id-ID')} 🪙</div>
      </div>
      <span class="ct-timer-pill">🎯 Giliran</span>`);

    this.table.setStatus(this.statusText);

    const hasCards = this.hand.length > 0;
    const interactive = this.currentPlayerIsMe && !this.roundLocked;

    if (this.currentPlayerIsMe && hasCards) {
      this.table.setCenter(`
        <div class="ct-poker-grid">
          ${this.hand.map((card, idx) => `
            <button data-hold="${idx}" data-vfx-card
                    class="ct-poker-slot ${this.held[idx] ? 'ct-held' : ''}">
              <div class="ct-card ${this._animIdx.has(idx) ? 'ct-deal' : ''}"
                   style="animation-delay:${this._animIdx.has(idx) ? idx * 80 : 0}ms">
                ${getCardFrontSVG(card.suit, card.rank)}
              </div>
              <span class="ct-hold-tag">${this.held[idx] ? 'HOLD' : 'TAP'}</span>
            </button>`).join('')}
        </div>`);
    } else if (this.currentPlayerIsBot