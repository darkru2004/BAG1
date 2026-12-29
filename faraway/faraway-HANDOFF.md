# 파라웨이 (Faraway) · BAS2 CASE 0.1.1 최종 인수인계서 (v1.6.2 · uiRevision 9)

- 작성일: 2026-12-29
- 기준 규격: **BAS2 GAME-DEVELOPMENT.md V2.16**
- 게임 ID: `faraway` · 버전: `1.6.2` · `uiRevision: 9` · `caseVersion: "0.1.1"`
- 지원 인원 / 리그 인원: `2~7인` (7인은 지하 세계 확장 자동 적용)
- 지원 모드: `competitive`, `auto`, `multiplayer` (`networkVersion: 1`, `onlineBots: true`)

## 1. 최종 정본 파일 및 SHA-256
- `index.html`: 공식 `BAS2/case/tools/build-game.mjs` 산출 단일 실행본 (임시 전체화면 버튼 미포함)
  - SHA-256: `3ae6181b2227282022dfb7d3633b00203eb442984ee4549964216eebeca2762e`
- `game.json`: SHA-256 `7fbdfd2051ca49b9068ae6b6f517269ca40178e8353b243b5229c91708b9831f`
- `assets/cover.png`: `1024×1024` RGBA 투명 PNG, V2.2 고정 외곽 `768×880` (`(128,72,896,952)`), 외곽 투명 `alpha=0`, 좌측면 `spine.png` 순수 원근 합성 (최대 픽셀 오차 `0`)
- `assets/spine.png`: `256×1024` RGBA PNG (세로 `파라웨이` / `FARAWAY`, 나침반·해시계 아치)
- `assets/bgm.ogg`: `43.64s`, stereo Vorbis (`D Lydian`, 88 BPM, 16마디 심리스 루프, `353,533 B`). HTML 내부에는 iOS/Android/PC 전 브라우저 호환을 위해 동일 곡 64 kbps MP3(`342 KB`)를 base64 내장.

## 2. 핵심 변경 내역 (v1.6.2 → uiRevision 9)
- **모바일 7인 상단 `3 + 4` 배치**: `.hud-top` 최상단 고정 복원, 1줄(3명) `R1/8`~`🔊/새판` 중앙 배치 + 2줄(4명) 전체 폭 배치 → 초록 양탄자 침범 `0px` (`390×844` `+26.4px`, `412×915` `+37.6px`).
- **9-slice 호두나무 시장 트레이 + 높이 고정**: `tray_market` 하단 40px 투명 여백 제거(`720×268`), `border-image` 적용 및 `container-type: inline-size`(`cqw`)로 `8→4→2→1→0장` 변화 시 트레이 높이 변동 `0px` (`390×844`/`412×915`/`750×1200`). 8장 전부 트레이 내부 수납.
- **성소 카드 위치 이동**: 획득 성소 카드를 `R1~R8` 위가 아닌 **덱 더미 바로 우측** 수평 정렬(`midYDiff = 0.0px`).
- **FX · 봇 애니메이션 · BGM**:
  - `draft` 연출 4.6배 폭발 버그 수정 (단일 카드 목적지 + 균일 스케일 클램프 `0.42~1.18×`).
  - 봇 제출(`play` 카드 뒷면→덱), 봇 시장 카드 획득(`draft` 실제 카드→봇 좌석), 봇 성소 획득(성소 덱→봇 좌석) 비행 연출 및 글로우 연결.
  - `v.over` 조기 반환 수정으로 종료 시 BGM 정지(`paused: true, currentTime: 0`), 역순 정산 웨이브, 컨페티, 승패 대사 정상 작동.
  - `FW_BGM` 첫 사용자 조작 재생·루프·음소거(`#btn-mute` SFX 동기화)·종료 정지·백그라운드 일시정지·`auto` 무음 연동.
  - `bg_table` 우하단 `✦` 워터마크 제거, 인간 `내 탐험` 명패 가독성·체크 배지 위치·확인 버튼 대비·결과 모달 `4×2` 그리드 수정.
- **공식 CASE 0.1.1 규격 적합화**: `data-fwimg` 하이드레이션 적용 및 공식 `build-game.mjs` 빌드 → `verify-game.mjs` `static: pass`.

## 3. 검수 결과
- **[PASS]** 공식 `BAS2/case/tools/verify-game.mjs` (`static: pass`, `caseVersion: 0.1.1`)
- **[PASS]** Node 300판 전수 감사 (`2~7인 × 50판`, 기본/확장/고급 시작): `orderViolations=0`, `privacyLeaks=0`, `sancTriggerBugs=0`, `r8Bugs=0`, `rankBugs=0`, `determinismOk=true`, 선턴 좌석 분포 균등 (`2P 49.4/50.6%` ~ `7P 11.7~17.1%`)
- **[PASS]** 헤드리스 Chromium 4뷰포트(`390×844`, `412×915`, `750×1200`, `1200×750`) 7인/2인 실화면 캡처, 8라운드 완주, BGM 수명주기(`START`/`MUTE`/`UNMUTE`/`FINISH`/`AUTO`), 봇/인간 카드 비행 12건, 트레이 높이 고정 검증
- **[PENDING/CHECK]** `BAS2/case/tools/browser-check.py` (아카이브 공식 리포트 실행 대상 — 병합 시 생성 및 `register-game.mjs --report` 검증)
- **[NOT_RUN]** 실제 Cloudflare Workers 중계 서버 외부 기기 다중 접속 실검증 (로컬 iframe 중계는 `browser-check.py`로 검증)

## 4. 유의사항
- 라이브 테스트에 사용된 임시 `전체화면` 버튼은 최종 정본 `index.html` 및 최종 납품 ZIP에 포함되지 않습니다.
