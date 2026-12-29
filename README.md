# Beamwright

A light-bending puzzle game that runs in any modern browser. No login, no tracking, no server.

Play: https://rotimiajasa.github.io/beamwright/

- `index.html`: the game, its rules and level generator
- `game3d.js`: the 3D table (falls back to a flat board without WebGL)
- `vendor/`: three.js 0.170.0 (MIT licence)
- `fonts/`: Gloock and Atkinson Hyperlegible
- `img/`: pictures rendered from the game itself

To run it locally: `python3 -m http.server`, then open http://localhost:8000
