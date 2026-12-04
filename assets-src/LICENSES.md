# Asset licenses

Record every **external** asset here (source URL, author, license, attribution text).

## Original art (no external licence needed)
All SVGs in `assets-src/props`, `assets-src/ui` and `assets-src/tokens` are original
drawings made for this project (hand-written SVG and `tools/gen_props.py`).
They follow the genre's visual language but copy no art, names or layouts from any
commercial game.

Sound is generated at runtime with the Web Audio API (`src/game/audio.ts`): the background music and every sound
effect are synthesised from oscillators and noise, so there are no audio files and nothing to license.

## External assets
None yet.

## Fonts
- Nunito (SIL OFL 1.1) — planned game font; bundle the font file locally (no CDN) before the Playables build.
