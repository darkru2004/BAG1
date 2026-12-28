# L.A.M.A. (`lama`) — BAS2 V2.11 HANDOFF

- **게임 ID / 버전**: `lama` / `2.0.0` (`caseVersion: 0.1.0`, `uiRevision: 11`)
- **엔트리 / 에셋**: `index.html` (단일 완결형 HTML), `manifest.json`, `assets/cover.png`, `assets/spine.png`, `assets/bgm.ogg`
- **런타임 유지**: 기존 `BAS2 CASE 0.1.0` 런타임, S1 공통 FX 엔진, `EMBEDDED.bgm`(기존 OGG 내장), `EMBEDDED.chars`(AI 초상화), 카드 앞면 `face-1`~`7` · 뒷면 `back` 원본 유지
- **Artisan UI Kit V2 (CODE ZERO)**: 45종 WebP RGBA 스프라이트 내장 (세로/가로 월넛+안데스 테이블, 중앙 만다라 원판, 라마 배너, 양피지 손패 트레이, 말풍선, 세로 모달 프레임, 안데스 초상화 프레임, 골드 발광 턴 링, `1`/`10` 벌점 칩, 소리/메뉴 아이콘, `포기`/`탈락` 배지, `0`~`9`/`+`/`-`/`·`/`점`/`장` 숫자 스프라이트, 한글 버튼·라벨 9종)

## 적용 완료 수정 이력
1. 6인(`count-5`) 세로 레이아웃 `3 / 2` 배치 + 초상화 확대
2. 뽑기 더미 시꺼먼 `::before` 버그 제거 → 잔여 장수 비례 계단식 카드 적층
3. 버리기 더미 `eventSeq` 고정 시드 불규칙 회전·오프셋 스택 (최대 6장)
4. 6인 윗줄(1~3번) 말풍선 상단 반전 배치(`::before scaleY(-1)`), 아랫줄 침범 제거
5. 봇 차례 골드 글로우(`z-index: 1`)가 이름표(`z-index: 12`) 덮던 레이어 오류 수정
6. 정산 모달 패딩 보강(테두리 글자 이탈 해소) + `is-settle` 중앙 더미 축소
7. 최종 정산 화면 등수 오름차순(1위→꼴찌) 정렬 및 `1위`/`2위`/`3위` 배지 표시
8. 봇이 라운드 종료 시 런타임 `pump()`가 80ms 후 `next`를 자동 호출해 팝업이 즉시 사라지던 문제를 UI 버퍼(`heldRoundArgs` / `heldNextArgs`)로 차단 (`계속하기` 클릭 시 해제, `auto` 모드 무영향)
9. Standalone/로컬에서 `새 게임`/`닫기` 클릭 시 호스트 이벤트(`rematch`/`exit`) 전송 후 런처 복귀 fallback 추가

## 검증 결과
- `check_web_app.py`: `OK: no issues found.` (오류 0, 경고 0)
- `assets/spine.png`: `256×1024` (1:4)
- `assets/cover.png`: `1024×1024` RGBA, 외곽 투명, BBox `768×881` (`x=128..895`, `y=72..952`), 좌측면 `spine.png` 투시 합성
- `assets/bgm.ogg`: 기존 내장 OGG 원본 추출 (`58744` bytes)

## 남은 점검 사항 (호스트 연동 시)
- `buttons/btn-rules.png` 우하단 테두리 바깥 1px 워터마크 잔흔 (필요 시 교체)
- 태블릿 세로(`750×1200`) / 가로(`1200×750`) 별도 목업 PNG 파일 생성 (레이아웃 자체는 미디어 쿼리 대응 완료)
- 실제 Board Archive 호스트 환경에서 `rematch` / `exit` / 멀티플레이 `acked` 동기화 최종 확인
