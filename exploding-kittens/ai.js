// 폭발 고양이 (Exploding Kittens) — BA S2 V1.6 개조 AI
// S1 대비 수정 사항:
// 1. risk === 0(안전 확정)일 때 combo2를 먼저 소모하던 타이밍 버그 수정
// 2. botReact에 공격 스택(turnsLeft) 가중치 + bluff(심리전) 성향 반영
// 3. combo3 지목 타깃을 상황별(해체 유무·위험도)로 유연화
// 4. botGift에서 페어(조합 가능) 보존 및 다음 턴 폭탄 위험도 반영
// 5. skill 1~10 실력 서열(Lv1-2 < Lv3-4 < Lv5-7 < Lv8-10) 분리

import {
  P, aliveSeats, nextAlive, countType, targetsOf, legalMoves, currentSeat, typeOf
} from './engine.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function profileOf(character = {}) {
  const tr = character.traits || character || {};
  const sk = clamp(Math.round(character.skill ?? tr.skill ?? 5), 1, 10);
  return {
    skill: sk,
    // 성향은 실력과 분리 (0~10 -> 0~1 정규화)
    aggression: clamp((tr.aggression ?? 5) / 10, 0, 1),
    risk: clamp((tr.risk ?? 5) / 10, 0, 1),          // 높을수록 과감(뽑기 선호)
    patience: clamp((tr.patience ?? 5) / 10, 0, 1),  // 높을수록 카드 아끼고 후반 도모
    bluff: clamp((tr.bluff ?? 5) / 10, 0, 1),        // 높을수록 기습 Nope / 심리전
    memoryDepth: sk <= 2 ? 0 : sk <= 4 ? 1 : sk <= 6 ? 2 : 3,
    isNovice: sk <= 2,
    isBeginner: sk <= 4,
    isExpert: sk >= 8
  };
}

// 카드별 남은 덱 밖(공개 정보) 추정 카운트 계산 — 숨은 정보 접근 금지
function countKnownOutside(s, seat, targetType) {
  let c = 0;
  for (const id of s.discard) if (typeOf(id) === targetType) c++;
  for (const id of P(s, seat).hand) if (typeOf(id) === targetType) c++;
  return c;
}

function chooseTarget(s, seat, pr, r) {
  const tg = targetsOf(s).map(i => {
    const cnt = P(s, i).hand.length;
    const dist = (i - seat + s.n) % s.n; // 1이면 바로 다음 사람
    const score = cnt * 2 + (dist === 1 ? pr.aggression * 1.6 : 0) + (pr.isNovice ? r() * 4 : 0);
    return { id: i, cnt, dist, score };
  }).sort((a, b) => b.score - a.score || a.dist - b.dist);
  return tg.length ? tg[0].id : null;
}

function botTurn(s, seat, pr, r) {
  const hand = P(s, seat).hand;
  const have = t => hand.some(id => typeOf(id) === t);
  const def = countType(hand, 'defuse');
  const known = pr.memoryDepth > 0 ? s.memory[seat].slice(0, pr.memoryDepth) : [];
  const remaining = s.deck.length;
  const bombs = aliveSeats(s).length - 1;
  const turnsLeft = s.turnsLeft;

  // 실력에 따른 위험도 인식 정확도
  const exactProb = Math.min(1, bombs / Math.max(1, remaining));
  const perceivedProb = pr.isNovice
    ? (remaining <= 5 ? 0.55 : 0.25)
    : pr.skill <= 4
      ? clamp(exactProb + (r() - 0.5) * 0.28, 0, 1)
      : exactProb;
  const risk = known[0] === 'exploding_kitten' ? 1 : known[0] ? 0 : perceivedProb;

  const target = chooseTarget(s, seat, pr, r);
  const act = t => (t === 'favor' ? { t: 'play', type: t, target } : { t: 'play', type: t });
  const pick = types => types.find(have);

  // 입문자(Lv1-2)의 비효율적 플레이: 방어 카드 있어도 성급하게 뽑거나 헛수
  if (pr.isNovice && r() < 0.48) {
    return { move: { t: 'draw' }, reason: 'novice-draw' };
  }
  if (pr.skill <= 4 && risk < 1 && r() < 0.22) {
    return { move: { t: 'draw' }, reason: 'beginner-draw' };
  }

  // 1) 확정 폭탄(risk === 1): 무조건 회피 우선! (기억한 폭탄은 섞기보다 건너뛰기/공격 우선)
  if (risk === 1) {
    const order = pr.skill >= 7
      ? (s.attacked || pr.aggression > 0.5 ? ['attack', 'skip', 'shuffle'] : ['skip', 'attack', 'shuffle'])
      : (pr.aggression > 0.65 ? ['attack', 'skip', 'shuffle'] : ['skip', 'attack', 'shuffle']);
    const t = pick(order);
    if (t) return { move: act(t), reason: 'dodge' };

    // 회피 수단이 없고 해체도 없으면 3장/2장 콤보·부탁으로라도 살길 모색
    const groups = {};
    for (const id of hand) (groups[typeOf(id)] ??= []).push(id);
    if (target !== null && !def) {
      const triple = Object.entries(groups).find(([k, ids]) => ids.length >= 3 && k !== 'defuse');
      if (triple && pr.skill >= 5) return { move: { t: 'combo', type: triple[0], n: 3, target, wanted: 'defuse' }, reason: 'desperate-combo3' };
      if (have('favor')) return { move: act('favor'), reason: 'desperate-favor' };
      const pair = Object.entries(groups).find(([k, ids]) => ids.length >= 2 && k.endsWith('_cat'));
      if (pair) return { move: { t: 'combo', type: pair[0], n: 2, target }, reason: 'desperate-combo2' };
    }
    return { move: { t: 'draw' }, reason: 'forced-bomb' };
  }

  // 2) 확정 안전(risk === 0): 공짜 턴인데 combo2부터 낭비하지 않음! (S1 버그 수정)
  if (risk === 0) {
    // 2턴 이상 남았고 다음(2번째) 카드가 폭탄 확정이면 공격으로 상대에게 폭탄 직격!
    if (pr.skill >= 6 && turnsLeft > 1 && known[1] === 'exploding_kitten' && have('attack')) {
      return { move: act('attack'), reason: 'pass-bomb' };
    }
    // 상급자는 안전할 때 카드 아끼며 턴 진행(핸드 매니지먼트)
    if (pr.skill >= 5 || r() < 0.72) {
      return { move: { t: 'draw' }, reason: 'safe' };
    }
  }

  // 3) 미래 보기로 정보 확보 (상급자 + 높은 위험도 + 인내심 높을수록 선호)
  if (!known[0] && have('see_future')) {
    const wantPeek = (risk * (1.2 + pr.patience * 0.6) + (turnsLeft > 1 ? 0.25 : 0) + (def === 0 ? 0.35 : -0.15)) * (0.45 + pr.skill * 0.08);
    if (pr.isExpert ? (risk >= 0.2 || def === 0 || turnsLeft > 1) : r() < clamp(wantPeek, 0, 0.96)) {
      return { move: act('see_future'), reason: 'peek' };
    }
  }

  // 4) 위험 구간 회피 판단 (risk 성향이 높을수록 배짱 뽑기)
  const courage = 0.65 + (1 - pr.risk) * 0.7; // risk 성향 높으면 courage 낮아져 잘 뽑음
  const danger = clamp(risk * (def ? 0.7 : 1.85) * courage + 0.14 * (turnsLeft - 1), 0, 1);
  if (pr.isExpert && !def && risk >= 0.32) {
    const t = pick(turnsLeft > 1 || pr.aggression > 0.55 ? ['attack', 'skip'] : ['skip', 'attack']);
    if (t) return { move: act(t), reason: 'expert-dodge' };
  }
  if (r() < clamp(danger * (0.45 + pr.skill * 0.075), 0, 0.97)) {
    const t = pick(pr.aggression > 0.55 ? ['attack', 'skip'] : ['skip', 'attack']);
    if (t) return { move: act(t), reason: 'danger' };
  }

  // 5) 조합 공격 (고양이 3장/2장 — 안전 턴 제외, 중급 이상은 상황별 타깃 선정)
  const groups = {};
  for (const id of hand) (groups[typeOf(id)] ??= []).push(id);
  const cats = Object.entries(groups).filter(([t, ids]) => ids.length >= 2 && t.endsWith('_cat'));
  if (target !== null && cats.length && (risk >= 0.18 || !def || pr.skill >= 7)) {
    const triple = cats.find(([, ids]) => ids.length >= 3);
    if (triple && pr.skill >= 5) {
      const wanted = !def
        ? 'defuse'
        : (countKnownOutside(s, seat, 'attack') < 4 && risk > 0.25 ? 'attack'
          : countKnownOutside(s, seat, 'nope') < 5 ? 'nope' : 'skip');
      if (pr.isExpert || r() < 0.78) {
        return { move: { t: 'combo', type: triple[0], n: 3, target, wanted }, reason: 'combo3' };
      }
    }
    if (pr.skill >= 5 && !pr.isNovice) {
      const comboChance = clamp((0.25 + pr.aggression * 0.35 + (def ? -0.1 : 0.3)) * (0.6 + pr.skill * 0.05), 0, 0.92);
      if (r() < comboChance) return { move: { t: 'combo', type: cats[0][0], n: 2, target }, reason: 'combo2' };
    }
  }

  // 6) 부탁(Favor) — 해체 없거나 위험 높을 때 상대 패 깎기
  if (target !== null && have('favor') && (!def || risk > 0.28 || (pr.aggression > 0.6 && r() < 0.35))) {
    if (pr.isExpert ? (!def || risk > 0.25) : r() < 0.35 + pr.aggression * 0.25) {
      return { move: act('favor'), reason: 'favor' };
    }
  }

  // 7) 상급자 비상용 일반 카드 페어 콤보 (해체 없고 위험 40% 이상일 때)
  if (pr.skill >= 7 && target !== null && !def && risk > 0.4) {
    const pair = Object.entries(groups).find(([t, ids]) => ids.length >= 2 && ['favor', 'see_future', 'shuffle'].includes(t));
    if (pair) return { move: { t: 'combo', type: pair[0], n: 2, target }, reason: 'emergency-combo2' };
  }

  return { move: { t: 'draw' }, reason: 'draw' };
}

function botReact(s, seat, pr, r) {
  const a = s.action;
  if (!countType(P(s, seat).hand, 'nope')) return { move: { t: 'react', nope: false }, reason: 'no-nope' };

  const own = a.actor === seat;
  const targeted = ['favor', 'combo2', 'combo3'].includes(a.type) && a.target === seat;
  const attacked = a.type === 'attack' && nextAlive(s, a.actor) === seat;
  const canceled = a.nopes % 2 === 1;
  const hasDefuse = countType(P(s, seat).hand, 'defuse') > 0;

  if (pr.isNovice) {
    return { move: { t: 'react', nope: r() < 0.25 }, reason: 'novice-nope' };
  }

  // 내 핵심 행동이 무효화됐을 때 맞불 무효화(Nope 체인)
  if (canceled && own) {
    const vital = a.type === 'attack' || a.type === 'skip' || a.type === 'combo3';
    const chance = (vital ? 0.72 : 0.35) + pr.bluff * 0.2 + (pr.isExpert ? 0.15 : 0);
    if (r() < clamp(chance, 0, 0.96)) return { move: { t: 'react', nope: true }, reason: 'counter-nope' };
    return { move: { t: 'react', nope: false }, reason: 'let-cancel' };
  }

  // 상대 행동 차단 판단 (공격 스택 가중치 + combo3 defuse 방어 + bluff 기습 차단)
  if (!canceled && !own) {
    if (attacked) {
      const stackBoost = s.attacked ? 0.25 : 0;
      const dangerBoost = hasDefuse ? 0 : 0.15;
      const chance = clamp((0.68 + stackBoost + dangerBoost + (pr.isExpert ? 0.15 : 0)) * (0.7 + pr.skill * 0.035), 0, 0.98);
      if (r() < chance) return { move: { t: 'react', nope: true }, reason: 'block-attack' };
    }
    if (targeted) {
      if (a.type === 'combo3' && a.wanted === 'defuse' && hasDefuse) {
        return { move: { t: 'react', nope: r() < (pr.isExpert ? 0.96 : 0.75) }, reason: 'protect-defuse' };
      }
      const chance = clamp((a.type === 'favor' ? 0.32 : 0.55) + pr.bluff * 0.22, 0, 0.92);
      if (r() < chance) return { move: { t: 'react', nope: true }, reason: 'block-target' };
    }
    // 상급 심리전(bluff): 상대가 해체 없이 살아남으려 skip/see_future 쓸 때 기습 Nope
    if (pr.skill >= 7 && pr.bluff >= 0.7 && a.type === 'skip' && s.deck.length <= 6 && r() < 0.28) {
      return { move: { t: 'react', nope: true }, reason: 'bluff-nope' };
    }
  }

  return { move: { t: 'react', nope: false }, reason: 'pass' };
}

function botGift(s, seat, pr) {
  const hand = P(s, seat).hand;
  const knownBomb = pr.memoryDepth > 0 && s.memory[seat][0] === 'exploding_kitten';
  const baseRank = t => {
    if (t === 'defuse') return 100;
    if (t === 'nope') return 60;
    if (t === 'attack') return knownBomb ? 85 : 48;
    if (t === 'skip') return knownBomb ? 80 : 42;
    if (t === 'shuffle') return knownBomb ? 70 : 28;
    if (t === 'see_future') return 32;
    if (t === 'favor') return 25;
    // 고양이 카드는 페어(2장 이상)면 가치 상승, 1장짜리 잉여 고양이를 우선 떠넘김
    if (t.endsWith('_cat')) return countType(hand, t) >= 2 ? 22 : 0;
    return 10;
  };
  const choice = [...new Set(hand.map(typeOf))].sort((a, b) => baseRank(a) - baseRank(b))[0];
  return { move: { t: 'give', type: choice }, reason: 'gift' };
}

function botInsert(s, seat, pr, r) {
  const len = s.deck.length;
  let pos;
  if (!len) pos = 0;
  else if (pr.isNovice) pos = Math.floor(r() * (len + 1));
  else if (s.turnsLeft > 1) pos = len; // 아직 내가 더 뽑아야 하면 맨 아래에 은닉
  else if (pr.isExpert || pr.aggression > 0.6) pos = 0; // 다음 사람 직격
  else pos = Math.min(len, Math.floor(r() * Math.min(3, len + 1)));
  return { move: { t: 'insert', pos }, reason: pos === 0 ? 'top' : 'hide' };
}

export function botChoose(s, characterOrTraits = {}, rng, info) {
  const seat = info && info.seat != null ? info.seat : currentSeat(s);
  const tr = characterOrTraits.traits || characterOrTraits || {};
  if (tr.random) return { move: rng.pick(legalMoves(s)), reason: 'random' };
  const pr = profileOf(characterOrTraits);
  const r = () => rng.next();

  if (s.phase === 'react') return botReact(s, seat, pr, r);
  if (s.phase === 'gift') return botGift(s, seat, pr);
  if (s.phase === 'insert') return botInsert(s, seat, pr, r);
  if (s.phase === 'peek') return { move: { t: 'peekDone' }, reason: 'peek' };
  return botTurn(s, seat, pr, r);
}
