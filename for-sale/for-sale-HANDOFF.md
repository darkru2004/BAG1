# For Sale (포 세일) — BAS2 CASE 0.1.1 Handoff

- **gameId:** `for-sale` · **caseVersion:** `0.1.1`
- **players:** 3–6P (`competitive`, `auto`, `multiplayer`, `networkVersion: 1`, `onlineBots: true`)
- **assets:** `assets/cover.png` (1024×1024), `assets/spine.png` (256×1024), `assets/bgm.m4a` (inline data URI in index.html)
- **engine:** Pure deterministic JSON state machine (`createGameState`, `applyMove`, `viewFor`, `chooseAIMove`, `buildBas2Ranking`) supporting base & advisors modes and simultaneous sell phase, attached via `BAS2Case.attach({ engine, ui, standalone })`.
- **FX / Dialogue:** Verbatim S1 shared FX (`ba-s1-shared-fx`) wired to gavel/coin/card motions; central BAS2 `BADialogue` snapshot embedded.
