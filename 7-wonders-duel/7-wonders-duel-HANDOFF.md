# 7 Wonders Duel (세븐 원더스 듀얼) — Board Archive Season 2 인계 문서

- **패키지 버전**: `v1.0.0` (`uiRevision: 1`, `protocolVersion: 1`, `networkVersion: 1`)
- **적용 기준**: `GAME-DEVELOPMENT.md` V2.6 (`2026-12-27`)
- **에디션 범위**: Base Edition (기본판 73장 + 불가사의 12장 + 진보 토큰 10종)
- **아트 컨셉**: UFC 경쟁형 고대 문명 (어두운 슬레이트/철 리벳/해머드 브론즈 + 묵직한 석재 톤)
- **인원/모드**: 2인 전용 (`supportedPlayers: [2]`, `leaguePlayers: [2]`, `modes: ["competitive", "auto", "multiplayer"]`, `onlineBots: false`)

## 1. 파일 목록 및 무결성 해시

| ZIP 내 경로 | 용도 | 크기 (Bytes) | SHA-256 |
| --- | --- | ---: | --- |
| `index.html` (`7-wonders-duel.html`) | 독립형 실행 HTML (빌드·에셋·BGM 내장) | 6,419,749 | `65c429b41bee023f1c1de15a26c07620ec9a71b8ab846117d9317182e2ffb07a` |
| `game.json` | V2.6 메타데이터 매니페스트 | 573 | `0873605b1e370a432b4cc24c6990f62951c749ed6143e26c7c9193e02af1746f` |
| `assets/cover.png` | 고정 박스 커버 (`1024×1024` RGBA, 외곽 bbox `x=128..895, y=72..951` = `768×880`) | 1,431,599 | `130e530dc5c8b89a1629a8f83b7c61667ddd74e3ac7f0126731f6350fe0a993e` |
| `assets/spine.png` | 고정 박스 책등 (`256×1024` RGB 풀블리드, `cover.png` 좌측 면 투시 원근 적용) | 515,433 | `52c4451e2054c6b1b669dd6aed8e56df2d71c1b6946a8d69a4ace0990d9658fe` |
| `assets/bgm.mp3` | 전용 BGM 전체 트랙 (`178.5s`, 스테레오 `96k` MP3) | 2,143,122 | `ebfdac6cc611084395d0ca0dd92cc3a0b68fc720ef313f29c976f248d727ed65` |

- 독립형 HTML 내부에는 72초 모노 루프 BGM(`64k` MP3, base64 data URI)이 내장되어 있으며, `auto` 모드에서는 음소거(`♪ AUTO`) 동작.

## 2. V2.6 준수 현황

| 항목 | 상태 | 비고 |
| --- | --- | --- |
| `game.json` 스키마 (`version`, 정수 `uiRevision`, `nameKo/En`, `supportedPlayers`, `leaguePlayers`, `onlineBots`) | 완료 | `version: "1.0.0"`, `uiRevision: 1`, `onlineBots: false` |
| 고정 박스 아트 (`cover.png`, `spine.png`) | 완료 | Pillow 측정: `cover.png` `(1024,1024) RGBA bbox=(128,72,896,952)`, `spine.png` `(256,1024) RGB` |
| 전용 BGM 및 토글 (`#btn-bgm` + 볼륨 슬라이더) | 완료 | 첫 사용자 제스처 재생, 루프, 종료 시 정지 |
| 기본 캐릭터 (`조조`, `리바이 아커만` Lv.10 WebP) | 완료 | 온라인 프로필 초상화 `<= 12,000`자 제한 준수 |
| BAS2 V1 / Phase 1.5 네트워크 가드레일 | 완료 | 2인 제한(`NET_ERROR` `INVALID_PLAYER_COUNT`), `humanSeats` 개별 `NET_SEND`, `NET_STATUS` boolean 신뢰, 매치당 `RESULT` 1회(`resultEmittedForMatch`) |
| 공용 토큰 엔진 (`mountTokenEngine`) | 완료 | S1 공용 엔진 2인자 시그니처 연결 |
| 모바일 세로 / 태블릿 레이아웃 | 완료 | 모바일 세로 `AI도시`/`내도시` 슬림 바 + 롤업/롤다운 오버레이 드로어(피라미드 점프 없음), 태블릿은 확장 스택 유지 |
| 불가사의/진보 토큰/카드 상세 한국어 UI | 완료 | `showCardInspector`, `showWonderInfo`(지불 가능 실시간 표시), `showProgressInfo`(10종 설명 `KO_PROGRESS_DESC`) |
| 불가사의 건설 후 선택지 멈춤 버그 수정 | 완료 | `actor === 0 && legal.length > 0 && legal.every(a => a.slot == null && a.kind !== 'select_wonder')` 포괄 감지 적용 |
| 게임 종료 점수판 (`showEndModal`) | 완료 | 항목별 점수 브레이크다운 UFC 석재 보드 스타일 적용 |

## 3. 연출·오디오(FX / SFX) 인벤토리

- **중후한 석재/청동 톤 FX (6종 + 카드 비행)**: 저채도/저명도(`opacity` 절제, `860–940ms` 잔향), 약한 화면 흔들림(`1.5px/3px`), 승리 시 상승하는 금빛 불티 / 패배 시 회색 재, `UfcFx.flyCard` (플레이어·AI 공통 500ms 감속 비행, `5deg` 기울기).
- **합성 Web Audio SFX (8종)**: `playSfx` 경유 저음역 석재 타격(`108–185Hz`), 워 혼(`98–146Hz`), 청동 종(`220–440Hz`) 튜닝.
- **투명 글로우 스프라이트 (4종)**: `goldBurst`, `crimsonSlash`, `scienceOrb`, `shockRing` (순수 RGBA 알파 채널 변환, `mix-blend-mode: screen` 미사용).

## 4. CODE ZERO UI 크롬 현황

- **적용 완료**: `milBoard`(19칸 석재 군사 보드, 중앙 금빛 월계수 칸 정렬 및 폰 정중앙 고정), `wonderBuiltStamp`(붉은 밀랍 `완료` 인장), `profileFrame`(3:4 리벳 철/청동 초상 프레임), `hudSlatePanel`(다크 슬레이트 리벳 패널 텍스처), 6종 한국어 석재 버튼(`메뉴`, `자동`, `상세`, `보기`, `닫기`, `음악`), 4종 하단 석재 액션 버튼(`판매 (+3)`, `건설`, `불가사의`, `취소`).
- **잔여 경미 항목**: 일부 보조 배지/테두리 및 동적 리스트 구분선은 경량 CSS 스타일 유지.

## 5. 검증 완료 항목 vs. 샌드박스 미검증 항목

### 검증 완료 (로컬 샌드박스 Node VM / Python / 육안 확인)
- `index.html` (`7-wonders-duel.html`) 단일 `<script>` 블록 `vm.Script` 구문 통과 (`SYNTAX_OK`).
- `gameVersion: '1.0.0'`, `KO_PROGRESS_DESC` 10종 키(`agriculture`, `architecture`, `economy`, `law`, `masonry`, `mathematics`, `philosophy`, `strategy`, `theology`, `urbanism`), `showProgressInfo`, `showEndModal`, `mountTokenEngine`, `flyCard`, `resultEmittedForMatch` 존재 확인.
- `cover.png`, `spine.png` 해상도/모드/bbox 실측 검증 및 ZIP 엔트리 무결성 확인.
- 모바일 실기기 스크린샷으로 군사 폰 중앙 정렬, 선택 배너 고정, `아피아 가도` 마이너스 기호 비율, 불가사의 `완료` 스탬프, 카드/불가사의 팝업 레이아웃 확인.

### 샌드박스 미검증 (플랫폼 통합 환경에서 확인 필요)
- Cloudflare Workers 릴레이(`s2-7-wonders-duel`) 기반 실제 2클라이언트 온라인 멀티 E2E 테스트.
- `BAG1/tests/smoke.py` 및 `BAS2/tools/register-game.mjs` 등록 스크립트 실행.
- Playwright/헤드리스 브라우저 자동 렌더링·회귀 테스트.
- 실기기 모바일 브라우저 환경에서의 BGM 자동재생/음소거 및 장시간 루프 테스트.

## 6. 제출 안내

- 본 패키지는 Google Drive 제출 폴더(`Board Archive 신규 게임 제출`)에 **미업로드 상태**다.
- 최종 완료 선언 시 `7-wonders-duel-v1.0.0-uiRev1.zip`과 동일한 `7-wonders-duel-HANDOFF.md`를 업로드한다.

## 7. BAS2 연결 패치 v1.0.1

원납품 v1.0.0의 규칙·AI 평가·아트는 유지. 상기 파일 해시는 원납품본 기준. 자동 경기 양측 진행 및 RESULT 스키마, 좌석별 호스트 스냅샷/행동 검증, 재접속 동기화 연결을 수정. 실제 온라인 서버·기기 검증은 별도 필요.
