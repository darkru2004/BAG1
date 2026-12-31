# Azul (아줄) — BAS2 CASE 0.1.1 Handoff

- **gameId:** `azul` · **caseVersion:** `0.1.1`
- **players:** 2–4P (`competitive`, `auto`, `multiplayer`, `networkVersion: 1`, `onlineBots: true`)
- **assets:** `cover.png` (1024×1024), `spine.png` (256×1024), `bgm.mp3` (inline data URI in index.html)
- **engine:** Pure deterministic JSON state machine (`AZUL.newGame`, `AZUL.legalMoves`, `AZUL.applyMove`, `AZUL.botChoose`, `AZUL.viewFor`, `AZUL.result`) with embedded xorshift32 `rng`, attached via `BAS2Case.attach({ engine, ui, standalone })`.
- **FX / Dialogue:** Verbatim S1 shared FX (`board-drag`, `number-motion`, `render-budget`, `fxscenes`, `fx`); central BAS2 `BADialogue` snapshot embedded.
