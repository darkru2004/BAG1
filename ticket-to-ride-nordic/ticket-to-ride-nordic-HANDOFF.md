# Ticket to Ride: Nordic Countries (티켓 투 라이드: 북유럽) — BAS2 CASE 0.1.1 Handoff

- **gameId:** `ticket-to-ride-nordic` · **caseVersion:** `0.1.1`
- **players:** 2–3P (`competitive`, `auto`, `multiplayer`, `networkVersion: 1`, `onlineBots: true`)
- **assets:** `assets/cover.png` (1024×1024), `assets/spine.png` (256×1024), `assets/bgm.mp3` (inline data URI in index.html)
- **engine:** Deterministic JSON state machine (`TTRCore.create`, `legalMoves`, `TTRCore.apply`, `botChoose`, `viewFor`, `remoteMoveOK`, `result`) attached via `BAS2Case.attach({ engine, ui, standalone })`.
- **FX / Dialogue:** Verbatim S1 shared FX (`makeFx`, `createNumberMotion`); central BAS2 `BADialogue` snapshot embedded.
