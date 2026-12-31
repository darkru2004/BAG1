# Cartographers (지도제작자들) — BAS2 CASE 0.1.1 Handoff

- **gameId:** `cartographers` · **caseVersion:** `0.1.1`
- **players:** 2–5P (`competitive`, `auto`, `multiplayer`, `networkVersion: 1`, `onlineBots: true`)
- **assets:** `assets/cover.png` (1024×1024), `assets/spine.png` (256×1024), `assets/bgm.mp3` (inline data URI in index.html)
- **engine:** Pure deterministic JSON state machine with simultaneous turn submission (`cgDrawNext`, `cgEndSeason`, `cgValidateMove`, `chooseAIMove`, `scoreSeason`) attached via `BAS2Case.attach({ engine, ui, standalone })`.
- **FX / Dialogue:** Verbatim S1 shared FX (`BoardDrag`, `createNumberMotion`); central BAS2 `BADialogue` snapshot embedded.
