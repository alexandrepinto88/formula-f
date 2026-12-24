# Fórmula F

Jogo de corrida 3D para navegador, no computador ou no celular. Versão 2, completa.

Link: https://alexandrepinto88.github.io/formula-f/

A primeira versão, só com Interlagos, continua em https://alexandrepinto88.github.io/f1-interlagos/

## Créditos

- Traçado e largura das pistas: [TUMFTM/racetrack-database](https://github.com/TUMFTM/racetrack-database) (LGPL-3.0). Mônaco: [bacinger/f1-circuits](https://github.com/bacinger/f1-circuits) (MIT)
- Relevo, linha de corrida e numeração das curvas: [TracingInsights/2025](https://github.com/TracingInsights/2025) (Apache-2.0)
- Som da torcida: ["Crowd Cheer", de FoolBoyMedia](https://freesound.org/s/397434) (CC0)
- Sons do Monster Truck (convertidos para MP3 e com o silêncio cortado):
  - ar soltando: ["Steam release sounds", de bart](https://opengameart.org/content/steam-release-sounds) (CC0)
  - carro velho amassado: ["Crash Collision", de qubodup](https://opengameart.org/content/crash-collision), ["27 Metal Audio Samples", de Black Lodge Games](https://opengameart.org/content/27-metal-audio-samples-sfx) e ["75 CC0 breaking / falling / hit sfx", de rubberduck](https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx) (CC0)
  - motor gravado, só para comparar (`?motor=gravado`): [trator a diesel gravado por Monika Widzicka, projeto Work With Sounds / Museu de Engenharia Municipal de Cracóvia](https://commons.wikimedia.org/wiki/File:WWS_TractorUrsusC342engine.ogg), licença [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); recortado em um trecho de 3,3 s que se repete sem emenda
- 3D: [three.js](https://threejs.org) (MIT), cópia em `vendor/three`
- Fonte: [Saira](https://github.com/Omnibus-Type/Saira) (SIL Open Font License 1.1), cópia em `vendor/fonts`

Projeto pessoal, sem fins comerciais e sem vínculo com a Fórmula 1 ou com os autódromos.

## For developers

Plain ES modules, no build step: GitHub Pages serves the repository as it is. Layers, each using only the one below:
`src/screens` (home, setup, game HUD, map) → `src/rules` (practice) → `src/engine` (track, ground, vehicle, physics, pit, barriers, scenery, camera, sound, hologram, loop) → `data` (tracks, vehicles).
Track files are baked offline by `tools/bake_tracks.mjs` (see `tools/README.md`). Headless checks are in `tests/`. Plan and progress: `docs/SPEC.md`, `docs/PROGRESS.md`. Run `node tools/stamp.mjs` before every push. Version 3 starts at `docs/V3_START_HERE.md`.
