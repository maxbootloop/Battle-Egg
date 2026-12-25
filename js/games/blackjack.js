// js/games/blackjack.js
// ============================================================================
// BattleEgg Portal - Speed Blackjack (Turn-Based)
// ============================================================================
import { getCardFrontSVG, getCardBackSVG } from '../assets/cards.js';
import { getEggSVG } from '../assets/eggs.js';
import { play } from '../assets/sound.js';
import { CasinoTable } from './table.js';
import { GAME_TUNING } from '../tuning.js';

const T = GAME_TUNING.blackjack;
const SUITS = ['hearts', 'diamonds', 'spades', 'clubs'];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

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
function calcHandValue(cards) {
  let total = 0, aces = 0;
  for (const c of cards) {
    if (c.rank === 'A') { total += 11; aces += 1; }
    else if (['J', 'Q', 'K'].includes(c.rank)) total += 10;
    else total += Number(c.rank);
  }
  while (total > 21 && aces > 0) { total -= 10; aces -= 1; }
  return total;
}

export class BattleBlackjackGame {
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
    this.playerHand = [];
    this.dealerHand = [];
    this.dealerRevealed = false;
    this.roundLocked = false;
    this.currentTurnId = null;
    this.currentPlayerIsMe = false;
    this.currentPlayerIsBot = false;
    this.statusText = '⏳ Menunggu giliran…';
    this.destroyed = false;

    this._botTimer = null;
    this._finishTimer = null;

    this.table = new CasinoTable(container, { ...opts, miniCards: 2 });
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
    this.dealerRevealed = false;

    if (this.currentPlayerIsMe || this.currentPlayerIsBot) {
      // Generate kartu hanya untuk giliran yang saya mainkan / simulasikan.
      // Giliran lawan manusia: kartu baru datang via event turn_end → overlay.
      this.deck = this._buildDeck();
      this.dealerHand = [this._draw(), this._draw()];
      this.playerHand = [this._draw(), this._draw()];
      play('card');

      const pVal = calcHandValue(this.playerHand);
      if (pVal === 21) {
        this.dealerRevealed = true;
        this.statusText = this._outcomeText('blackjack');
        this.roundLocked = true;
        this.renderAll();
        play('coin');
        const score = this._computeScore('blackjack');
        this._scheduleFinish(playerId, score, 'blackjack', this.currentPlayerIsMe ? 900 : 400);
        return;
      }
    } else {
      // Lawan manusia — kosongkan hand, tunggu event remote
      this.deck = [];
      this.dealerHand = [];
      this.playerHand = [];
      this.roundLocked = true;
    }

    this.statusText = this.currentPlayerIsMe
      ? 'Giliranmu! Pilih HIT atau STAND.'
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
      this.stand(true);
    } else if (this.currentPlayerIsBot && !this.roundLocked) {
      // Bot timeout langka — paksa skor 0.
      this._finishTurn(playerId, 0, 'timeout');
    }
    // Lawan manusia yang timeout akan ditangani kliennya sendiri (broadcast turn_end).
  }

  // ---------------------------------------------------------------------------
  // Aksi pemain (hanya saat giliran saya)
  // ---------------------------------------------------------------------------
  hit() {
    if (this.destroyed || this.roundLocked || !this.currentPlayerIsMe) return;
    play('card');
    this.playerHand.push(this._draw());
    const val = calcHandValue(this.playerHand);
    if (val > 21) this._resolveHuman('bust', false);
    else if (val === 21) this.stand(false);
    else this.renderAll();
  }

  stand(immediate = false) {
    if (this.destroyed || this.roundLocked || !this.currentPlayerIsMe) return;
    this.dealerRevealed = true;
    while (calcHandValue(this.dealerHand) < 17) this.dealerHand.push(this._draw());
    const pVal = calcHandValue(this.playerHand);
    const dVal = calcHandValue(this.dealerHand);
    let outcome;
    if (pVal > 21) outcome = 'bust';
    else if (dVal > 21 || pVal > dVal) outcome = 'win';
    else if (pVal === dVal) outcome = 'push';
    else outcome = 'lose';
    this._resolveHuman(outcome, immediate);
  }

  // ---------------------------------------------------------------------------
  // Internal
  // ---------------------------------------------------------------------------
  _resolveHuman(outcome, immediate) {
    if (!this.currentTurnId) return;
    const turnId = this.currentTurnId;
    this.roundLocked = true;
    this.dealerRevealed = true;
    this.statusText = this._outcomeText(outcome);
    if (outcome === 'win' || outcome === 'blackjack') play('coin');
    else play('bad');
    this.renderAll();
    const score = this._computeScore(outcome);
    this._scheduleFinish(turnId, score, outcome, immediate ? 0 : 900);
  }

  _scheduleBotPlay(playerId) {
    const delay = 900;
    this._botTimer = setTimeout(() => {
      if (this.destroyed || this.currentTurnId !== playerId) return;
      while (calcHandValue(this.playerHand) < 16) {
        this.playerHand.push(this._draw());
        if (calcHandValue(this.playerHand) > 21) break;
      }
      this.dealerRevealed = true;
      while (calcHandValue(this.dealerHand) < 17) this.dealerHand.push(this._draw());
      const pVal = calcHandValue(this.playerHand);
      const dVal = calcHandValue(this.dealerHand);
      let outcome;
      if (pVal > 21) outcome = 'bust';
      else if (dVal > 21 || pVal > dVal) outcome = 'win';
      else if (pVal === dVal) outcome = 'push';
      else outcome = 'lose';
      this.statusText = this._outcomeText(outcome);
      this.roundLocked = true;
      if (outcome === 'win' || outcome === 'blackjack') play('coin');
      else play('bad');
      this.renderAll();
      const score = this._computeScore(outcome);
      this._scheduleFinish(playerId, score, outcome, 700);
    }, delay);
  }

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
    // Payload lengkap — dipakai app.js untuk overlay "kartu lawan terbuka".
    this.onTurnEnd({
      playerId,
      score,
      action: outcome,
      hand: this.playerHand.map((c) => ({ suit: c.suit, rank: c.rank })),
      dealerHand: this.dealerHand.map((c) => ({ suit: c.suit, rank: c.rank })),
      handLabel: this._outcomeText(outcome),
    });
    this.renderAll();
  }

  _computeScore(outcome) {
    const handVal = calcHandValue(this.playerHand);
    switch (outcome) {
      case 'blackjack': return 10000 + handVal;
      case 'win':       return 5000 + handVal;
      case 'push':      return 2000 + handVal;
      case 'lose':      return 1000 + handVal;
      case 'bust':      return 500;
      default:          return 0;
    }
  }

  _outcomeText(outcome) {
    return {
      blackjack: '🌟 BLACKJACK 21!',
      win:       '🎉 MENANG!',
      push:      '🤝 PUSH (Seri)',
      lose:      '😅 Kalah dari Bandar',
      bust:      '💥 BUST (>21)',
    }[outcome] || outcome;
  }

  _buildDeck() {
    const deck = [];
    for (const suit of SUITS) for (const rank of RANKS) deck.push({ suit, rank });
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return deck;
  }
  _draw() {
    if (!this.deck.length) this.deck = this._buildDeck();
    return this.deck.pop();
  }

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------
  renderAll() {
    if (this.destroyed) return;

    const hasCards = this.playerHand.length > 0;
    const pVal = hasCards ? calcHandValue(this.playerHand) : 0;
    const dVal = this.dealerHand.length ? calcHandValue(this.dealerHand) : 0;

    const dealerCards = this.dealerHand.length < 2
      ? ''
      : this.dealerRevealed
        ? this.dealerHand.map((c) => `<div>${getCardFrontSVG(c.suit, c.rank)}</div>`).join('')
        : `<div>${getCardFrontSVG(this.dealerHand[0].suit, this.dealerHand[0].rank)}</div><div>${getCardBackSVG(this.cardBack)}</div>`;

    this.table.setTop(`
      <div class="ct-dealer-av"><div>${getEggSVG(5, '#FFFDF7', '#B7791F')}</div></div>
      <div><div class="ct-top-label">🎩 Bandar</div><div style="font:800 11px 'Nunito'">BattleEgg Casino</div></div>
      <span class="ct-score-badge">${this.dealerRevealed ? dVal : (this.dealerHand.length ? '?' : '—')}</span>
      <div class="ct-top-cards">${dealerCards}</div>`);

    this.table.setStatus(this.statusText);

    if (this.currentPlayerIsMe && hasCards) {
      this.table.setCenter(`
        <div class="ct-hand">
          ${this.playerHand.map((c, i) => `
            <div data-vfx-card class="ct-card ct-deal" style="animation-delay:${i * 90}ms">
              ${getCardFrontSVG(c.suit, c.rank)}
            </div>`).join('')}
        </div>
        <span class="ct-total">Kartu Kamu: ${pVal}</span>`);
    } else if (this.currentPlayerIsBot) {
      const p = this.players.find((pp) => pp.id === this.currentTurnId);
      this.table.setCenter(`
        <div style="text-align:center;font:800 14px 'Nunito';color:#718096;padding:20px 0">
          🎲 ${p?.username || 'Bot'} sedang bermain…
        </div>`);
    } else if (this.currentTurnId) {
      const p = this.players.find((pp) => pp.id === this.currentTurnId);
      this.table.setCenter(`
        <div style="text-align:center;font:800 14px 'Nunito';color:#718096;padding:20px 0">
          ⏳ Menunggu ${p?.username || 'Pemain'}…
        </div>`);
    } else {
      this.table.setCenter(`
        <div style="text-align:center;font:800 14px 'Nunito';color:#718096;padding:20px 0">
          ⏳ Menunggu giliran…
        </div>`);
    }

    const canAct = this.currentPlayerIsMe && !this.roundLocked;
    this.table.setControls(`
      <button id="bj-hit" ${!canAct ? 'disabled' : ''} class="ct-action ct-action-hit">➕ HIT</button>
      <button id="bj-stand" ${!canAct ? 'disabled' : ''} class="ct-action ct-action-stand">✋ STAND</button>`);

    this.table.actionsEl.querySelector('#bj-hit')?.addEventListener('click', () => this.hit());
    this.table.actionsEl.querySelector('#bj-stand')?.addEventListener('click', () => this.stand(false));
  }
}