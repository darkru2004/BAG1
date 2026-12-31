# Patchwork (패치워크) — BAS2 CASE 0.1.1 Handoff

- **gameId:** `patchwork` · **caseVersion:** `0.1.1`
- **players:** 2P (`competitive`, `auto`, `multiplayer`, `networkVersion: 1`, `onlineBots: false`)
- **assets:** `assets/cover.png` (1024×1024), `assets/spine.png` (256×1024), `assets/bgm.mp3` (inline data URI in index.html)
- **engine:** deterministic JSON state (`newGame`, `legalMoves`, `applyMove`, `botChoose`, `result`) attached via `BAS2Case.attach({ engine, ui, standalone })`. 완전 정보 게임이므로 view 는 상태 전체 복사본.
- **FX / Dialogue:** 기존 Web Audio SFX·단추/스티치 FX 유지, 중앙 `BADialogue` 스냅샷 내장.
