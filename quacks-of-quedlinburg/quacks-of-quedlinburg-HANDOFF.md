# 돌팔이 약장수들 (The Quacks of Quedlinburg) — 최종 납품 & 인수인계 (BAS2 V2.10)

작성일: 2026-12-27 · 대상 플랫폼: Board Archive Season 2 (`BAS2` / `BAG1`)

## 1. 기본 정보
- **영구 ID**: `quacks-of-quedlinburg`
- **버전 / uiRevision**: `1.0.0` / `uiRevision: 1`
- **규격**: `GAME-DEVELOPMENT.md` **BA S2 V2.10** / `protocolVersion: 1` / `networkVersion: 1`
- **지원 인원 / 모드**: `2~4인` (`leaguePlayers: [2, 3, 4]`), `competitive`, `auto`, `multiplayer`, `onlineBots: true`
- **확장·옵션**: 재료 책 `1~4세트` (`options.bookSet`), 시험관 뒷면 보드 (`options.testTubes`)
- **스타일 방향**: 2안 — 로열 연금술 에디션 (CODE ZERO 이미지 에셋화)

## 2. 최종 납품 정본 & 해시
- **`quacks-full.html` (v15 최종 채팅방 검수 정본 = ZIP 내 `index.html` 바이트 동일)**:
  - 크기: `3,877,518` bytes (3.70 MB)
  - SHA-256: `9cb3bf85535e2276de3d44d17a0028e7bb520bf485e26a0c27a8e21dfb02c722`
  - 잔여 `./` 경로: **0건** · 외부 `http(s)` URL: **0건** · `node --check`: **PASS**
- **`game.json`**: SHA-256 `78d8110a6c2933a4b3e4536629ad850decb13fe0b3ded5bacccfea0b3ce126c5`
- **`assets/cover.png`**: `1024×1024 RGBA`, bbox `(128, 72, 896, 952)` = 정확히 `768×880`, SHA-256 `ddba6327836af60531e228e0a0444d8db89763a00dc7b14329871e6a23908cf1`
- **`assets/spine.png`**: `256×1024 RGBA`, bbox `(0, 0, 256, 1024)`, SHA-256 `58410718df3a3ff595c923c546d479c6cb7ac364d4d33902aae9aa27d5de9fef`
- **`assets/bgm.mp3`**: `736,585 bytes` (61.3초 루프), SHA-256 `2ec81e51b53992a50efa1e23b1a5436122cb20e6a5b9f85f4a0e4b8ed8b321c0`

## 3. 구현 완료 내역 (v1 → v15 누적)
- **규칙·엔진 (`engine.js`)**:
  - 54칸 가마솥 트랙(`0..53`), 루비 15칸, 쥐꼬리 22칸, 시험관 12보상, BGG 보정 칩 공급량(`216+3=219`).
  - 점술 카드 24종 전원 연결 완료 (v8에서 미구현이던 `강력한 재료`·`두 번째 기회`·`차오르는 솥` 3종 엔진 연결 및 단위 테스트 통과, `fortuneLog` 실시간 발동 로그).
  - 매트릭스 자동 검증 `240/240` + 신규 점술 포함 `60/60`, AI 티어 분리 (`Lv1-2 0.0% < Lv3-4 9.0% < Lv5-7 39.0% < Lv8-10 52.3%`, 2인 `82.5%`).
- **CODE ZERO 아트 & UI**:
  - `cauldron_board_engraved.png` (54칸 정확한 코인·VP 각인), 8종 재료 칩 재컷아웃, `badge_{1,2,4}.webp`.
  - `fortune_card_front.webp` (3:4 금장 타로 점술 카드 앞면, 워터마크 복원, `118px` 펼침 배치 + 확대 모달).
  - `rat_tail_track.webp` (황동 쥐꼬리 따라잡기 풀폭 가로 트랙 바, `내 점수`·`1등 점수`·중간 꼬리 표시).
  - `test_tube_rack.webp` 우측 배치, 3:4 세로 금장 포트레이트 카드, `책·옵션·소리` 하단 전용 줄 이동.
- **1:1 봇 동기화 & 공식 BAS2 V2.10 캐릭터·대사 규격**:
  - 추출 단계에서 플레이어 1회 행동마다 활성 봇이 1회씩 반응(`140ms` 스태거), 스톱·폭발 후 잔여 봇 진행.
  - `character.expressions` 5키(`neutral`/`happy`/`thinking`/`surprised`/`defeated`) → `portrait` → 이니셜 폴백.
  - `character.lines` 9키(`start`/`good`/`bad`/`block`/`overtaken`/`assist`/`win`/`lose`/`draw`) 호스트 제공 데이터 전용 출력(창작 대사 0줄, `auto` 모드 무음·무연출).
- **공식 `postMessage` V2.10 & 온라인**:
  - `{ type, protocolVersion: 1, payload }` 봉투 통일 (`READY`, `START`, `RESULT`, `ACK`, `NET_SEND`, `NET_RECEIVE`, `NET_STATUS`, `NET_ERROR`).
  - `humanSeats.includes(fromSeat)` AI 위조 패킷 차단, `sanitizeStateForSeat` 비공개 주머니 구성 제거, `importmap`/`data:` 제거 순수 IIFE 인라인 번들.

## 4. 검증 현황 (PASS vs NOT_RUN)
### PASS (실측 완료)
- `quacks-full.html` v15 문법(`node --check`), 잔여 `./` 0건, 외부 URL 0건
- `engine.js` 240/240 매트릭스 + 60/60(신규 점술 3종 단위 테스트 포함) + AI 400판/200판 티어 분리
- `cover.png`(1024×1024, bbox 768×880) · `spine.png`(256×1024) 실파일 치수/RGBA 확인
- `protocolVersion: 1` 봉투, `NET_RECEIVE`, `NET_ERROR`, `humanSeats` 위조 차단 코드 확인
- ZIP 내 `index.html`과 최종 검수본 `quacks-full.html` SHA-256 일치

### NOT_RUN (미실행 — 플랫폼·실기기 검증 필요)
- `BAG1/tests/smoke.py --game quacks-of-quedlinburg`
- `BAS2/tools/register-game.mjs`
- 실제 Cloudflare Workers 중계 서버 2인+ / 인간+봇 혼합 온라인 완주(`RESULT`/`ACK`) 및 재접속 E2E
- 태블릿 세로(`750×1200`) · 가로(`1200×750`) 실화면 최종 캡처 대조
- 실기기 터치·BGM 청취·회전 유지 검증
