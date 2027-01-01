# Lobo 77 (로보 77) — BAS2 CASE 0.1.1 Handoff

- **gameId:** `lobo-77` · **caseVersion:** `0.1.1`
- **players:** 2–8P (`competitive`, `auto`, `multiplayer`, `networkVersion: 1`, `onlineBots: true`)
- **assets:** `cover.png` (1024×1024), `spine.png` (256×1024), `bgm.mp3` (inline data URI in index.html)
- **engine:** Deterministic JSON state machine (`lobo77.newGame`, `legalMoves`, `applyMove`, `botChoose`, `result`, `viewFor`) with embedded `rngSeed`, attached via `BAS2Case.attach({ engine, ui, standalone })`.
- **FX / Dialogue:** Verbatim S1 shared FX (`ba-s1-shared-fx`) wired to dial/chip/card FX; central BAS2 `BADialogue` snapshot embedded.
