# Exploding Kittens (폭발 고양이) — BAS2 CASE 0.1.1 Handoff

- **gameId:** `exploding-kittens` · **caseVersion:** `0.1.1`
- **players:** 2–4P (`competitive`, `auto`, `multiplayer`, `networkVersion: 1`, `onlineBots: true`)
- **assets:** `assets/cover.png` (1024×1024), `assets/spine.png` (256×1024), `assets/bgm.mp3` + all WebP card/UI art bundled inline as data URIs into single `index.html`.
- **engine:** Deterministic JSON state machine (`newGame`, `legalMoves`, `applyMove`, `botChoose`, `viewFor`, `remoteMoveOK`, `result`) with embedded `rngSeed`, attached via `BAS2Case.attach({ engine, ui, standalone })`.
- **FX / Dialogue:** Verbatim S1 shared FX (`BA_FXEngine`, `BA_NumberMotion`, `BA_CardEngine`, `BA_SoundEngine`); central BAS2 `BADialogue` snapshot embedded.
