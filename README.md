# Fórmula F

Jogo de corrida 3D para navegador, no computador ou no celular. **Em construção.**

Link: https://alexandrepinto88.github.io/formula-f/

A primeira versão, só com Interlagos, continua em https://alexandrepinto88.github.io/f1-interlagos/

## Créditos

- Traçado e largura das pistas: [TUMFTM/racetrack-database](https://github.com/TUMFTM/racetrack-database) (LGPL-3.0). Mônaco: [bacinger/f1-circuits](https://github.com/bacinger/f1-circuits) (MIT)
- Relevo, linha de corrida e numeração das curvas: [TracingInsights/2025](https://github.com/TracingInsights/2025) (Apache-2.0)
- Som da torcida: ["Crowd Cheer", de FoolBoyMedia](https://freesound.org/s/397434) (CC0)
- 3D: [three.js](https://threejs.org) (MIT), cópia em `vendor/three`
- Fonte: [Saira](https://github.com/Omnibus-Type/Saira) (SIL Open Font License 1.1), cópia em `vendor/fonts`

Projeto pessoal, sem fins comerciais e sem vínculo com a Fórmula 1 ou com os autódromos.

## For developers

Plain ES modules, no build step: GitHub Pages serves the repository as it is. Layers, each using only the one below:
`src/screens` (home, setup, game HUD, map) → `src/rules` (practice) → `src/engine` (track, ground, vehicle, physics, pit, barriers, scenery, camera, sound, hologram, loop) → `data` (tracks, vehicles).
Track files are baked offline by `tools/bake_tracks.mjs` (see `tools/README.md`). Headless checks are in `tests/`. Plan and progress: `docs/SPEC.md`, `docs/PROGRESS.md`.
