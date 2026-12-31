import {
  TYPES, TYPE_IDS, detailOf, typeOf, actionName, createRng,
  newGame, currentSeat, isOver, legalMoves, applyMove, result, targetsOf,
  viewFor, remoteMoveOK, P, aliveSeats, countType
} from './engine.js';
import { botChoose } from './ai.js';
import { createArchiveBridge, DEFAULT_PLAYERS } from './bridge.js?v=2.0.3';
import { BA_SessionEngine, BA_SoundEngine, BA_FXEngine, BA_NumberMotion, BA_CardEngine, BA_DialogueEngine } from './ba-engines.js';

const SAVE_KEY = 'ba_s2_ek_save_v2';

const sfx = BA_SoundEngine;

// 에셋 자동 감지 (assets/*.webp 존재 시 이미지 우선 표시)
const loadedArt = new Set();
function probeArt(path, key, cb) {
  const img = new Image();
  img.onload = () => { loadedArt.add(key); cb?.(path); };
  img.src = path;
}

const el = id => document.getElementById(id);
const appEl = el('app');
const turnBadge = el('turn-badge');
const oppsEl = el('opps');
const deckPile = el('deck-pile');
const deckCountEl = el('deck-count');
const bombCountEl = el('bomb-count');
const discardPile = el('discard-pile');
const bannerEl = el('status-banner');
const toastEl = el('speech-toast');
const meNameEl = el('me-name');
const meStateEl = el('me-state');
const myHandEl = el('my-hand');
const btnPlay = el('btn-play');
const btnDraw = el('btn-draw');
const btnClearSel = el('btn-clear-sel');
const overlayEl = el('overlay');
const drawerEl = el('drawer');

let players = DEFAULT_PLAYERS.map(p => JSON.parse(JSON.stringify(p)));
let gameState = null;
let rng = createRng(Date.now());
let mySeat = 0;
let isMultiplayer = false;
let isHost = true;
let matchStartedAt = 0;
let selectedIds = [];
let logs = [];
let botTimer = null;
let toastTimer = null;
let expressions = {};
let actionSeq = 0;
const seenActionIds = new Set();
let standaloneTimer = null;
let ackState = 'idle'; // idle | pending | ok
let netOnline = true;
let seatOnline = {};
let resultReported = false;

// 에셋 프로빙
probeArt('assets/bg.webp', 'bg', () => appEl.classList.add('has-bg'));
probeArt('assets/wood_walnut.webp', 'walnut', () => { if (!loadedArt.has('bg')) appEl.classList.add('has-walnut'); });
probeArt('assets/back.webp', 'back', () => render());
probeArt('assets/btn-play.webp', 'btn-play', () => btnPlay.classList.add('has-art'));
probeArt('assets/btn-draw.webp', 'btn-draw', () => btnDraw.classList.add('has-art'));
for (const t of TYPE_IDS) {
  probeArt(`assets/card-${t.replace(/_/g, '-')}.webp`, t, () => render());
}

const bridge = createArchiveBridge({
  onStart(payload) {
    startFromPayload(payload);
  },
  onAck() {
    ackState = 'ok';
    const elAck = document.getElementById('ack-status');
    const btnRetry = document.getElementById('m-retry-ack');
    if (elAck) elAck.textContent = '✅ 기록 저장 완료';
    if (btnRetry) btnRetry.hidden = true;
    showToast('경기 기록 저장 완료');
  },
  onNetReceive(payload) {
    handleNetReceive(payload);
  },
  onNetStatus(payload) {
    if (!isMultiplayer) return;
    const wasOffline = !netOnline;
    if (typeof payload.online === 'boolean') netOnline = payload.online && (isHost || !Array.isArray(payload.seats) || payload.seats.some(p=>p.seat===0&&p.online));
    if (Array.isArray(payload.seats)) {
      seatOnline = Object.fromEntries(payload.seats.map(p=>[p.seat,p.online]));
    } else if (typeof payload.seat === 'number' && typeof payload.online === 'boolean') {
      seatOnline[payload.seat] = payload.online;
    }
    // 게스트가 끊겼다가 재접속하면 최신 스냅샷 재요청
    if (!isHost && wasOffline && netOnline) {
      bridge.netSend(0, { t: 'syncReq' });
      showToast('재접속됨 — 최신 상태 동기화 중');
    } else if (!netOnline) {
      showToast('연결이 끊어졌습니다. 입력이 잠시 잠깁니다.');
    } else if (payload.message) {
      showToast(payload.message);
    }
    if (gameState) render();
  },
  onNetError(payload) {
    showToast(`통신 오류: ${payload.message || '연결 실패'}`);
  }
});

function startFromPayload(payload) {
  booted = true;
  clearTimeout(standaloneTimer);
  clearTimeout(botTimer);
  seenActionIds.clear();
  ackState = 'idle';
  netOnline = true;
  seatOnline = {};
  overlayEl.hidden = true;
  resultReported = false;
  selectedIds = [];
  logs = [];
  expressions = {};
  matchStartedAt = Date.now();

  const isNetPayload = payload.mode === 'multiplayer' && !!payload.network;
  players = (payload.players && payload.players.length >= 2 ? payload.players : DEFAULT_PLAYERS).map((p, idx) => {
    const type = p.type || 'ai';
    if (type === 'human') {
      const rawName = (p.profile && typeof p.profile.name === 'string' && p.profile.name.trim()) ? p.profile.name.trim() : '나';
      const safeName = rawName.slice(0, 16);
      const rawPortrait = p.profile && typeof p.profile.portrait === 'string' ? p.profile.portrait : null;
      const safePortrait = rawPortrait && (!isNetPayload || rawPortrait.length <= 12000) ? rawPortrait : null;
      return { seat: p.seat ?? idx, type: 'human', character: null, profile: { name: safeName, portrait: safePortrait } };
    }
    return {
      seat: p.seat ?? idx,
      type: 'ai',
      character: p.character || { id: `p${idx}`, name: `봇 ${idx}`, skill: 5, traits: {}, lines: {} },
      profile: null
    };
  });

  rng = createRng(payload.seed || Date.now());
  isMultiplayer = payload.mode === 'multiplayer' && !!payload.network;
  mySeat = isMultiplayer ? payload.network.seat : Math.max(0, players.findIndex(p => p.type === 'human'));
  isHost = !isMultiplayer || mySeat === (payload.network.hostSeat ?? 0);

  // BA S2 V1.6 자동 경기 모드: 렌더링/사운드 없이 즉시 실제 시뮬레이션 후 RESULT 반환
  if (payload.mode === 'auto') {
    const autoState = newGame({ players, rng });
    let steps = 0;
    while (!isOver(autoState) && steps < 1000) {
      const seat = currentSeat(autoState);
      const { move } = botChoose(autoState, players[seat].character, rng, { seat });
      applyMove(autoState, move, rng);
      steps++;
    }
    const r = result(autoState);
    bridge.sendResult({ ranking: r.ranking, durationMs: Date.now() - matchStartedAt });
    return;
  }

  if (isMultiplayer && !isHost) {
    gameState = null;
    bannerEl.textContent = '방장의 시작 상태를 기다리는 중...';
    bridge.netSend(0, { t: 'syncReq' });
    return;
  }

  gameState = newGame({ players, rng });
  addLog(`게임 시작! (${players.length}인)`);
  if (isMultiplayer && isHost) broadcastViews();
  saveLocal();
  render();
  const firstBot=players.find(p=>p.type==='ai');if(firstBot)sayLine(firstBot.seat,'start');
  maybeScheduleBot();
}

function broadcastViews() {
  if (!isMultiplayer || !isHost || !gameState) return;
  for (const p of players) {
    if (p.type === 'human' && p.seat !== mySeat) {
      bridge.netSend(p.seat, { t: 'view', rev: gameState.rev, state: viewFor(gameState, p.seat) });
    }
  }
}

function handleNetReceive({ from, data }) {
  if (!isMultiplayer || !data || players[from]?.type !== 'human' || from === mySeat) return;
  if (!isHost && from !== 0) return;
  if (isHost) {
    if (data.t === 'syncReq') {
      if (gameState) bridge.netSend(from, { t: 'view', rev: gameState.rev, state: viewFor(gameState, from) });
      return;
    }
    if (data.t === 'move' && gameState) {
      // 고유 actionId 중복 패킷 차단 (BA S2 V1.6)
      if (data.actionId) {
        if (seenActionIds.has(data.actionId)) return;
        seenActionIds.add(data.actionId);
        if (seenActionIds.size > 400) seenActionIds.clear();
      }
      if (data.rev != null && data.rev !== gameState.rev) {
        bridge.netSend(from, { t: 'view', rev: gameState.rev, state: viewFor(gameState, from) });
        return;
      }
      if (remoteMoveOK(gameState, from, data.move)) execMove(data.move);
    }
  } else if (data.t === 'view' && data.state) {
    if (gameState && data.rev < gameState.rev) return;
    gameState = data.state;
    processEvents(gameState.ev || []);
    render();
    if (isOver(gameState)) onGameOver();
  }
}

function submitMove(move) {
  if (!gameState || isOver(gameState)) return;
  if (isMultiplayer && !netOnline) { showToast('연결 복구 대기 중입니다.'); return; }
  if (currentSeat(gameState) !== mySeat) return;
  if (isMultiplayer && !isHost) {
    const actionId = `${mySeat}-${gameState.rev}-${++actionSeq}-${Date.now().toString(36)}`;
    bridge.netSend(0, { t: 'move', actionId, rev: gameState.rev, move });
    return;
  }
  execMove(move);
}

function execMove(move) {
  applyMove(gameState, move, rng);
  selectedIds = [];
  processEvents(gameState.ev || []);
  if (isMultiplayer && isHost) broadcastViews();
  saveLocal();
  render();
  if (isOver(gameState)) {
    onGameOver();
  } else {
    maybeScheduleBot();
  }
}

function nameOf(seat) {
  const p = players[seat];
  if (!p) return `P${seat + 1}`;
  if (p.type === 'human') return p.profile?.name || (seat === mySeat ? '나' : `플레이어 ${seat + 1}`);
  return p.character?.name || `P${seat + 1}`;
}
function portraitOf(p, expr = 'neutral') {
  if (!p) return null;
  if (p.type === 'human') return p.profile?.portrait || null;
  const ch = p.character || {};
  return (ch.expressions && ch.expressions[expr]) || ch.portrait || null;
}

function sayLine(seat, evt, targetSeat) { const p=players[seat],c=p?.character;const line=BADialogue.say(seat,evt,{actor:p,targetSeat});if(c&&line) BA_DialogueEngine.say(toastEl,{...c,lines:{[evt]:[line]}},evt,evt==='start'||evt==='win'||evt==='lose'||evt==='bad'); }
function showToast(msg) { BA_DialogueEngine.flash(toastEl, msg); }

function addLog(msg) {
  logs.unshift(msg);
  if (logs.length > 60) logs.pop();
}

function processEvents(events) {
  for (const e of events) {
    switch (e.k) {
      case 'draw':
        sfx.draw();
        flyCard(deckPile, e.seat === mySeat ? myHandEl : oppsEl.querySelector(`.ek-opp[data-seat="${e.seat}"]`), `<div class="ek-card ek-back"><div class="ek-back-emblem">🐾</div></div>`);
        addLog(`${nameOf(e.seat)} 카드 1장 뽑음`);
        expressions[e.seat] = 'neutral';
        break;
      case 'play':
        sfx.play();
        flyCard(e.seat === mySeat ? myHandEl : oppsEl.querySelector(`.ek-opp[data-seat="${e.seat}"]`), discardPile, cardHTML(`${e.type}_01`));
        addLog(`${nameOf(e.seat)} → ${actionName(e.type)}${e.target != null ? ` (${nameOf(e.target)})` : ''}`);
        expressions[e.seat] = 'thinking';
        break;
      case 'combo':
        sfx.play();
        addLog(`${nameOf(e.seat)} → ${e.n}장 조합 (${nameOf(e.target)}${e.wanted ? `, ${TYPES[e.wanted].name} 지목` : ''})`);
        break;
      case 'nope':
        sfx.nope();
        BA_FXEngine.nope(appEl);
        addLog(`🛑 ${nameOf(e.seat)} 무효화! (누적 ${e.nopes}회)`);
        expressions[e.seat] = 'surprised';
        break;
      case 'cancel':
        addLog(`행동 취소됨 (${actionName(e.type)})`);
        break;
      case 'attack':
        sfx.attack();
        BA_FXEngine.attack(appEl);
        hitOpp(e.to);
        addLog(`⚔️ ${nameOf(e.seat)} 공격 → ${nameOf(e.to)} (${e.turns}턴!)`);
        expressions[e.to] = 'surprised';
        sayLine(e.seat, 'attack', e.to);
        break;
      case 'skip':
        sfx.skip();
        BA_FXEngine.skip(appEl);
        addLog(`⏭️ ${nameOf(e.seat)} 건너뛰기`);
        break;
      case 'shuffle':
        sfx.shuffle();
        BA_FXEngine.shuffle(deckPile);
        addLog(`🔀 ${nameOf(e.seat)} 덱 섞기`);
        break;
      case 'peek':
        sfx.peek();
        BA_FXEngine.peek(appEl);
        addLog(`🔮 ${nameOf(e.seat)} 미래 보기`);
        break;
      case 'give':
        addLog(`🎁 ${nameOf(e.seat)} → ${nameOf(e.to)}에게 1장 전달`);
        break;
      case 'steal':
        sfx.steal();
        hitOpp(e.from);
        flyCard(oppsEl.querySelector(`.ek-opp[data-seat="${e.from}"]`), e.seat === mySeat ? myHandEl : oppsEl.querySelector(`.ek-opp[data-seat="${e.seat}"]`), `<div class="ek-card ek-back"><div class="ek-back-emblem">🐾</div></div>`);
        addLog(`🫳 ${nameOf(e.seat)} → ${nameOf(e.from)}에게서 1장 강탈`);
        expressions[e.seat] = 'happy';
        expressions[e.from] = 'surprised';
        break;
      case 'nothing':
        addLog(`${nameOf(e.seat)}의 요청은 빗나감`);
        break;
      case 'bomb':
        sfx.bomb();
        addLog(`💣 ${nameOf(e.seat)} 폭발 고양이 뽑음!`);
        expressions[e.seat] = 'surprised';
        break;
      case 'defuse':
        sfx.defuse();
        BA_FXEngine.defuse(appEl);
        addLog(`🧯 ${nameOf(e.seat)} 폭탄 해체 성공!`);
        expressions[e.seat] = 'happy';
        sayLine(e.seat, 'defuse');
        break;
      case 'insert':
        addLog(`💣 ${nameOf(e.seat)} 폭탄을 덱에 숨김`);
        break;
      case 'out':
        sfx.bomb();
        BA_FXEngine.bomb(appEl);
        hitOpp(e.seat);
        addLog(`💥 ${nameOf(e.seat)} 폭발 탈락!`);
        expressions[e.seat] = 'defeated';
        sayLine(e.seat, 'lose');
        break;
      case 'win':
        sfx.win();
        BA_FXEngine.win(appEl);
        addLog(`🏆 ${nameOf(e.seat)} 최종 승리!`);
        expressions[e.seat] = 'happy';
        sayLine(e.seat, 'win');
        break;
    }
  }
}

function maybeScheduleBot() {
  clearTimeout(botTimer);
  if (!gameState || isOver(gameState) || (isMultiplayer && !isHost)) return;
  const seat = currentSeat(gameState);
  const p = players[seat];
  if (p.type !== 'ai') return;

  botTimer = setTimeout(() => {
    if (!gameState || isOver(gameState) || currentSeat(gameState) !== seat) return;
    const { move } = botChoose(gameState, p.character, rng, { seat });
    execMove(move);
  }, gameState.phase === 'peek' ? 280 : 620);
}

function onGameOver() {
  if (!isMultiplayer) BA_SessionEngine.clear(SAVE_KEY);
  if (!resultReported) {
    resultReported = true;
    const r = result(gameState);
    if (bridge.hasActiveMatch()) {
      ackState = 'pending';
      bridge.sendResult({ ranking: r.ranking, durationMs: Date.now() - matchStartedAt });
    }
  }
  renderGameOver();
}

function saveLocal() {
  if (isMultiplayer || !gameState || isOver(gameState)) return;
  BA_SessionEngine.save(SAVE_KEY, { players, state: gameState, logs });
}

function cardHTML(id) {
  const t = typeOf(id);
  const d = TYPES[t];
  const hasArt = loadedArt.has(t);
  const bg = hasArt ? ` style="background-image:url('assets/card-${t.replace(/_/g, '-')}.webp')"` : '';
  return `<div class="ek-card ek-t-${t}${hasArt ? ' has-art' : ''}"${bg}>
    <b class="ek-cn">${d.name}</b>
    <div class="ek-art-ring"><i class="ek-ci">${d.icon}</i></div>
    <small class="ek-cd">${d.desc}</small>
  </div>`;
}

// Physical card flight animation between deck / discard / seat
function flyCard(fromEl, toEl, html, onDone) {
  if (!fromEl || !toEl) { onDone?.(); return; }
  const r1 = fromEl.getBoundingClientRect();
  const r2 = toEl.getBoundingClientRect();
  const ghost = document.createElement('div');
  ghost.className = 'ba-fly-card';
  ghost.innerHTML = html;
  ghost.style.left = `${r1.left + r1.width / 2 - 39}px`;
  ghost.style.top = `${r1.top + r1.height / 2 - 56}px`;
  ghost.style.transform = 'scale(0.95) rotate(-8deg)';
  document.body.appendChild(ghost);
  requestAnimationFrame(() => {
    const dx = (r2.left + r2.width / 2) - (r1.left + r1.width / 2);
    const dy = (r2.top + r2.height / 2) - (r1.top + r1.height / 2);
    ghost.style.transform = `translate(${dx}px, ${dy}px) scale(1.04) rotate(8deg)`;
  });
  setTimeout(() => { ghost.style.opacity = '0'; setTimeout(() => { ghost.remove(); onDone?.(); }, 160); }, 280);
}
function hitOpp(seat) {
  const card = oppsEl.querySelector(`.ek-opp[data-seat="${seat}"]`);
  if (!card) return;
  card.classList.remove('hit');
  void card.offsetWidth;
  card.classList.add('hit');
}

function render() {
  if (!gameState) return;
  const s = gameState;
  const cur = currentSeat(s);
  const inputLocked = isMultiplayer && !netOnline;
  const myTurn = !isOver(s) && !inputLocked && cur === mySeat;

  // 단판 생존제이므로 "라운드"가 아니라 "턴" 표기
  BA_NumberMotion.pulse(turnBadge, `폭발 고양이 · ${s.turn}턴`);
  if (isMultiplayer) {
    const tag = netOnline ? 'ONLINE' : 'OFFLINE';
    const cls = netOnline ? 'ek-net-on' : 'ek-net-off';
    turnBadge.innerHTML = `폭발 고양이 · ${s.turn}턴 <span class="ek-net-pill ${cls}">${tag}</span>`;
  }

  // 상단 상대 슬롯 (Type B 사각 프로필)
  let ekTo = document.getElementById('ek-turn-order');
  if (!ekTo && oppsEl && oppsEl.parentNode) {
    ekTo = document.createElement('div');
    ekTo.id = 'ek-turn-order';
    ekTo.className = 'ek-turn-order';
    ekTo.setAttribute('aria-label', '차례 순서');
    oppsEl.parentNode.insertBefore(ekTo, oppsEl);
  }
  if (ekTo) {
    const orderList = (Array.isArray(s.order) && s.order.length) ? s.order : players.map(p => p.seat);
    ekTo.innerHTML = orderList.map((st, idx) => {
      const p = players.find(x => x.seat === st);
      if (!p) return '';
      const ps = P(s, st);
      const isMe = st === mySeat;
      const isAct = !isOver(s) && cur === st;
      const nm = isMe ? '나' : nameOf(st);
      return `<span class="ek-to-chip${isMe ? ' me' : ''}${isAct ? ' active' : ''}${ps.alive ? '' : ' dead'}">${idx + 1}.${nm}</span>`;
    }).join('');
  }
  const others = players.filter(p => p.seat !== mySeat);
  oppsEl.innerHTML = others.map(p => {
    const ps = P(s, p.seat);
    const ch = p.character || {};
    const dispName = nameOf(p.seat);
    const expr = expressions[p.seat] || 'neutral';
    const imgUrl = portraitOf(p, expr);
    const isActive = !isOver(s) && cur === p.seat;
    const isOffline = isMultiplayer && p.type === 'human' && seatOnline[p.seat] === false;
    return `<div data-seat="${p.seat}" class="ek-opp${isActive ? ' active' : ''}${ps.alive ? '' : ' dead'}">
      <div class="ek-opp-name">${dispName}</div>
      <div class="ek-opp-portrait-wrap">
        ${imgUrl ? `<img class="ek-opp-portrait" src="${imgUrl}" alt="${dispName}">` : `<span class="ek-opp-initial">${(dispName || 'P')[0]}</span>`}
        <span class="ek-lv-badge">${p.type === 'human' ? '사람' : `Lv.${ch.skill ?? 5}`}</span>
        <span class="ek-role-badge ${p.type === 'human' ? 'ek-role-human' : 'ek-role-ai'}">${p.type === 'human' ? 'HUMAN' : 'AI'}</span>
        <span class="ek-opp-cards">${ps.hand.length}</span>
        ${ps.alive ? '' : `<div class="ek-dead-tag"><img class="ek-dead-img" src="assets/badge-dead.webp" alt="탈락"></div>`}
        ${isOffline && ps.alive ? `<div class="ek-conn-tag">끊김</div>` : ''}
      </div>
      ${isActive ? `<span class="ek-turn-tag">TURN</span>` : ''}
    </div>`;
  }).join('');

  // 중앙 덱 / 버린 더미
  const hasBack = loadedArt.has('back');
  deckPile.innerHTML = `<div class="ek-card ek-back${hasBack ? ' has-art' : ''}"${hasBack ? ` style="background-image:url('assets/back.webp')"` : ''}>
    <div class="ek-back-emblem">🐾</div>
    <div class="ek-back-ring">BOOM</div>
  </div>`;
  deckPile.classList.toggle('pulse', myTurn && s.phase === 'turn');
  btnDraw.classList.toggle('ready-glow', myTurn && s.phase === 'turn');
  BA_NumberMotion.pulse(deckCountEl, s.deck.length);
  const aliveBombs = Math.max(0, aliveSeats(s).length - 1);
  if (bombCountEl.dataset.v !== String(aliveBombs)) { bombCountEl.dataset.v = String(aliveBombs); bombCountEl.innerHTML = `${aliveBombs}<img class="ek-inline-ico" src="assets/icon-bomb.webp" alt="폭탄">`; }
  const prob = s.deck.length ? Math.min(100, Math.round((aliveBombs / s.deck.length) * 100)) : 0;
  let probEl = document.getElementById('prob-badge');
  if (!probEl) {
    probEl = document.createElement('span');
    probEl.id = 'prob-badge';
    probEl.className = 'ek-badge-prob';
    deckPile.parentElement.appendChild(probEl);
  }
  probEl.textContent = `${prob}%`;
  probEl.classList.toggle('hot', prob >= 30 || s.turnsLeft > 1);
  const dangerAlpha = prob >= 50 || s.turnsLeft > 1 ? 0.34 : prob >= 28 ? 0.18 : 0;
  appEl.style.setProperty('--danger-alpha', dangerAlpha);
  appEl.classList.toggle('high-danger', prob >= 35 || s.turnsLeft > 1);

  if (s.discard.length) {
    const prev = s.discard.length >= 2 ? `<div class="ek-discard-prev">${cardHTML(s.discard[s.discard.length - 2])}</div>` : '';
    const topId = s.discard[s.discard.length - 1];
    const changed = discardPile.dataset.top !== topId;
    discardPile.dataset.top = topId;
    discardPile.innerHTML = `${prev}<div class="ek-discard-top${changed ? ' slam' : ''}">${cardHTML(topId)}</div>`;
  } else {
    discardPile.dataset.top = '';
    discardPile.innerHTML = `<div class="ek-empty-slot">버린 더미</div>`;
  }

  // 단일 상태 배너 (상대 TURN과 모순 금지)
  const isDanger = s.phase === 'insert' || s.turnsLeft > 1;
  bannerEl.classList.toggle('danger', isDanger);
  if (isOver(s)) {
    bannerEl.textContent = `🏆 ${nameOf(s.winner)} 승리!`;
  } else if (s.phase === 'react') {
    bannerEl.textContent = `${nameOf(cur)}의 무효화(Nope) 응답 대기`;
  } else if (s.phase === 'gift') {
    bannerEl.textContent = `${nameOf(s.gift.from)} → ${nameOf(s.gift.to)} 카드 전달 중`;
  } else if (s.phase === 'insert') {
    bannerEl.textContent = `💣 ${nameOf(cur)} 폭탄 재삽입 중`;
  } else if (myTurn) {
    bannerEl.textContent = s.turnsLeft > 1 ? `내 차례 · ${s.turnsLeft}턴 남음!` : '내 차례 · 카드를 내거나 뽑으세요';
  } else {
    bannerEl.textContent = `${nameOf(cur)} 차례${s.turnsLeft > 1 ? ` · ${s.turnsLeft}턴 남음` : ''}`;
  }

  // 내 손패
  const me = P(s, mySeat);
  const meP = players[mySeat];
  const myDisp = nameOf(mySeat);
  meNameEl.textContent = myDisp;
  const meAvatarEl = el('me-avatar');
  if (meAvatarEl) {
    const myImg = portraitOf(meP);
    meAvatarEl.classList.toggle('active', myTurn);
    meAvatarEl.innerHTML = myImg ? `<img src="${myImg}" alt="${myDisp}">` : `<span class="ek-me-initial">${(myDisp || '나')[0]}</span>`;
  }
  meStateEl.textContent = me.alive ? `손패 ${me.hand.length}장 · 해체 ${countType(me.hand, 'defuse')}장` : '탈락';
  selectedIds = selectedIds.filter(id => me.hand.includes(id));
  btnClearSel.hidden = selectedIds.length === 0;

  myHandEl.innerHTML = me.hand.map((id, idx) => {
    const sel = selectedIds.includes(id);
    const tf = BA_CardEngine.fanTransform(idx, me.hand.length, sel);
    return `<button type="button" class="ek-hand-item${sel ? ' selected' : ''}" data-id="${id}" style="transform:${tf}">${cardHTML(id)}</button>`;
  }).join('');
  myHandEl.querySelectorAll('.ek-hand-item').forEach(btn => {
    btn.addEventListener('click', () => {
      if (!myTurn || s.phase !== 'turn') return;
      sfx.click();
      const id = btn.dataset.id;
      const idx = selectedIds.indexOf(id);
      if (idx >= 0) selectedIds.splice(idx, 1);
      else {
        if (selectedIds.length && typeOf(selectedIds[0]) !== typeOf(id)) selectedIds = [id];
        else if (selectedIds.length < 3) selectedIds.push(id);
      }
      render();
    });
  });

  // 하단 버튼 활성화
  const canPlaySel = myTurn && s.phase === 'turn' && isPlayableSelection(s, selectedIds);
  btnPlay.disabled = !canPlaySel;
  btnPlay.querySelector('span').textContent = selectedIds.length >= 2 ? `${selectedIds.length}장 조합` : '내기';
  if (selectedIds.length >= 2) btnPlay.setAttribute('data-combo', `${selectedIds.length}장`);
  else btnPlay.removeAttribute('data-combo');
  btnDraw.disabled = !(myTurn && s.phase === 'turn');

  // 특수 단계 모달
  if (myTurn && s.phase === 'react') renderReactModal();
  else if (myTurn && s.phase === 'insert') renderInsertModal();
  else if (myTurn && s.phase === 'peek') renderPeekModal();
  else if (myTurn && s.phase === 'gift') renderGiftModal();
  else if (isOver(s)) renderGameOver();
  else overlayEl.hidden = true;
}

function isPlayableSelection(s, ids) {
  if (!ids.length) return false;
  const t = typeOf(ids[0]);
  if (ids.length === 1) {
    if (['attack', 'skip', 'shuffle', 'see_future'].includes(t)) return true;
    if (t === 'favor') return targetsOf(s).length > 0;
    return false;
  }
  if ((ids.length === 2 || ids.length === 3) && targetsOf(s).length > 0) return true;
  return false;
}

btnClearSel.addEventListener('click', () => { selectedIds = []; render(); });
deckPile.addEventListener('click', () => { if (!btnDraw.disabled) submitMove({ t: 'draw' }); });
btnDraw.addEventListener('click', () => { if (!btnDraw.disabled) submitMove({ t: 'draw' }); });
btnPlay.setAttribute('aria-label', '내기');
btnDraw.setAttribute('aria-label', '뽑기');
btnPlay.addEventListener('click', () => {
  if (btnPlay.disabled || !selectedIds.length) return;
  const t = typeOf(selectedIds[0]);
  if (selectedIds.length === 1) {
    if (t === 'favor') openTargetModal({ t: 'play', type: 'favor' });
    else submitMove({ t: 'play', type: t });
  } else if (selectedIds.length === 2) {
    openTargetModal({ t: 'combo', type: t, n: 2 });
  } else if (selectedIds.length === 3) {
    openTargetModal({ t: 'combo', type: t, n: 3 }, true);
  }
});

function openTargetModal(baseMove, needWanted = false) {
  const tg = targetsOf(gameState);
  overlayEl.hidden = false;
  overlayEl.innerHTML = `<div class="ek-modal">
    <h3>대상 선택</h3>
    <p>${needWanted ? '카드를 지목해 빼앗을 상대를 고르세요.' : '대상 플레이어를 고르세요.'}</p>
    <div class="ek-modal-row">
      ${tg.map(seat => `<button class="ek-choice-btn" data-seat="${seat}">${nameOf(seat)} (${P(gameState, seat).hand.length}장)</button>`).join('')}
      <button class="ek-choice-btn" data-cancel="1">취소</button>
    </div>
  </div>`;
  overlayEl.querySelectorAll('[data-seat]').forEach(b => {
    b.addEventListener('click', () => {
      const target = +b.dataset.seat;
      if (needWanted) openWantedModal({ ...baseMove, target });
      else { overlayEl.hidden = true; submitMove({ ...baseMove, target }); }
    });
  });
  overlayEl.querySelector('[data-cancel]')?.addEventListener('click', () => { overlayEl.hidden = true; });
}

function openWantedModal(baseMove) {
  const choices = TYPE_IDS.filter(t => t !== 'exploding_kitten');
  overlayEl.hidden = false;
  overlayEl.innerHTML = `<div class="ek-modal">
    <h3>요구할 카드 지목</h3>
    <div class="ek-modal-row">
      ${choices.map(t => `<button class="ek-choice-btn" data-type="${t}">${TYPES[t].icon} ${TYPES[t].name}</button>`).join('')}
      <button class="ek-choice-btn" data-cancel="1">취소</button>
    </div>
  </div>`;
  overlayEl.querySelectorAll('[data-type]').forEach(b => {
    b.addEventListener('click', () => {
      overlayEl.hidden = true;
      submitMove({ ...baseMove, wanted: b.dataset.type });
    });
  });
  overlayEl.querySelector('[data-cancel]')?.addEventListener('click', () => { overlayEl.hidden = true; });
}

function renderReactModal() {
  const a = gameState.action;
  const hasNope = countType(P(gameState, mySeat).hand, 'nope') > 0;
  const isCanceled = a.nopes % 2 === 1;
  overlayEl.hidden = false;
  overlayEl.innerHTML = `<div class="ek-modal">
    <h3>🛑 무효화(Nope) 기회</h3>
    <p>${nameOf(a.actor)}의 <b>${actionName(a.type)}</b>${isCanceled ? ' (현재 취소 상태!)' : ''}<br>무효화 카드를 쓰시겠습니까?</p>
    <div class="ek-modal-row">
      ${hasNope ? `<button class="ek-choice-btn primary" id="m-nope">무효화 사용!</button>` : ''}
      <button class="ek-choice-btn" id="m-pass">넘기기</button>
    </div>
  </div>`;
  el('m-nope')?.addEventListener('click', () => submitMove({ t: 'react', nope: true }));
  el('m-pass')?.addEventListener('click', () => submitMove({ t: 'react', nope: false }));
}

function renderInsertModal() {
  const len = gameState.deck.length;
  overlayEl.hidden = false;
  overlayEl.innerHTML = `<div class="ek-modal">
    <h3>🧯 폭탄 해체 성공!</h3>
    <p>폭발 고양이를 덱의 몇 번째에 숨길까요? (현재 덱 ${len}장)</p>
    <div class="ek-modal-row">
      <button class="ek-choice-btn primary" data-pos="0">맨 위 (1번째)</button>
      ${len >= 1 ? `<button class="ek-choice-btn" data-pos="1">2번째</button>` : ''}
      ${len >= 2 ? `<button class="ek-choice-btn" data-pos="2">3번째</button>` : ''}
      <button class="ek-choice-btn safe" data-pos="${len}">맨 아래 (${len + 1}번째)</button>
      <button class="ek-choice-btn" data-pos="${Math.floor(Math.random() * (len + 1))}">무작위</button>
    </div>
  </div>`;
  overlayEl.querySelectorAll('[data-pos]').forEach(b => {
    b.addEventListener('click', () => submitMove({ t: 'insert', pos: +b.dataset.pos }));
  });
}

function renderPeekModal() {
  const cards = gameState.peek || [];
  overlayEl.hidden = false;
  overlayEl.innerHTML = `<div class="ek-modal">
    <h3>🔮 미래 보기 (맨 위 3장)</h3>
    <p>왼쪽이 다음에 뽑을 맨 위 카드입니다.</p>
    <div class="ek-peek-row">${cards.map(id => cardHTML(id)).join('')}</div>
    <div class="ek-modal-row"><button class="ek-choice-btn safe" id="m-peek-ok">확인</button></div>
  </div>`;
  el('m-peek-ok').addEventListener('click', () => submitMove({ t: 'peekDone' }));
}

function renderGiftModal() {
  const hand = P(gameState, mySeat).hand;
  const types = [...new Set(hand.map(typeOf))];
  overlayEl.hidden = false;
  overlayEl.innerHTML = `<div class="ek-modal">
    <h3>🎁 부탁 — 줄 카드 선택</h3>
    <p>${nameOf(gameState.gift.to)}에게 넘길 카드 1장을 고르세요.</p>
    <div class="ek-modal-row">
      ${types.map(t => `<button class="ek-choice-btn" data-type="${t}">${TYPES[t].icon} ${TYPES[t].name}</button>`).join('')}
    </div>
  </div>`;
  overlayEl.querySelectorAll('[data-type]').forEach(b => {
    b.addEventListener('click', () => submitMove({ t: 'give', type: b.dataset.type }));
  });
}

function renderGameOver() {
  const r = result(gameState);
  overlayEl.hidden = false;
  overlayEl.innerHTML = `<div class="ek-modal">
    <h3>🏆 게임 종료!</h3>
    <p>${r.summary}</p>
    <div class="ek-rank-list">
      ${r.ranking.map(item => `<div class="ek-rank-item${item.rank === 1 ? ' winner' : ''}">
        <span>${item.rank}위 · ${nameOf(item.seat)}</span>
        <span>${item.score}점</span>
      </div>`).join('')}
    </div>
    ${bridge.hasActiveMatch() ? `<div id="ack-status" class="ek-ack-status">${ackState === 'ok' ? '✅ 기록 저장 완료' : '⏳ 기록 저장 확인 중...'}</div>` : ''}
    <div class="ek-modal-row">
      ${bridge.hasActiveMatch() && ackState !== 'ok' ? `<button class="ek-choice-btn primary" id="m-retry-ack">기록 재전송</button>` : ''}
      ${isMultiplayer ? '': '<button class="ek-btn-art-replay" id="m-replay" type="button" aria-label="다시 하기">다시 하기</button>'}
    </div>
  </div>`;
  el('m-retry-ack')?.addEventListener('click', () => {
    bridge.retryResult();
    showToast('기록 재전송 요청됨');
  });
  el('m-replay')?.addEventListener('click', () => {
    overlayEl.hidden = true;
    startFromPayload({ mode: 'play', seed: Date.now(), players });
  });
}

// 기록 / 규칙 / 소리 버튼
// BGM 제어 (<audio id="baBgmAudio">는 <script> 이전 배치)
let bgmMuted = false;
function _getBgmEl() { return document.getElementById('baBgmAudio'); }
function _tryPlayBgm() {
  const bgm = _getBgmEl();
  if (!bgm || bgmMuted) return;
  bgm.volume = 0.28;
  bgm.play().catch(() => {});
}
document.addEventListener('pointerdown', _tryPlayBgm, { once: true });

el('btn-sfx').addEventListener('click', () => {
  const on = sfx.toggle();
  bgmMuted = !on;
  const bgm = _getBgmEl();
  if (bgm) {
    if (bgmMuted) bgm.pause();
    else _tryPlayBgm();
  }
  el('btn-sfx').classList.toggle('muted', !on);
  el('sfx-ico').textContent = on ? '🔊' : '🔇';
});
el('btn-log').addEventListener('click', () => {
  drawerEl.hidden = false;
  drawerEl.innerHTML = `<div class="ek-drawer-box">
    <h3 style="margin:0 0 10px;color:var(--gold-bright)">📜 진행 기록</h3>
    ${logs.length ? logs.map(l => `<div class="ek-log-line">${l}</div>`).join('') : '<div class="ek-log-line">아직 기록이 없습니다.</div>'}
    <button class="ek-btn-art-close" id="d-close" type="button" aria-label="닫기">닫기</button>
  </div>`;
  el('d-close').addEventListener('click', () => { drawerEl.hidden = true; });
});
el('btn-rules').addEventListener('click', () => {
  drawerEl.hidden = false;
  drawerEl.innerHTML = `<div class="ek-drawer-box">
    <h3 style="margin:0 0 10px;color:var(--gold-bright)">❓ 폭발 고양이 규칙</h3>
    ${TYPE_IDS.map(t => `<div class="ek-rule-row"><b>${TYPES[t].icon} ${TYPES[t].name}</b>: ${detailOf(t)}</div>`).join('')}
    <button class="ek-btn-art-close" id="d-close" type="button" aria-label="닫기">닫기</button>
  </div>`;
  el('d-close').addEventListener('click', () => { drawerEl.hidden = true; });
});
drawerEl.addEventListener('click', e => { if (e.target === drawerEl) drawerEl.hidden = true; });

// 부팅: iframe(아카이브 또는 Canvas) 내부면 READY 송신 후,
// 300ms 내 부모 아카이브 START가 오지 않으면 자동으로 단독 4인전 시작.
let booted = false;
function bootStandalone() {
  if (booted || gameState) return;
  booted = true;
  const saved = BA_SessionEngine.load(SAVE_KEY, d => d && d.state && d.state.phase !== 'over');
  if (saved && saved.state && saved.state.phase !== 'over') {
    players = saved.players;
    gameState = saved.state;
    logs = saved.logs || [];
    mySeat = Math.max(0, players.findIndex(p => p.type === 'human'));
    render();
    maybeScheduleBot();
  } else {
    startFromPayload({ mode: 'play', seed: Date.now(), players: DEFAULT_PLAYERS });
  }
}

if (bridge.isEmbedded) {
  bridge.sendReady();
  const forceArchive = location.hash.includes('ba_archive=1') || location.search.includes('archive=1');
  if (!forceArchive) standaloneTimer = setTimeout(bootStandalone, 450);
} else {
  bootStandalone();
}
