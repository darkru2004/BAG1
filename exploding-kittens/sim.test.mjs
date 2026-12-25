import {
  createRng, newGame, currentSeat, isOver, legalMoves, applyMove, result, check, viewFor, remoteMoveOK
} from './engine.js';
import { botChoose } from './ai.js';

function runMatch({ players, seed }) {
  const rng = createRng(seed);
  const s = newGame({ players, rng });
  let steps = 0;
  while (!isOver(s)) {
    const seat = currentSeat(s);
    const { move } = botChoose(s, players[seat].character, rng, { seat });
    applyMove(s, move, rng);
    steps++;
    if (steps > 1000) throw new Error(`무한 루프 의심 (seed=${seed}, n=${players.length})`);
  }
  check(s);
  return { state: s, res: result(s), steps };
}

console.log('=== 1) 인원별 규칙 불변식 검증 (2/3/4인 각 200판 = 600판) ===');
for (const n of [2, 3, 4]) {
  let totalTurns = 0;
  const seatWins = Array(n).fill(0);
  for (let i = 0; i < 200; i++) {
    const players = Array.from({ length: n }, (_, k) => ({
      seat: k, type: 'ai',
      character: { id: `p${k}`, name: `P${k}`, skill: 5, traits: { aggression: 5, risk: 5, patience: 5, bluff: 5 } }
    }));
    const { state, res } = runMatch({ players, seed: 10000 + n * 1000 + i });
    totalTurns += state.turn;
    seatWins[state.winner]++;
    if (res.ranking.length !== n) throw new Error('순위 수 불일치');
  }
  console.log(`${n}인전 200판 PASS | 평균턴 ${(totalTurns / 200).toFixed(1)} | 좌석승수 [${seatWins.join(', ')}]`);
}

console.log('\n=== 2) 4인전 4티어 실력 서열 검증 (좌석 셔플 1,200판) ===');
const tierDefs = [
  { key: 'Lv1-2', skill: 1, wins: 0, games: 0 },
  { key: 'Lv3-4', skill: 4, wins: 0, games: 0 },
  { key: 'Lv5-7', skill: 6, wins: 0, games: 0 },
  { key: 'Lv8-10', skill: 10, wins: 0, games: 0 }
];
const shuffleRng = createRng(20261225);
for (let i = 0; i < 1200; i++) {
  const order = shuffleRng.shuffle([0, 1, 2, 3]);
  const players = order.map((tIdx, seat) => ({
    seat, type: 'ai', tier: tIdx,
    character: { id: `t${tIdx}`, name: tierDefs[tIdx].key, skill: tierDefs[tIdx].skill, traits: { aggression: 5, risk: 5, patience: 5, bluff: 5 } }
  }));
  const { state } = runMatch({ players, seed: 50000 + i });
  for (const p of players) tierDefs[p.tier].games++;
  tierDefs[players[state.winner].tier].wins++;
}
for (const t of tierDefs) {
  console.log(`${t.key.padEnd(7)}: 승률 ${((t.wins / t.games) * 100).toFixed(1)}% (${t.wins}/${t.games})`);
}

console.log('\n=== 3) 2인 맞대결 (Lv10 vs Lv3, 500판) ===');
let hiWins = 0;
for (let i = 0; i < 500; i++) {
  const swap = i % 2 === 1;
  const hi = { type: 'ai', tag: 'hi', character: { id: 'hi', skill: 10, traits: { aggression: 6, risk: 4, patience: 7, bluff: 7 } } };
  const lo = { type: 'ai', tag: 'lo', character: { id: 'lo', skill: 3, traits: { aggression: 5, risk: 6, patience: 4, bluff: 3 } } };
  const players = swap ? [lo, hi] : [hi, lo];
  const { state } = runMatch({ players, seed: 90000 + i });
  if (players[state.winner].tag === 'hi') hiWins++;
}
console.log(`Lv10 승률: ${((hiWins / 500) * 100).toFixed(1)}% (${hiWins}/500)`);

console.log('\n=== 4) 멀티플레이 마스킹 및 부정행동 차단 검증 ===');
const testRng = createRng(777);
const p2 = [
  { seat: 0, type: 'human', character: { id: 'h0', skill: 5, traits: {} } },
  { seat: 1, type: 'human', character: { id: 'h1', skill: 5, traits: {} } }
];
const ms = newGame({ players: p2, rng: testRng });
const view1 = viewFor(ms, 1);
if (view1.deck.some(x => x !== null)) throw new Error('덱 비공개 마스킹 실패');
if (view1.players[0].hand.some(x => x !== null)) throw new Error('상대 손패 마스킹 실패');
if (view1.players[1].hand.some(x => x === null)) throw new Error('내 손패 노출 실패');
const otherSeat = 1 - currentSeat(ms);
if (remoteMoveOK(ms, otherSeat, { t: 'draw' })) throw new Error('비차례 행동 차단 실패');
console.log('viewFor 마스킹 + 비차례 행동 거절 PASS');
