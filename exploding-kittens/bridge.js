// 폭발 고양이 (Exploding Kittens) — BA S2 V1.8 최소 연결 계약 (postMessage v1 + 온라인 멀티 v1)
// 외부 SDK 의존성 0개. 부모 아카이브 없이 직접 열어도 기본 AI로 단독 실행됨.

export const PROTOCOL_VERSION = 1;
export const NETWORK_VERSION = 1;
export const GAME_ID = 'exploding-kittens';
export const GAME_VERSION = '2.0.2';

export const DEFAULT_PLAYERS = [
  { seat: 0, type: 'human', character: null, profile: { name: '나', portrait: null } },
  {
    seat: 1, type: 'ai',
    character: {
      id: 'ek-bot-1', name: '냥이대장', portrait: null, skill: 8,
      traits: { aggression: 8, risk: 4, patience: 7, bluff: 7 },
      lines: { start: ['폭탄 맛 좀 볼래?'], good: ['계획대로야.'], bad: ['젠장, 이건 아닌데!'], win: ['최후의 생존자는 나다!'], lose: ['다음엔 안 봐줘.'] }
    }
  },
  {
    seat: 2, type: 'ai',
    character: {
      id: 'ek-bot-2', name: '달콤단팥', portrait: null, skill: 5,
      traits: { aggression: 4, risk: 5, patience: 6, bluff: 5 },
      lines: { start: ['사이좋게 폭탄 피하자~'], good: ['휴, 살았다!'], bad: ['어머, 깜짝이야!'], win: ['야호, 이겼다!'], lose: ['아쉽다~'] }
    }
  },
  {
    seat: 3, type: 'ai',
    character: {
      id: 'ek-bot-3', name: '폭탄마', portrait: null, skill: 3,
      traits: { aggression: 7, risk: 8, patience: 2, bluff: 4 },
      lines: { start: ['다 터져버려라!'], good: ['크하하!'], bad: ['내 폭탄이?!'], win: ['폭발 예술의 승리!'], lose: ['쾅...'] }
    }
  }
];

const DONE_IDS_KEY = 'ba_s2_ek_done_ids_v1';
function loadDoneIds() {
  try {
    const arr = JSON.parse(localStorage.getItem(DONE_IDS_KEY) || '[]');
    return Array.isArray(arr) ? arr.slice(-50) : [];
  } catch { return []; }
}
function markDoneId(id) {
  if (!id || String(id).startsWith('local-')) return;
  try {
    const set = new Set(loadDoneIds());
    set.add(id);
    localStorage.setItem(DONE_IDS_KEY, JSON.stringify([...set].slice(-50)));
  } catch {}
}
function isDoneId(id) {
  return !!id && loadDoneIds().includes(id);
}

function validEnvelope(data) {
  return data && typeof data === 'object' && data.protocolVersion === PROTOCOL_VERSION && typeof data.type === 'string';
}

function resolveInitialOrigin() {
  try {
    if (document.referrer) {
      const refOrigin = new URL(document.referrer).origin;
      if (refOrigin && refOrigin !== 'null') return refOrigin;
    }
  } catch {}
  try {
    if (location.origin && location.origin !== 'null') return location.origin;
  } catch {}
  return null;
}

export function createArchiveBridge({ onStart, onAck, onNetReceive, onNetStatus, onNetError }) {
  const isEmbedded = window.parent && window.parent !== window;
  let parentOrigin = resolveInitialOrigin();
  let originLocked = false;
  let currentMatchId = null;
  let pendingResult = null;
  let ackReceived = false;
  let ackRetryTimer = null;

  const post = (type, payload) => {
    if (!isEmbedded) return false;
    if (!parentOrigin) return false;
    try {
      window.parent.postMessage({ type, protocolVersion: PROTOCOL_VERSION, payload }, parentOrigin);
      return true;
    } catch {
      return false;
    }
  };

  const handleMessage = ev => {
    if (!isEmbedded || ev.source !== window.parent) return;
    if (!validEnvelope(ev.data)) return;
    if (ev.origin && ev.origin !== 'null') {
      if (!originLocked) {
        parentOrigin = ev.origin;
        originLocked = true;
      } else if (ev.origin !== parentOrigin) {
        return;
      }
    }

    const { type, payload = {} } = ev.data;
    switch (type) {
      case 'START':
        if (payload.gameId && payload.gameId !== GAME_ID) return;
        if (payload.gameVersion && payload.gameVersion !== GAME_VERSION) {
          post('ERROR', { matchId: payload.matchId || '', code: 'VERSION_MISMATCH', message: `게임 버전 불일치 (요청:${payload.gameVersion}, 현재:${GAME_VERSION})` });
          return;
        }
        if (payload.matchId && (payload.matchId === currentMatchId || isDoneId(payload.matchId))) return;
        currentMatchId = payload.matchId || `local-${Date.now()}`;
        pendingResult = null;
        ackReceived = false;
        clearTimeout(ackRetryTimer);
        onStart?.(payload);
        break;
      case 'ACK':
        if (currentMatchId && payload.matchId && payload.matchId !== currentMatchId) return;
        ackReceived = true;
        markDoneId(payload.matchId || currentMatchId);
        pendingResult = null;
        clearTimeout(ackRetryTimer);
        onAck?.(payload);
        break;
      case 'NET_RECEIVE':
        if (currentMatchId && payload.matchId && payload.matchId !== currentMatchId) return;
        onNetReceive?.(payload);
        break;
      case 'NET_STATUS':
        if (currentMatchId && payload.matchId && payload.matchId !== currentMatchId) return;
        onNetStatus?.(payload);
        break;
      case 'NET_ERROR':
        if (currentMatchId && payload.matchId && payload.matchId !== currentMatchId) return;
        onNetError?.(payload);
        break;
    }
  };

  window.addEventListener('message', handleMessage);

  return {
    isEmbedded,
    hasActiveMatch: () => !!currentMatchId,
    isAcked: () => ackReceived,
    sendReady() {
      post('READY', { gameId: GAME_ID, gameVersion: GAME_VERSION, networkVersion: NETWORK_VERSION });
    },
    sendResult(res) {
      if (!currentMatchId) return;
      pendingResult = {
        matchId: currentMatchId,
        gameId: GAME_ID,
        gameVersion: GAME_VERSION,
        status: 'completed',
        ranking: res.ranking,
        durationMs: Math.max(0, Math.round(res.durationMs || 0))
      };
      ackReceived = false;
      post('RESULT', pendingResult);
      clearTimeout(ackRetryTimer);
      // ACK 미수신 시 3초 뒤 자동 1회 재전송
      ackRetryTimer = setTimeout(() => {
        if (pendingResult && !ackReceived) post('RESULT', pendingResult);
      }, 3000);
    },
    retryResult() {
      if (pendingResult && !ackReceived) return post('RESULT', pendingResult);
      return false;
    },
    sendError(code, message) {
      if (!currentMatchId) return;
      post('ERROR', { matchId: currentMatchId, code, message });
    },
    netSend(to, data) {
      if (!currentMatchId) return false;
      const envelope = {
        type: 'NET_SEND',
        protocolVersion: PROTOCOL_VERSION,
        payload: { matchId: currentMatchId, to, data }
      };
      // BA S2 V1.6 §3: 전송 한도는 봉투 포함 64KiB
      try {
        const bytes = new TextEncoder().encode(JSON.stringify(envelope)).length;
        if (bytes > 65536) {
          post('ERROR', { matchId: currentMatchId, code: 'PAYLOAD_TOO_LARGE', message: `전송 크기 초과 (${bytes}B)` });
          return false;
        }
      } catch {}
      return post('NET_SEND', envelope.payload);
    },
    destroy() {
      clearTimeout(ackRetryTimer);
      window.removeEventListener('message', handleMessage);
    }
  };
}
