// 폭발 고양이 (Exploding Kittens) — BA S2 V1.6 독립 게임 엔진
// S1 검증 코어(56장 보존, 불변식, viewFor 마스킹) 이식 + 시드 분리 RNG

export const TYPES = {
  exploding_kitten: { name: '폭발 고양이', count: 4, icon: '💣', color: '#e66a55', desc: '뽑으면 폭발!' },
  defuse:           { name: '폭탄 해체',   count: 6, icon: '🧯', color: '#88b971', desc: '폭탄을 해체해 생존' },
  attack:           { name: '공격',       count: 4, icon: '⚔️', color: '#ed9848', desc: '다음 사람에게 2턴' },
  skip:             { name: '건너뛰기',   count: 4, icon: '⏭️', color: '#609ed9', desc: '안 뽑고 턴 종료' },
  shuffle:          { name: '섞기',       count: 4, icon: '🔀', color: '#9484b8', desc: '뽑기 더미 섞기' },
  see_future:       { name: '미래 보기',   count: 5, icon: '🔮', color: '#d88db9', desc: '맨 위 3장 확인' },
  nope:             { name: '무효화',     count: 5, icon: '🛑', color: '#d96469', desc: '행동 하나 취소' },
  favor:            { name: '부탁',       count: 4, icon: '🎁', color: '#a5a0a8', desc: '상대가 1장 줌' },
  taco_cat:         { name: '타코 고양이', count: 4, icon: '🌮', color: '#e4be6a', desc: '같은 카드 조합' },
  watermelon_cat:   { name: '수박 고양이', count: 4, icon: '🍉', color: '#82ba99', desc: '같은 카드 조합' },
  potato_cat:       { name: '감자 고양이', count: 4, icon: '🥔', color: '#c4a17a', desc: '같은 카드 조합' },
  rainbow_cat:      { name: '무지개 고양이', count: 4, icon: '🌈', color: '#a9a2e5', desc: '같은 카드 조합' },
  beard_cat:        { name: '수염 고양이', count: 4, icon: '🧔', color: '#b0a7a0', desc: '같은 카드 조합' }
};

export const TYPE_IDS = Object.keys(TYPES);

export const DETAIL = {
  exploding_kitten: '이 카드를 뽑으면 폭발합니다. 해체 카드가 없으면 게임에서 탈락합니다.',
  defuse: '폭발 고양이를 뽑았을 때 자동으로 한 장 사용합니다. 살아남으면 폭발 고양이를 덱의 원하는 위치에 비밀리에 다시 넣습니다.',
  attack: '카드를 뽑지 않고 차례를 끝냅니다. 다음 사람은 2턴을 진행합니다. 공격받은 상태에서 다시 공격하면 남은 턴에 2턴을 더해 넘깁니다.',
  skip: '카드를 뽑지 않고 현재 1턴을 끝냅니다. 공격으로 여러 턴을 받았다면 1턴만 줄어듭니다.',
  shuffle: '뽑기 더미를 무작위로 섞습니다. 이전 미래 보기 기억은 모두 사라집니다.',
  see_future: '뽑기 더미 맨 위 3장(또는 남은 카드 전부)을 혼자 확인합니다. 순서는 바뀌지 않습니다.',
  nope: '다른 행동 카드나 조합을 취소합니다. 무효화도 다시 무효화할 수 있습니다. 폭발과 해체는 취소할 수 없습니다.',
  favor: '상대 한 명을 고르면 그 사람이 자기 손패에서 줄 카드 한 장을 선택합니다.'
};

const CAT_DETAIL = '혼자서는 효과가 없습니다. 같은 이름의 카드 2장(무작위 1장 강탈) 또는 3장(원하는 카드 지목 강탈)을 모아 사용합니다.';
export const detailOf = t => DETAIL[t] || CAT_DETAIL;
export const typeOf = id => id.slice(0, id.lastIndexOf('_'));
export const numOf = id => +id.slice(id.lastIndexOf('_') + 1);
export const fullDeck = () => TYPE_IDS.flatMap(t => Array.from({ length: TYPES[t].count }, (_, i) => `${t}_${String(i + 1).padStart(2, '0')}`));
export const ACTIONS = ['attack', 'skip', 'shuffle', 'see_future', 'favor'];
export const actionName = t => (t === 'combo2' ? '2장 조합' : t === 'combo3' ? '3장 조합' : TYPES[t] ? TYPES[t].name : t);

// ---------- 시드 기반 결정론적 PRNG (결과 RNG 분리용) ----------
export function createRng(seed = 1) {
  let a = (Number(seed) >>> 0) || 0x9e3779b9;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: n => Math.floor(next() * n),
    pick: arr => arr[Math.floor(next() * arr.length)],
    shuffle: arr => {
      const out = arr.slice();
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    }
  };
}

// ---------- 핵심 유틸 ----------
export const P = (s, seat) => s.players[seat];
export const aliveSeats = s => s.players.map((p, i) => (p.alive ? i : -1)).filter(i => i >= 0);
export const nextAlive = (s, seat) => {
  const order = Array.isArray(s.turnOrder) && s.turnOrder.length === s.n
    ? s.turnOrder
    : Array.from({ length: s.n }, (_, i) => i);
  const startIdx = order.indexOf(seat);
  if (startIdx >= 0) {
    for (let step = 1; step <= order.length; step++) {
      const cand = order[(startIdx + step) % order.length];
      if (s.players[cand].alive) return cand;
    }
  }
  let cur = seat;
  do cur = (cur + 1) % s.n; while (!s.players[cur].alive);
  return cur;
};
export const countType = (hand, t) => hand.reduce((k, id) => k + (typeOf(id) === t ? 1 : 0), 0);
const takeType = (hand, t) => {
  const i = hand.findIndex(id => typeOf(id) === t);
  return i < 0 ? null : hand.splice(i, 1)[0];
};
export const targetsOf = s => aliveSeats(s).filter(i => i !== s.current && s.players[i].hand.length > 0);
const ev = (s, e) => s.ev.push(e);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function currentSeat(s) {
  if (s.phase === 'react') return s.action.respond;
  if (s.phase === 'gift') return s.gift.from;
  return s.current;
}

export function newGame({ players, rng }) {
  const n = players.length;
  if (n < 2 || n > 4) throw new Error('폭발 고양이는 2~4인 지원');
  const all = fullDeck();
  const bombs = all.filter(id => typeOf(id) === 'exploding_kitten');
  const def = all.filter(id => typeOf(id) === 'defuse');
  let other = all.filter(id => !['exploding_kitten', 'defuse'].includes(typeOf(id)));

  // 각자 해체 1장 + 나머지 7장 배분 후 남은 해체 2장 + 폭탄 (인원-1)장 투입
  const ps = players.map(() => ({ alive: true, hand: [def.shift()] }));
  other = rng.shuffle(other);
  for (const p of ps) p.hand.push(...other.splice(0, 7));
  other.push(...def.splice(0, 2), ...bombs.splice(0, n - 1));
  const removed = [...def, ...bombs];

  const turnOrder = n >= 3
    ? rng.shuffle(Array.from({ length: n }, (_, i) => i))
    : (rng.int(2) === 0 ? [0, 1] : [1, 0]);
  const hs = players.findIndex(p => p.type === 'human' || p.human);
  const s = {
    v: 1,
    n,
    turnOrder,
    humanSeat: hs,
    players: ps,
    deck: rng.shuffle(other),
    discard: [],
    removed,
    pending: null,
    phase: 'turn',
    current: turnOrder[0],
    turnsLeft: 1,
    attacked: false,
    turn: 1,
    action: null,
    peek: null,
    gift: null,
    memory: players.map(() => []), // 좌석별 자신이 본 덱 맨 위 카드 종류(null=모름)
    out: [],
    winner: null,
    moves: 0,
    rev: 0,
    ev: []
  };
  check(s);
  return s;
}

function finishTurn(s, dead = false) {
  const alive = aliveSeats(s);
  if (alive.length === 1) {
    s.winner = alive[0];
    s.phase = 'over';
    ev(s, { k: 'win', seat: alive[0] });
    return;
  }
  if (!dead && s.turnsLeft > 1) {
    s.turnsLeft--;
    s.turn++;
    ev(s, { k: 'again', seat: s.current, left: s.turnsLeft });
    return;
  }
  s.current = nextAlive(s, s.current);
  s.turnsLeft = 1;
  s.attacked = false;
  s.turn++;
  s.phase = 'turn';
  ev(s, { k: 'turn', seat: s.current });
}

function doDraw(s) {
  const seat = s.current;
  const p = P(s, seat);
  const id = s.deck.shift();
  if (!id) throw new Error('덱이 비었습니다');
  for (const m of s.memory) m.shift();

  if (typeOf(id) !== 'exploding_kitten') {
    p.hand.push(id);
    ev(s, { k: 'draw', seat, id });
    finishTurn(s);
    return;
  }

  ev(s, { k: 'bomb', seat, id });
  const d = takeType(p.hand, 'defuse');
  if (d) {
    s.discard.push(d);
    s.pending = id;
    s.phase = 'insert';
    ev(s, { k: 'defuse', seat, id: d });
    return;
  }
  s.discard.push(...p.hand.splice(0), id);
  p.alive = false;
  s.out.push(seat);
  ev(s, { k: 'out', seat });
  finishTurn(s, true);
}

function doInsert(s, pos) {
  const seat = s.current;
  s.deck.splice(pos, 0, s.pending);
  s.memory = s.memory.map((m, i) => {
    if (i !== seat) return [];
    const next = m.slice();
    while (next.length < pos) next.push(null);
    next.splice(pos, 0, 'exploding_kitten');
    return next;
  });
  s.pending = null;
  s.phase = 'turn';
  ev(s, { k: 'insert', seat });
  finishTurn(s);
}

function startAction(s, a) {
  s.action = { ...a, actor: s.current, respond: nextAlive(s, s.current), passes: 0, nopes: 0 };
  s.phase = 'react';
}

function resolveAction(s, rng) {
  const a = s.action;
  s.action = null;
  s.phase = 'turn';
  if (a.nopes % 2) {
    ev(s, { k: 'cancel', seat: a.actor, type: a.type });
    return;
  }
  switch (a.type) {
    case 'attack': {
      const turns = s.attacked ? s.turnsLeft + 2 : 2;
      s.current = nextAlive(s, s.current);
      s.turnsLeft = turns;
      s.attacked = true;
      s.turn++;
      ev(s, { k: 'attack', seat: a.actor, to: s.current, turns });
      break;
    }
    case 'skip':
      ev(s, { k: 'skip', seat: a.actor });
      finishTurn(s);
      break;
    case 'shuffle':
      s.deck = rng.shuffle(s.deck);
      s.memory = s.memory.map(() => []);
      ev(s, { k: 'shuffle', seat: a.actor });
      break;
    case 'see_future':
      s.peek = s.deck.slice(0, 3);
      s.memory[a.actor] = s.peek.map(typeOf);
      s.phase = 'peek';
      ev(s, { k: 'peek', seat: a.actor });
      break;
    case 'favor':
      if (!P(s, a.target).hand.length) {
        ev(s, { k: 'nothing', seat: a.actor, from: a.target });
        break;
      }
      s.gift = { from: a.target, to: a.actor };
      s.phase = 'gift';
      break;
    case 'combo2':
    case 'combo3': {
      const from = P(s, a.target);
      const to = P(s, a.actor);
      const ix = a.type === 'combo2'
        ? (from.hand.length ? rng.int(from.hand.length) : -1)
        : from.hand.findIndex(id => typeOf(id) === a.wanted);
      if (ix >= 0) {
        const id = from.hand.splice(ix, 1)[0];
        to.hand.push(id);
        ev(s, { k: 'steal', seat: a.actor, from: a.target, id, named: a.type === 'combo3' });
      } else {
        ev(s, { k: 'nothing', seat: a.actor, from: a.target, wanted: a.wanted });
      }
      break;
    }
    default:
      throw new Error('알 수 없는 행동: ' + a.type);
  }
}

export function legalMoves(s) {
  if (s.phase === 'over') return [];
  const seat = currentSeat(s);
  const p = P(s, seat);
  if (s.phase === 'insert') return Array.from({ length: s.deck.length + 1 }, (_, pos) => ({ t: 'insert', pos }));
  if (s.phase === 'peek') return [{ t: 'peekDone' }];
  if (s.phase === 'gift') return [...new Set(p.hand.map(typeOf))].map(type => ({ t: 'give', type }));
  if (s.phase === 'react') {
    return countType(p.hand, 'nope')
      ? [{ t: 'react', nope: false }, { t: 'react', nope: true }]
      : [{ t: 'react', nope: false }];
  }

  const out = [{ t: 'draw' }];
  const targets = targetsOf(s);
  const have = new Set(p.hand.map(typeOf));
  for (const type of ACTIONS) {
    if (!have.has(type)) continue;
    if (type === 'favor') targets.forEach(target => out.push({ t: 'play', type, target }));
    else out.push({ t: 'play', type });
  }
  for (const type of have) {
    const k = countType(p.hand, type);
    if (k >= 2) {
      for (const target of targets) {
        out.push({ t: 'combo', type, n: 2, target });
        if (k >= 3) {
          for (const wanted of TYPE_IDS) {
            if (wanted !== 'exploding_kitten') out.push({ t: 'combo', type, n: 3, target, wanted });
          }
        }
      }
    }
  }
  return out;
}

export function applyMove(s, m, rng) {
  if (s.phase === 'over') throw new Error('끝난 게임');
  if (!legalMoves(s).some(x => same(x, m))) throw new Error('규칙 위반 수: ' + JSON.stringify(m));
  const seat = currentSeat(s);
  const p = P(s, seat);
  s.ev = [];
  s.moves++;
  s.rev++;

  switch (m.t) {
    case 'draw':
      doDraw(s);
      break;
    case 'insert':
      doInsert(s, m.pos);
      break;
    case 'peekDone':
      s.peek = null;
      s.phase = 'turn';
      break;
    case 'give': {
      const id = takeType(p.hand, m.type);
      P(s, s.gift.to).hand.push(id);
      ev(s, { k: 'give', seat, to: s.gift.to, id });
      s.gift = null;
      s.phase = 'turn';
      break;
    }
    case 'play': {
      const id = takeType(p.hand, m.type);
      s.discard.push(id);
      startAction(s, { type: m.type, target: m.target == null ? null : m.target, ids: [id] });
      ev(s, { k: 'play', seat, type: m.type, target: s.action.target, ids: [id] });
      break;
    }
    case 'combo': {
      const ids = Array.from({ length: m.n }, () => takeType(p.hand, m.type));
      s.discard.push(...ids);
      startAction(s, { type: 'combo' + m.n, cat: m.type, target: m.target, wanted: m.n === 3 ? m.wanted : null, ids });
      ev(s, { k: 'combo', seat, type: m.type, n: m.n, target: m.target, wanted: m.n === 3 ? m.wanted : null, ids });
      break;
    }
    case 'react': {
      const a = s.action;
      if (m.nope) {
        const id = takeType(p.hand, 'nope');
        s.discard.push(id);
        a.nopes++;
        a.passes = 0;
        ev(s, { k: 'nope', seat, id, nopes: a.nopes, type: a.type, actor: a.actor });
      } else {
        a.passes++;
      }
      if (a.passes >= aliveSeats(s).length) resolveAction(s, rng);
      else a.respond = nextAlive(s, seat);
      break;
    }
  }
  check(s);
}

export function check(s) {
  const cards = [...s.deck, ...s.discard, ...s.removed, ...s.players.flatMap(p => p.hand), ...(s.pending ? [s.pending] : [])];
  if (cards.length !== 56 || new Set(cards).size !== 56) throw new Error('카드 보존 위반');
  if (s.players.some(p => p.hand.some(id => typeOf(id) === 'exploding_kitten'))) throw new Error('손에 폭탄 존재');
  const alive = aliveSeats(s).length;
  if (s.deck.filter(id => typeOf(id) === 'exploding_kitten').length + (s.pending ? 1 : 0) !== alive - 1) throw new Error('폭탄 수 위반');
  if (s.players.some(p => !p.alive && p.hand.length)) throw new Error('탈락자 손패 잔존');
  if (s.phase !== 'over' && !P(s, s.current).alive) throw new Error('탈락자 차례');
  if ((s.phase === 'react') !== !!s.action || (s.phase === 'peek') !== !!s.peek || (s.phase === 'gift') !== !!s.gift || (s.phase === 'insert') !== !!s.pending) {
    throw new Error('단계 불일치');
  }
  if (s.turnsLeft < 1) throw new Error('남은 턴 오류');
}

export function isOver(s) {
  return s.phase === 'over';
}

// 경쟁순위: 우승자 1위, 나머지는 늦게 탈락할수록 상위 순위. 점수 = 버텨 낸 상대 수.
export function result(s) {
  const order = [s.winner, ...s.out.slice().reverse()];
  const ranking = order.map((seat, i) => ({ seat, rank: i + 1, score: s.n - 1 - i }));
  return { ranking, summary: `${s.turn}턴 · ${s.out.length}명 폭발`, detail: { turns: s.turn, out: s.out.slice() } };
}

// 멀티플레이 비공개 정보 마스킹 (각 좌석이 볼 수 있는 공개 상태만 반환)
export function viewFor(s, seat) {
  const v = JSON.parse(JSON.stringify(s));
  v.humanSeat = seat;
  v.deck = Array(s.deck.length).fill(null);
  v.removed = Array(s.removed.length).fill(null);
  v.players.forEach((p, i) => {
    if (i !== seat) p.hand = Array(p.hand.length).fill(null);
  });
  v.memory = v.memory.map((m, i) => (i === seat ? m : []));
  if (s.current !== seat) v.peek = null;
  v.ev = v.ev.map(e => {
    if (
      (e.k === 'draw' && e.seat !== seat) ||
      (e.k === 'give' && e.seat !== seat && e.to !== seat) ||
      (e.k === 'steal' && e.seat !== seat && e.from !== seat)
    ) {
      return { ...e, id: null };
    }
    return e;
  });
  return v;
}

export function remoteMoveOK(s, seat, m) {
  return !!s && s.phase !== 'over' && currentSeat(s) === seat && !!m && legalMoves(s).some(x => same(x, m));
}
