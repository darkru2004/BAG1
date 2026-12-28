# Castle Panic — approved standalone-only migration
- Source: user-supplied castle-panic-standalone-src.zip, index.html SHA-256: 56382cd192d248b9589a6ef508b03c53722ec72e0b7855117345e42284350b50
- Original game bytes preserved except one additive audio element/bridge; removal reproduces original SHA-256 exactly. No game rule, AI, UI layout, FX or card logic rewritten.
- User-provided bgm.ogg is embedded byte-for-byte (media volume 25%, loop, shared existing sound mute button, pause when hidden). Separate bgm.ogg retained.
- Metadata declares standalone only, 2–6 seats (one local human + native AI), local standard and cooperative settings. No CASE, auto, online, BAS2 profile/character injection, managed records or save/resume. No artificial READY/RESULT.
- Test: standalone-specific smoke gate checks actual iframe load, media decoding/play, viewports and no managed results. Not a full rules/AI/difficulty audit; no CASE compliance claim.
