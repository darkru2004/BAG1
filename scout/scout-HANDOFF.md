# SCOUT (스카우트) — BAS2 CASE 0.1.1 Handoff

- **gameId:** `scout` · **caseVersion:** `0.1.1`
- **players:** 2–5P (`competitive`, `auto`, `multiplayer`, `networkVersion: 1`, `onlineBots: true`)
- **assets:** `assets/cover.png` (1024×1024), `assets/spine.png` (256×1024), `assets/bgm.mp3` (inline data URI in index.html)
- **engine:** Pure deterministic JSON state machine (`scBuildDeck`, `scDealRound`, `scLegalActions`, `scValidateAction`, `scApplyAction`, `computeCompetitionRanking`, `baViewFor`) attached via `BAS2Case.attach({ engine, ui, standalone })`.
- **FX / Dialogue:** Verbatim S1 shared FX (`BA_FXEngine`, `BA_NumberMotion`, `BA_TokenEngine`); central BAS2 `BADialogue` snapshot embedded.
