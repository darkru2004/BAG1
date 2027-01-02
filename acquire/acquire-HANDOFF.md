# **어콰이어 (Acquire) — BAS2 인수인계 문서 (HANDOFF)**

# **CURRENT LATEST**

* **최종 HTML**: `index.html` (원본: `acquire-v06.html` → V2.22 병합 보정 적용, gameVersion: `1.2.2` / uiRevision: `6` / caseVersion: `BAS2-CASE-0.1.1`) — [acquire-v06.html](https://drive.google.com/file/d/1hymEC4hiP0bD8bCJBzDufACPSIQfVVpK/view?usp=drivesdk)  
* **병합 보정 사항 (`uiRevision: 5 → 6`)**:
  * `#ba-case-manifest`를 `game.json`(`cover`/`spine`/`bgm` 포함)과 바이트 일치 정규화, `HANDOFF.md` → `acquire-HANDOFF.md`, 개발용 체크포인트 제외.
  * 플랫폼 관리 `BADialogue` 블록 내장(`dialogue_build.py acquire --embed`), `BADialogue.start()` 동기화, 자체 고정 대사 fallback 전면 제거(`found`/`merger`/`safe`/`buy` → `good`, `win` → `win`).
  * UI 버그 수정: `#game > *` CSS 우선순위로 `.modal-backdrop`이 하단에 밀리던 현상 수정(`position: fixed` 복원), `panel-modal` 상단 장식이 로비 제목 `"어콰이어"`를 가리던 문제 수정(`border-image-slice: 104 72 60 72 fill`), 로비 버전 표기 `v1.0 → v1.2.2`, 모바일 `"월드와..."` 말줄임 해소, 태블릿 세로 `"보유 주식 없음"` 1줄 고정, 인라인 SVG `favicon` 추가.
* **업로드 일시**: `2027-01-02 09:55 KST` (병합 보정: `2027-01-02`)  
* **기준 규격**: `GAME-DEVELOPMENT.md` V2.22 / `AGENTS.md` V2.18 / `PLATFORM.md` V2.15  
* **등록 에셋**:  
  * [game.json](https://drive.google.com/file/d/1w4-34n3GdQ085o3DSnz7nhnlacm_yU9a/view?usp=drivesdk) (version `1.2.2`, uiRevision `6`, cover/spine/bgm 연결 완료)  
  * [assets/cover.png](https://drive.google.com/file/d/1KDN8oEwDP-HTK-5T_fUxvDu11RrYA2BW/view?usp=drivesdk) (1024×1024 RGBA 투명 PNG, V2.22 고정 투영 bbox 769×881, outside alpha=0, spine 원근 오차 0\)  
  * [assets/spine.png](https://drive.google.com/file/d/1P0bB38Y1njsaQCA8tdk9ddOT37ruy53j/view?usp=drivesdk) (256×1024 PNG)  
  * [bgm.ogg](https://drive.google.com/file/d/18j8Z4cueEKwAdm2cI4ccwn3uN9mJZrSG/view?usp=drivesdk) (64초 루프 1960s 라운지 재즈 Vorbis, 455 KB, HTML 내장 \+ 독립 파일)  
  * [src/acquire-src-v06.zip](https://drive.google.com/file/d/1xulx-1GUM9eXhOnzOz0iirPFdRMzlLWV/view?usp=drivesdk) (SHA-256: `12a3fbf7b1a45b46404de25e2f5a8781e9a0ed393ea0369b9bd7292268457195`)  
* **주의**: 폴더 루트에는 최신 정본 `acquire-v06.html` 1개만 유지한다. 이전 버전(`acquire-v04.html` 등)은 `archive/` 폴더로 이관 완료.

# **1\. 완료된 작업 (v04 → v06)**

* **그랜드마스터 AI 및 10단계 단조 난이도/성향 고도화 (`engine.js`)**  
  * Lv.9\~10 제로-얼로케이션(Int8Array/Int32Array) 고속 결정론적 몬테카를로 롤아웃 엔진(CRN Progressive Halving 6→18롤아웃) \+ 공개 모드 즉승 번들 솔버 \+ 비공개 모드 공개정보 전용 합법 샘플링 구현.  
  * Lv.10 그랜드마스터 벤치마크: 4인 클래식 공개 50.0% vs V04×3, 4인 클래식 55.0% vs Lv.5×3, 2인 클래식 80.0% vs V04, 4인 클래식 비공개 66.0% vs V04×3, 4인 타이쿤 50.0% vs Lv.5×3 (39.0% vs V04×3).  
  * Lv.1\~10 단조 계단 (4인 클래식 vs Lv.5×3, 각 60판): 평균 자산 \$13,747 → \$23,392 → \$32,452 → \$35,695 → \$36,493 → \$39,767 → \$41,660 → \$41,940 → \$42,237 → \$44,893 (100% 단조 상승).  
  * 4종 성향 분화 (Lv.8, 100판): AGGR 21.0%, RISK 29.0%(합병 시 Keep 4.79주/판), PAT 28.0%(합병 1.73회/판 최저, 안전체인 매수 최고), BLUF 22.0%(다중 체인 분산 매수 71.6%).  
  * 봇 이상행동 감사 (2\~6인 혼합 170판, 27,835턴): 불법 액션 0, 승기 종료 누락 0, 패배 자폭 종료 0, 0주 안전체인 자폭 잠금 0, 차익교환 거부 블런더 0, 타임아웃 0\.  
  * 2\~6인 × 100판 \= 500판 자동 시뮬 PASS (에러 0 / 불법 0 / 미완료 0, 64.6\~100.1ms/판) \+ 비트 단위 결정론 10/10 PASS.  
* **V2.21+ 필수 게임 종료 단계별 정산 연출 (`ui-app.js` / `style.css`)**  
  * 결산 개시 → 활성 호텔 체인별 순차 배당/매각(실시간 자산 상승, \+\$ 델타 배지, 순위 변동) → 우승자 공개(파티클·SFX·대사·정산 내역서) 구현.  
  * 연출 건너뛰기 버튼 및 auto 모드 무대기/무음 처리, 최종 순위 \#1..\#N 정렬 및 컴팩트 모달(데스크톱 800px 무스크롤) 검증 완료.  
* **BAS2 패키지 에셋 및 3-뷰포트 실브라우저 검증**  
  * `cover.png` / `spine.png` (V2.22 픽셀 일치 검증 PASS) 및 전용 `bgm.ogg` 제작·내장 완료.  
  * Chromium 156 3-뷰포트(1280×800, 834×1194, 390×844) 최대 6인 실화면 검수: 가로 넘침 0, 모바일 헤더 겹침 0, 원형 봇 프로필 0, 콘솔/페이지 에러 0\.

# **2\. 남은 작업 (아카이브 실환경 최종 확인)**

1. 아카이브 레포 환경에서 `python3 BAG1/tests/smoke.py --game acquire` 및 `BAS2/tools/register-game.mjs` 최종 실행.  
2. 실제 Cloudflare Workers 중계 서버에서 2클라이언트(인간 2명 \+ AI 2명 혼합 포함) 접속·동기화·재접속·정상 종료(RESULT/ACK) 실검증.

# **3\. 검수 상태 (PASS / NOT\_RUN 구분)**

| 검수 항목 | 상태 | 비고 |
| :---- | :---- | :---- |
| **공식 룰(클래식+타이쿤+2인 더미+\$100 올림)** | `PASS` | `engine.js` 및 2023 Renegade/Arclight 대조 완료 |
| **2\~6인 × 100판(500판) 자동 시뮬 & 결정론** | `PASS` | 500/500 에러·불법·미완료 0, 결정론 10/10 |
| **AI Lv.1\~10 계단 / 4종 성향 / 27,835턴 이상행동 감사** | `PASS` | 단조 상승·성향 분화·치명적 블런더 0 |
| **게임 종료 단계별 정산 연출 (라이브 DOM \+ 건너뛰기)** | `PASS` | Chromium 156 실검증, 무스크롤·\#1 정렬 확인 |
| **cover.png / spine.png V2.22 픽셀 투영 & bgm.ogg** | `PASS` | outside\_alpha=0, spine\_diff=0, 64초 Vorbis 내장 |
| **3-뷰포트(1280×800 / 834×1194 / 390×844) 6인 실화면** | `PASS` | 가로 넘침 0, 모바일 헤더 겹침 0, 에러 0 |
| **온라인 V1 로컬 2인간+2AI 비공개 격리** | `PASS` | 손패·주식 누출 0, 174스텝 정상 종료 |
| **공식 smoke.py / register-game.mjs** | `NOT_RUN` | 아카이브 레포 환경 실행 대기 |
| **온라인 V1 Cloudflare Workers 2클라 실서버** | `NOT_RUN` | 실서버 환경 검증 대기 |

