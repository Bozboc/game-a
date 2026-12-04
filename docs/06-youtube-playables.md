# 06 — YouTube Playables: Feasibility & Requirements

**Verdict: feasible.** Mall Mogul is a single-player HTML5/JS game with small
assets and no backend — exactly what Playables supports. It needs a dedicated
build target that swaps in the Playables SDK for saving, pausing and audio.

> Requirements change — re-read the official certification pages before submission.

## Key requirements (as of Dec 2026 research)

| Area | Requirement | Our plan |
|---|---|---|
| Initial bundle | MUST < 30 MiB, SHOULD < 15 MiB | Budget < 10 MiB |
| Total bundle | Default cap 250 MiB | Far below |
| Per file | MUST < 30 MiB, recommended ≤ 512 KiB | Split atlases |
| Save data | Use SDK `saveData()/loadData()`; MUST < 3 MiB, SHOULD < 500 KiB; JSON-serializable; **no other save mechanism** | `YouTubeSaveAdapter`; save < 100 KiB |
| Old saves | MUST load saves from previous versions without errors | Versioned schema + migrations |
| Exit save | Final flush is best-effort, max 64 KiB | Save frequently, not only on exit |
| Loading | Call `firstFrameReady` then `gameReady` only when player can interact | Called from Preload → Mall scene |
| Pause | Halt loop, audio, input, rendering on `onPause` until `onResume`; must **not** use Page Visibility API | Playables lifecycle adapter |
| Audio | Respect `ytgame.system.isAudioEnabled()` + `onAudioEnabledChange` | Audio gate |
| Network | No external calls; all data in the bundle | No CDN fonts/scripts in this build |
| Monetization | Not covered in our research — confirm before adding ads/IAP | v1 has none |

## Process

1. Build and polish the web version first.
2. `npm run build:playables` → test with the Playables SDK test suite / local harness.
3. Apply via the YouTube Playables partner / developer program (access is application-based).
4. Pass certification (stability, integration, design requirements).

## Sources

- [Stability & performance requirements](https://developers.google.com/youtube/gaming/playables/certification/requirements_stability)
- [Integration requirements](https://developers.google.com/youtube/gaming/playables/certification/requirements_integration)
- [Design requirements](https://developers.google.com/youtube/gaming/playables/certification/requirements_design?hl=en)
- [SDK reference](https://developers.google.com/youtube/gaming/playables/reference/sdk)
- [Getting started](https://developers.google.com/youtube/gaming/playables/reference/getting_started)
- [Certification FAQ](https://developers.google.com/youtube/gaming/playables/support/certification_faq)
