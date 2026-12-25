// 폭발 고양이 (Exploding Kittens) — BA S2 V1.6 온라인 멀티플레이 E2E 검수
// 1 호스트(seat 0) + 3 게스트(seat 1,2,3) 4인 풀방 기준.
// 실제 중계 서버 대신 동일 규격 메모리 릴레이로 봉투/권한/마스킹/64KiB/재접속을 전수 검증.

import assert from 'node:assert/strict';
import {
  createRng, newGame, currentSeat, isOver, legalMoves, applyMove, result, check, viewFor, remoteMoveOK
} from './engine.js';
import { botChoose } from './ai.js';

const PROTOCOL_VERSION = 1;
const MAX_ENVELOPE_BYTES = 65536;
const MATCH_ID = 'net-e2e-4p-20261225';

function makeEnvelope(type, payload) {
  const env = { type, protocolVersion: PROTOCOL_VERSION, payload };
  const bytes = new TextEncoder().encode(JSON.stringify(env)).length;
  assert.ok(bytes <= MAX_ENVELOPE_BYTES, `봉투 크기 초과: ${bytes}B > 64KiB (${type})`);
  return { env, bytes };
}

function assertMasked(view, seat, fullState) {
  assert.equal(view.humanSeat, seat, 'view.humanSeat 불일치');
  assert.ok(view.deck.every(c => c === null), `seat ${seat}에게 덱 카드가 노출됨!`);
  assert.ok(view.removed.every(c => c === null), `seat ${seat}에게 제외 카드가 노출됨!`);
  view.players.forEach((p, i) => {
    if (i !== seat) {
      assert.ok(p.hand.every(c => c === null), `seat ${seat}에게 상대(${i}) 손패가 노출됨!`);
    } else {
      assert.deepEqual(p.hand, fullState.players[i].hand, `seat ${seat} 본인 손패 불일치`);
    }
  });
  view.memory.forEach((m, i) => {
    if (i !== seat) assert.equal(m.length, 0, `seat ${seat}에게 상대(${i}) memory 노출됨!`);
  });
  if (fullState.current !== seat) {
    assert.equal(view.peek, null, `seat ${seat}에게 남의 peek 노출됨!`);
  }
  for (const e of view.ev || []) {
    if (e.k === 'draw' && e.seat !== seat) assert.equal(e.id, null, `seat ${seat}에게 남의 draw id 노출됨!`);
    if (e.k === 'give' && e.seat !== seat && e.to !== seat) assert.equal(e.id, null, `seat ${seat}에게 타인 give id 노출됨!`);
    if (e.k === 'steal' && e.seat !== seat && e.from !== seat) assert.equal(e.id, null, `seat ${seat}에게 타인 steal id 노출됨!`);
  }
}

// 1) READY & START 계약 확인 (호스트만 real seed, 게스트는 seed=0)
const players = [0, 1, 2, 3].map(seat => ({ seat, type: 'human', character: null }));
const ready = makeEnvelope('READY', { gameId: 'exploding-kittens', gameVersion: '2.0.0', networkVersion: 1 });
assert.equal(ready.env.payload.networkVersion, 1);

const hostRng = createRng(20261225);
const hostState = newGame({ players, rng: hostRng });
const guestViews = [null, null, null, null];
const seenActionIds = new Set();
let maxBytes = ready.bytes;
let totalPackets = 0;

function hostBroadcast() {
  for (let seat = 1; seat < 4; seat++) {
    const v = viewFor(hostState, seat);
    assertMasked(v, seat, hostState);
    const { bytes } = makeEnvelope('NET_SEND', {
      matchId: MATCH_ID, to: seat, data: { t: 'view', rev: hostState.rev, state: v }
    });
    if (bytes > maxBytes) maxBytes = bytes;
    totalPackets++;
    guestViews[seat] = { rev: hostState.rev, state: v };
  }
}

function hostReceiveMove(from, data) {
  if (data.t === 'syncReq') {
    const v = viewFor(hostState, from);
    assertMasked(v, from, hostState);
    guestViews[from] = { rev: hostState.rev, state: v };
    return 'resync';
  }
  if (data.actionId) {
    if (seenActionIds.has(data.actionId)) return 'dup-rejected';
    seenActionIds.add(data.actionId);
  }
  if (data.rev != null && data.rev !== hostState.rev) {
    const v = viewFor(hostState, from);
    guestViews[from] = { rev: hostState.rev, state: v };
    return 'stale-rejected';
  }
  if (!remoteMoveOK(hostState, from, data.move)) return 'illegal-rejected';
  applyMove(hostState, data.move, hostRng);
  hostBroadcast();
  return 'accepted';
}

// 초기 동기화 (게스트 3명 syncReq)
for (let s = 1; s <= 3; s++) {
  assert.equal(hostReceiveMove(s, { t: 'syncReq' }), 'resync');
}

// 2) 비차례 / 불법 행동 거절 검증
const wrongSeat = (currentSeat(hostState) + 1) % 4 || 1;
const safeWrong = wrongSeat === currentSeat(hostState) ? ((wrongSeat + 1) % 4 || 1) : wrongSeat;
assert.equal(
  hostReceiveMove(safeWrong, { t: 'move', actionId: 'bad-turn-1', rev: hostState.rev, move: { t: 'draw' } }),
  'illegal-rejected',
  '비차례 행동이 통과됨'
);
assert.equal(
  hostReceiveMove(currentSeat(hostState), { t: 'move', actionId: 'bad-move-1', rev: hostState.rev, move: { t: 'fake_cheat' } }),
  'illegal-rejected',
  '불법 행동이 통과됨'
);

// 3) 오래된 rev 거절 + 재동기화 검증
const curSeat0 = currentSeat(hostState);
assert.equal(
  hostReceiveMove(curSeat0, { t: 'move', actionId: 'stale-1', rev: hostState.rev - 1, move: { t: 'draw' } }),
  'stale-rejected',
  '오래된 revision 행동이 통과됨'
);

// 4) 중복 actionId 거절 검증
const firstMove = legalMoves(hostState).find(m => m.t === 'draw') || legalMoves(hostState)[0];
const dupId = 'dup-test-id-001';
assert.equal(
  hostReceiveMove(curSeat0, { t: 'move', actionId: dupId, rev: hostState.rev, move: firstMove }),
  'accepted'
);
assert.equal(
  hostReceiveMove(curSeat0, { t: 'move', actionId: dupId, rev: hostState.rev, move: firstMove }),
  'dup-rejected',
  '중복 actionId가 통과됨'
);

// 5) 중간 재접속 시뮬레이션 (게스트 2번 상태 날린 뒤 syncReq)
guestViews[2] = null;
assert.equal(hostReceiveMove(2, { t: 'syncReq' }), 'resync');
assert.equal(guestViews[2].rev, hostState.rev);
assertMasked(guestViews[2].state, 2, hostState);

// 6) 4인 풀방 경기 끝까지 자동 진행 + 매 턴 마스킹 + 64KiB 검증
let steps = 0;
const moveRng = createRng(999);
while (!isOver(hostState)) {
  const seat = currentSeat(hostState);
  const { move } = botChoose(hostState, { skill: 6, traits: { aggression: 5, risk: 5, patience: 5, bluff: 5 } }, moveRng, { seat });
  const req = makeEnvelope('NET_SEND', {
    matchId: MATCH_ID, to: 0,
    data: { t: 'move', actionId: `m-${steps}-${seat}`, rev: hostState.rev, move }
  });
  if (req.bytes > maxBytes) maxBytes = req.bytes;
  totalPackets++;
  const status = hostReceiveMove(seat, req.env.payload.data);
  assert.equal(status, 'accepted', `정상 수 거절됨: ${status}`);
  steps++;
  assert.ok(steps < 1000, '무한 루프 감지');
}
check(hostState);

// 7) RESULT / ACK 검증
const finalRes = result(hostState);
assert.equal(finalRes.ranking.length, 4);
const resEnv = makeEnvelope('RESULT', {
  matchId: MATCH_ID, gameId: 'exploding-kittens', gameVersion: '2.0.0',
  status: 'completed', ranking: finalRes.ranking, durationMs: 12345
});
const ackEnv = makeEnvelope('ACK', { matchId: MATCH_ID });
assert.equal(ackEnv.env.payload.matchId, resEnv.env.payload.matchId);

console.log('=== EXPLODING KITTENS S2 V1.6 NETWORK E2E PASS ===');
console.log(`- 총 턴/수: ${hostState.turn}턴 / ${steps}수`);
console.log(`- 전송 패킷: ${totalPackets}건 | 최대 봉투 크기: ${maxBytes}B / 65536B (${((maxBytes / 65536) * 100).toFixed(1)}%)`);
console.log(`- 비공개 마스킹(덱/제외/상대손패/기억/미래보기/사건): 전 턴 PASS`);
console.log(`- 방어 검수(비차례/불법/stale rev/중복 actionId/중간 재접속/RESULT-ACK): 전체 PASS`);
