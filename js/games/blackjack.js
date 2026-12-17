// ============================================================================
// BattleEgg Portal - Blackjack di Meja Kasino (CasinoTable / Higgs-Domino style)
// Mekanik tetap: Win +15%, Blackjack 21 +25%, Push +5%, 3 Win Streak = Attack
// ============================================================================
import { getCardFrontSVG, getCardBackSVG } from '../assets/cards.js';
import { getEggSVG } from '../assets/eggs.js';
import { play } from '../assets/sound.js';
import { CasinoTable } from './table.js';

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
  constructor(container, opts) {
    const { seed, cardBack = 'classic', onProgress, onCombo, onComboAttack, onWin } = opts;
    this.rng = createMulberry32(seed);
    this.cardBack = cardBack;
    this.onProgress = onProgress;
    this.onCombo = onCombo;
    this.onComboAttack = onComboAttack;
    this.onWin = onWin;
    this.meId = opts.meId;
    this.progress = 0;
    this.winStreak = 0;
    this.playerHand = [];
    this.dealerScore = 17;
    this.dealerCard = null;
    this.roundLocked = false;
    this.statusText = 'Pilih HIT atau STAND!';
    this.destroyed = false;
    this._nextT = null;
    this._winT = null;
    this.table = new CasinoTable(container, { ...opts, miniCards: 2 });
    this.startRound();
  }
  destroy() {
    this.destroyed = true;
    clearTimeout(this._nextT);
    clearTimeout(this._winT);
    this.table.destroy();
  }
  syncPlayers(players) { this.table.syncPlayers(players); }
  handleTableEvent(payload) { this.table.handleRemote(payload); }
  notifyAttack(fromId) { this.table.notifyAttack(fromId); }
  drawCard() {
    return { suit: SUITS[Math.floor(this.rng() * SUITS.length)], rank: RANKS[Math.floor(this.rng() * RANKS.length)] };
  }
  shuffleBoard() {
    if (this.destroyed || this.roundLocked) return;
    this.playerHand = [this.drawCard(), this.drawCard()];
    this.statusText = '🌀 Kartu diacak oleh lawan!';
    this.renderAll(true);
  }
  startRound() {
    if (this.destroyed) return;
    this.roundLocked = false;
    this.dealerScore = 17 + Math.floor(this.rng() * 4);
    this.dealerCard = this.drawCard();
    this.playerHand = [this.drawCard(), this.drawCard()];
    play('card');
    if (calcHandValue(this.playerHand) === 21) { this.resolveRound('blackjack'); return; }
    this.statusText = `Kalahkan Bandar (${this.dealerScore})!`;
    this.renderAll(true);
  }
  hit() {
    if (this.destroyed || this.roundLocked) return;
    play('card');
    this.playerHand.push(this.drawCard());
    const val = calcHandValue(this.playerHand);
    if (val > 21) this.resolveRound('bust');
    else if (val === 21) this.stand();
    else this.renderAll(false, this.playerHand.length - 1);
  }
  stand() {
    if (this.destroyed || this.roundLocked) return;
    const val = calcHandValue(this.playerHand);
    if (val > this.dealerScore) this.resolveRound('win');
    else if (val === this.dealerScore) this.resolveRound('push');
    else this.resolveRound('lose');
  }
  resolveRound(outcome) {
    this.roundLocked = true;
    let gain = 0;
    if (outcome === 'blackjack') { gain = 25; this.winStreak += 1; this.statusText = '🌟 BLACKJACK 21! (+25%)'; }
    else if (outcome === 'win') { gain = 15; this.winStreak += 1; this.statusText = '🎉 MENANG RONDE! (+15%)'; }
    else if (outcome === 'push') { gain = 5; this.statusText = '🤝 SERI / PUSH! (+5%)'; }
    else if (outcome === 'bust') { this.winStreak = 0; this.statusText = '💥 BUST (>21)! (+0%)'; }
    else { this.winStreak = 0; this.statusText = '😅 KALAH DARI BANDAR! (+0%)'; }
    if (gain > 0) { play('coin'); this.table.floatText(this.meId, `+${gain}%`, 'good'); }
    else play('bad');
    if (this.winStreak >= 3) { this.winStreak = 0; this.onComboAttack?.(); }
    this.progress = Math.min(100, this.progress + gain);
    this.onCombo?.(this.winStreak, 3);
    this.onProgress?.(this.progress);
    this.renderAll(false);
    if (this.progress >= 100) {
      this.table.floatText(this.meId, '🏁 FINIS!', 'gold');
      this._winT = setTimeout(() => { if (!this.destroyed) this.onWin?.(); }, 450);
      return;
    }
    this._nextT = setTimeout(() => this.startRound(), 950);
  }
  renderAll(dealAnim = false, onlyIdx = null) {
    if (this.destroyed) return;
    const pVal = calcHandValue(this.playerHand);
    this.table.setTop(`
      <div class="ct-dealer-av"><div>${getEggSVG(5, '#FFFDF7', '#B7791F')}</div></div>
      <div><div class="ct-top-label">🎩 Bandar</div><div style="font:800 11px 'Nunito'">BattleEgg Casino</div></div>
      <span class="ct-score-badge">${this.dealerScore}</span>
      <div class="ct-top-cards">
        <div>${getCardBackSVG(this.cardBack)}</div>
        <div>${this.dealerCard ? getCardFrontSVG(this.dealerCard.suit, this.dealerCard.rank) : ''}</div>
      </div>`);
    this.table.setStatus(this.statusText);
    this.table.setCenter(`
      <div class="ct-hand">
        ${this.playerHand.map((c, i) => {
          const anim = dealAnim || (onlyIdx === i);
          return `<div data-vfx-card class="ct-card ${anim ? 'ct-deal' : ''}" style="animation-delay:${anim ? i * 90 : 0}ms">${getCardFrontSVG(c.suit, c.rank)}</div>`;
        }).join('')}
      </div>
      <span class="ct-total">Kartu Kamu: ${pVal}</span>`);
    this.table.setControls(`
      <button id="bj-hit" ${this.roundLocked ? 'disabled' : ''} class="ct-action ct-action-hit">➕ HIT</button>
      <button id="bj-stand" ${this.roundLocked ? 'disabled' : ''} class="ct-action ct-action-stand">✋ STAND</button>`);
    this.table.actionsEl.querySelector('#bj-hit')?.addEventListener('click', () => this.hit());
    this.table.actionsEl.querySelector('#bj-stand')?.addEventListener('click', () => this.stand());
  }
}