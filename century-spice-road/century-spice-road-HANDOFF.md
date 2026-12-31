# Century: Spice Road (센추리: 향신료의 길) — BAS2 CASE 0.1.1 Handoff

- **gameId:** `century-spice-road` · **caseVersion:** `0.1.1`
- **players:** 2–5P (`competitive`, `auto`, `multiplayer`, `networkVersion: 1`, `onlineBots: true`)
- **assets:** `assets/cover.png` (1024×1024), `assets/spine.png` (256×1024), `assets/bgm.mp3` (inline data URI in index.html)
- **engine:** Pure deterministic JSON state machine (`newGame`, `legalMoves`, `applyMove`, `netLegal`, `botChoose`, `result`) attached via `BAS2Case.attach({ engine, ui, standalone })`.
- **FX / Dialogue:** Verbatim S1 shared FX (`ba-s1-shared-fx`) wired to cube/coin/score bursts; central BAS2 `BADialogue` snapshot embedded.
