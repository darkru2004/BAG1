# Jaipur (자이푸르) — BAS2 CASE 0.1.1 Handoff

- **gameId:** `jaipur`
- **version:** `1.0.3` · **caseVersion:** `0.1.1` · **uiRevision:** `10`
- **players:** 2P (`competitive`, `auto`, `multiplayer`, `networkVersion: 1`, `onlineBots: false`)
- **assets:** `assets/cover.png` (1024×1024), `assets/spine.png` (256×1024), `assets/bgm.mp3`
- **engine:** Pure deterministic JSON state machine (`createRoundState`, `getAllLegalMoves`, `applyMove`, `viewFor`, `chooseAIMove`, `computeRanking`) attached via `BAS2Case.attach({ engine, ui, standalone })`.
- **FX / Dialogue:** Verbatim S1 shared FX (`render-budget` + `fxscenes` + `fx` + `number-motion`) wired to move pops; central BAS2 `BADialogue` snapshot embedded.
