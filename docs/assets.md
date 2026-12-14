# Third-party assets

| Asset | Files | Source | Licence | Attribution |
|---|---|---|---|---|
| Bungee (display font) | `public/fonts/bungee-400-latin.woff2` | Google Fonts, by David Jonathan Ross | SIL Open Font License 1.1 | Not required; keep the licence with redistributions |
| Barlow Condensed 600/800 (stat and UI font) | `public/fonts/barlow-condensed-600-latin.woff2`, `barlow-condensed-800-latin.woff2` | Google Fonts, by Jeremy Tribby | SIL Open Font License 1.1 | Not required; keep the licence with redistributions |

Everything else in the game (models, textures, HUD art, title scene) is original and procedural. That includes the mouse cursors in `public/cursors/` (a bone arrow and a hazard-yellow arrow for clickable things), hand-drawn as SVG for this project and applied in `src/styles/index.css` for mouse users only.

## Audio

All sound effects and both music loops in `public/audio/` are original and procedural. They are synthesized (noise, oscillators, envelopes) by `scripts/generate-sounds.mjs` with a seeded random generator, so `npm run generate:sounds` reproduces them byte for byte. No third-party audio is used.

Playback uses [howler.js](https://howlerjs.com/) (MIT licence, no attribution required), wrapped by `src/services/audio/`.
