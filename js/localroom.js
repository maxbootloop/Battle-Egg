// ============================================================================
// BattleEgg Portal - Room lokal lintas-tab (BroadcastChannel + localStorage)
// Antarmuka sengaja menyerupai channel Supabase Realtime agar lobby seragam.
// ============================================================================
const PREFIX = 'battleegg_localroom_';
const STALE_MS = 9000;
const BEAT_MS = 3000;

function roomKey(code) { return PREFIX + code; }
function readRoom(code) {
  try { return JSON.parse(localStorage.getItem(roomKey(code)) || 'null'); } catch { return null; }
}
function writeRoom(code, data) {
  try { localStorage.setItem(roomKey(code), JSON.stringify(data)); } catch { /* quota */ }
}
export function localRoomExists(code) { return Boolean(readRoom(code)); }
export function createLocalRoom(code, meta) {
  const data = { code, ...meta, created_at: Date.now(), members: {} };
  writeRoom(code, data);
  return data;
}
export function getLocalRoom(code) { return readRoom(code); }

export function openLocalChannel(code, meId) {
  const bcName = `battleegg-room-${code}`;
  const bc = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(bcName) : null;
  const presenceHandlers = [];
  const broadcastHandlers = new Map();
  let closed = false;
  let myPayload = null;

  const freshMembers = () => {
    const room = readRoom(code);
    const out = {};
    if (!room?.members) return out;
    const now = Date.now();
    for (const [id, entry] of Object.entries(room.members)) {
      if (now - entry.ts <= STALE_MS) out[id] = [entry.payload];
    }
    return out;
  };
  const firePresence = () => { if (!closed) presenceHandlers.forEach((h) => h()); };

  const touch = () => {
    if (closed || !myPayload) return;
    const room = readRoom(code) || createLocalRoom(code, {});
    room.members = room.members || {};
    room.members[meId] = { payload: myPayload, ts: Date.now() };
    const now = Date.now();
    for (const [id, e] of Object.entries(room.members)) {
      if (now - e.ts > STALE_MS * 3) delete room.members[id];
    }
    writeRoom(code, room);
    bc?.postMessage({ kind: 'presence' });
    firePresence();
  };

  const onStorage = (e) => { if (e.key === roomKey(code)) firePresence(); };
  window.addEventListener('storage', onStorage);
  if (bc) bc.onmessage = (ev) => {
    const msg = ev.data || {};
    if (msg.kind === 'presence') firePresence();
    else if (msg.kind === 'broadcast') {
      (broadcastHandlers.get(msg.event) || []).forEach((h) => h({ payload: msg.payload }));
    }
  };
  const beat = setInterval(touch, BEAT_MS);
  const onUnload = () => {
    const room = readRoom(code);
    if (room?.members?.[meId]) { delete room.members[meId]; writeRoom(code, room); bc?.postMessage({ kind: 'presence' }); }
  };
  window.addEventListener('beforeunload', onUnload);

  return {
    kind: 'local',
    on(type, filter, cb) {
      if (type === 'presence') presenceHandlers.push(cb);
      else if (type === 'broadcast') {
        const ev = filter?.event;
        if (!broadcastHandlers.has(ev)) broadcastHandlers.set(ev, []);
        broadcastHandlers.get(ev).push(cb);
      }
      return this;
    },
    subscribe(cb) { setTimeout(() => { if (!closed) cb('SUBSCRIBED'); }, 0); return this; },
    async track(payload) { myPayload = { ...payload }; touch(); return 'ok'; },
    presenceState() { return freshMembers(); },
    async send({ event, payload }) { bc?.postMessage({ kind: 'broadcast', event, payload }); return 'ok'; },
    async remove() {
      closed = true;
      clearInterval(beat);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('beforeunload', onUnload);
      onUnload();
      bc?.close();
    },
  };
}