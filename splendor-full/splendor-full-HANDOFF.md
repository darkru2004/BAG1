# splendor-full HANDOFF (v22 · BAS2-CASE-0.1.1 / V2.16)

- **Game ID**: `splendor-full`
- **Title**: 스플렌더 풀확장 (Splendor Full Expansion)
- **Version / UI Revision**: `1.0.0` / `uiRevision: 22`
- **CASE Version**: `0.1.1` (official `build-game.mjs` build, `aiDelay=800ms` native)
- **Supported Players / League**: `[2, 3, 4]` / `[2, 3, 4]`
- **Modes**: `competitive`, `auto`, `multiplayer` (`onlineBots: true`, `protocolVersion: 1`, `networkVersion: 1`)
- **Assets**: `cover.png` (1024×1024), `spine.png` (256×1024), `bgm.ogg` (dedicated BGM, loops during play, silent in `auto`, stops on end)

## V2.16 / CASE 0.1.1 Upgrade & Fixes in v21–v22
1. **Official BAS2-CASE-0.1.1 Runtime & Manifest**: Built via `case/tools/build-game.mjs`; `verify-game.mjs` static gate `PASS`. Fixed 21 JS template-literal `<img src="${...}">` tags via `imgTag()` so official `staticSource()` passes cleanly.
2. **Randomized First Player (No Seat-0 Hardcoding)**: `engine.create` selects `firstPlayer = Math.floor(rng.next() * n)` deterministically from seed; `endTurn(s)` rotates `(s.turn + 1) % s.n` and triggers round increment / equal-turn game end on wrap to `firstPlayer`.
3. **Character Dialogue (`character.lines`) Full Wiring**: Preserves `players[].character.lines` with built-in `BOT_LINES` fallback, consecutive duplicate suppression per seat, and `autoMode` silence.
   - Mapped events: `start`, `good`, `bad`, `block`, `overtaken`, `win`, `lose`, `draw`
   - N/A events: `assist` (purely competitive game; no cooperative/team assist mechanic)
4. **Native Bot Pacing**: Removed redundant `TURN_PACER` 820–900ms double queueing; relies on CASE 0.1.1's native 800ms `aiDelay` while preserving `SPL_JUICE` animations & foley SFX.
5. **Test-Mode Infinite Loop Fix**: Removed `if (test) return legal[0]` shortcut in `chooseAction` that caused `take [0] -> discard 0 -> ACTION_LIMIT` during `_testStep()` in automated smoke tests.
6. **7 Silk Road Cities (14 Faces)**: User confirmed official verification (2026-12-29); removed Provisional notice.

## Rules & Invariants Verified
- Base (90 cards, 10 nobles) + New Edition 4 modules (`city`, `post`, `stronghold`, `orient`) individually toggleable + All-in (`moduleMask = 15`).
- All-in 4 rules: Nobles + Cities coexist (`n+1` nobles always), Trading Posts persist after Orient LV3 `sacrifice`, opponent strongholds block Orient free acquisitions, end-of-turn order (`discard >10` → `post` → `noble` → `city`).
- Orient 4 edge cases: free acquisition is `paid=false`, `virtualGold2` + `gold-double` stack, `units: 2` counts as 2 discount / 1 card, `sacrifice` prioritizes copied cards.
- Zero `createOscillator` synthetic SFX, zero `ranking[0]` winner bug, zero circular portraits (`border-radius: 50%` on portraits = 0).

## Pre-Submission Audit Summary (v22)
- **PASS (Executed on exact built `index.html`)**:
  - `verify-game.mjs` static gate (`caseVersion: 0.1.1`, exact runtime/manifest bytes, cover 1024×1024, spine 256×1024, `bgm.ogg`, `splendor-full-HANDOFF.md`)
  - `node --check` on all 3 `<script>` blocks
  - Engine 8-function contract, card/tile counts, view privacy & snapshot size (`1,114 bytes < 60KB`)
  - First-player fairness across 200 seeds × 2p/3p/4p (`2p:[98/102]`, `3p:[62/75/63]`, `4p:[49/49/56/46]`)
  - Full game turn-equality & legality across 2p/3p/4p × Base & All-in
  - `BAS2Case.createController` E2E: `auto:{2,3,4}:{44,77}` × Base & All-in (12 matches), `play:competitive:{2,3,4}`, and all 6 `online` combos (`2:2, 3:2, 3:3, 4:2, 4:3, 4:4`) with identical peer `RESULT`
  - AI skill gap check (skill 10 vs skill 1, 20 matches: 14W vs 6W, 0 ties)
  - `character.lines` override, fallback, and consecutive dedup check
- **Confirmed by User**:
  - 7 Silk Road City tiles (14 faces) official condition vectors
- **NOT_RUN (Sandbox VM lacks Playwright / usable headless Chromium & external network)**:
  - `case/tools/browser-check.py` (real browser runner & `trusted-browser-report.json`)
  - Real browser 3-viewport screenshot inspection (`390x844`, `750x1200`, `1200x750`)
  - Live Cloudflare Workers multiplayer E2E & real-device audio/BGM playback check

## v22 Hotfix
- Fixed `my-bar-v7` player score badge: switched from `.opp-score-crest` to `.score-badge` with `.my-bar-v7 .portrait-box .score-badge` gold crest webp asset and `z-index: 3` above `.portrait-box::after` (`z-index: 2`).
- Fixed game-over ranking modal to render in standalone local mode (`context.local`) as well as Board Archive (`context.acked`), displaying `rank`, `score`, and tie-breaker card count with working rematch/exit controls.

## Final Submission Package (`splendor-full-v1.0.0-uiRev22.zip`)
- **Reviewed HTML Exact Match**: `splendor-full-v22.html` === ZIP `index.html` (`SHA-256: a70b98f7b8ff09273be28fe638cfc276b6e3641303e77c76bfd2eccf85fbf48e`, `2,605,778 bytes`)
- **File Integrity Table**:
  - `index.html`: `2,605,778 bytes` · SHA-256 `a70b98f7b8ff09273be28fe638cfc276b6e3641303e77c76bfd2eccf85fbf48e`
  - `game.json`: `544 bytes` · SHA-256 `5ed972b1821ef6134503c61e37c1a83dca99ffcf5036ca0e9a1e55473341949e`
  - `cover.png`: `1,389,830 bytes` · SHA-256 `2642253b381723934fa7f5131b8396d126029eefa1f10d5d60b920968404448f`
  - `spine.png`: `559,556 bytes` · SHA-256 `287bb6ac401a34c028215c04646562f3c5fb25549c7ef4572eb44b3560bb8161`
  - `bgm.ogg`: `677,504 bytes` · SHA-256 `0471ab3eb563c0472d404f6bb1b0bad63b25021a2a43e559753792e197e4314b`
