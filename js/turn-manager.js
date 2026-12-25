// js/turn-manager.js
// ============================================================================
// BattleEgg Portal - Turn Manager
// State machine giliran untuk mode turn_based.
//
// Perubahan:
//   - endTurn({ ..., holdMs = 700 }) — pengontrol jeda sebelum pindah giliran.
//     Dipakai app.js untuk menampung durasi overlay "kartu lawan terbuka".
//   - applyRemoteTurnEnd({ ..., holdMs }) — meneruskan holdMs ke endTurn.
// ============================================================================
export class TurnManager {
  constructor(cfg) {
    this.players = cfg.players.map((p) => ({ ...p, score: 0, finished: false }));
    this.order = this.players.map((p) => p.id);
    this.currentIdx = -1;
    this.turnSec = cfg.turnSec ?? 30;
    this.totalSec = cfg.totalSec ?? 300;
    this.totalRemaining = this.totalSec;
    this.turnRemaining = 0;

    this.onTurnStart = cfg.onTurnStart || (() => {});
    this.onTurnEnd = cfg.onTurnEnd || (() => {});
    this.onMatchEnd = cfg.onMatchEnd || (() => {});
    this.onTick = cfg.onTick || (() => {});
    this.onTimeout = cfg.onTimeout || (() => {});

    this._turnTimer = null;
    this._totalTimer = null;
    this._active = false;
    this.finished = false;
  }

  start() {
    if (this._active || this.finished) return;
    this._active = true;
    this._totalTimer = setInterval(() => {
      if (!this._active || this.finished) return;
      this.totalRemaining -= 1;
      this.onTick({ type: 'total', remaining: this.totalRemaining });
      if (this.totalRemaining <= 0) this.endMatch('timeout');
    }, 1000);
    this._advanceTurn();
  }

  stop() {
    this._active = false;
    clearInterval(this._turnTimer);
    clearInterval(this._totalTimer);
    this._turnTimer = null;
    this._totalTimer = null;
  }

  _advanceTurn() {
    if (!this._active || this.finished) return;
    clearInterval(this._turnTimer);

    let tries = 0;
    while (tries < this.order.length) {
      this.currentIdx = (this.currentIdx + 1) % this.order.length;
      const nextId = this.order[this.currentIdx];
      const nextPlayer = this.players.find((p) => p.id === nextId);
      if (nextPlayer && !nextPlayer.finished) break;
      tries += 1;
    }

    const pid = this.order[this.currentIdx];
    const player = this.players.find((p) => p.id === pid);
    if (!player || player.finished) {
      this.endMatch('all_finished');
      return;
    }

    this.turnRemaining = this.turnSec;
    this.onTurnStart(pid, this.turnRemaining);
    this.onTick({ type: 'turn', remaining: this.turnRemaining });

    this._turnTimer = setInterval(() => {
      if (!this._active || this.finished) return;
      this.turnRemaining -= 1;
      this.onTick({ type: 'turn', remaining: this.turnRemaining });
      if (this.turnRemaining <= 0) {
        clearInterval(this._turnTimer);
        this.onTimeout(pid);
      }
    }, 1000);
  }

  /**
   * @param {string} playerId
   * @param {object} opt
   * @param {number|null} opt.score
   * @param {string} opt.action
   * @param {number} [opt.holdMs=700]  jeda sebelum lanjut giliran berikutnya
   */
  endTurn(playerId, { score = null, action = 'done', holdMs = 700 } = {}) {
    if (!this._active || this.finished) return false;
    const pid = this.order[this.currentIdx];
    if (pid !== playerId) return false;

    const player = this.players.find((p) => p.id === playerId);
    if (player) {
      if (typeof score === 'number') player.score = score;
      player.finished = true;
    }
    clearInterval(this._turnTimer);
    this.onTurnEnd(playerId, { score: player?.score, action });

    const allDone = this.players.every((p) => p.finished);
    if (allDone) {
      this.endMatch('all_finished');
      return true;
    }
    const wait = Math.max(150, Number(holdMs) || 700);
    setTimeout(() => this._advanceTurn(), wait);
    return true;
  }

  applyRemoteTurnEnd({ playerId, score, action, holdMs } = {}) {
    if (!this._active || this.finished) return false;
    const player = this.players.find((p) => p.id === playerId);
    if (!player || player.finished) return false;
    const pid = this.order[this.currentIdx];
    if (pid !== playerId) return false;
    return this.endTurn(playerId, { score, action, holdMs });
  }

  endMatch(reason = 'all_finished') {
    if (this.finished) return;
    this.finished = true;
    this._active = false;
    clearInterval(this._turnTimer);
    clearInterval(this._totalTimer);

    const sorted = [...this.players].sort((a, b) => {
      if ((b.score || 0) !== (a.score || 0)) return (b.score || 0) - (a.score || 0);
      return 0;
    });
    const winner = sorted[0] || null;

    this.onMatchEnd(winner?.id || null, {
      reason,
      scores: this.players.map((p) => ({
        id: p.id,
        username: p.username,
        score: p.score,
        finished: p.finished,
      })),
    });
  }

  getCurrentId() {
    if (!this._active || this.finished) return null;
    return this.order[this.currentIdx] || null;
  }
  getCurrentPlayer() {
    const id = this.getCurrentId();
    return this.players.find((p) => p.id === id) || null;
  }
  getPlayer(id) {
    return this.players.find((p) => p.id === id) || null;
  }
  getState() {
    return {
      currentId: this.getCurrentId(),
      turnRemaining: this.turnRemaining,
      totalRemaining: this.totalRemaining,
      finished: this.finished,
      players: this.players.map((p) => ({
        id: p.id,
        username: p.username,
        score: p.score,
        finished: p.finished,
      })),
    };
  }
}