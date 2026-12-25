# Ten Crowns

A 3D open-wheel racing game that runs in the browser. Ten tracks, seven rivals, one goal: win them all.

**[Play in the browser](https://sebastianstrus.com/ten-crowns/)**

![Cockpit view on Night Rain](docs/night-rain.jpg)

## Features

- **Ten tracks** with their own scenery, light and weather
- **Championship:** win on every track to take the trophy; progress and best laps are saved in the browser
- **Seven rivals** at three levels: Relaxed, Fast and Ruthless
- **Three cameras:** cockpit with a working steering wheel display and mirrors, helmet and chase
- **Optional assist** for braking and steering, off by default
- **Keyboard and touch** controls
- **Procedural content:** cars, scenery, textures and sound are generated in code, with no model, image or audio files

| Corkscrew Canyon | Inferno Island |
|---|---|
| ![Corkscrew Canyon](docs/corkscrew-canyon.jpg) | ![Inferno Island](docs/inferno-island.jpg) |

![Track selection menu](docs/menu.jpg)

## Tracks

| # | Track | Setting | Conditions |
|---|---|---|---|
| 1 | Night Rain | Floodlit street circuit | Rain |
| 2 | Corkscrew Canyon | Golden hills and a blind drop | Dry |
| 3 | Azure Riviera | Seaside streets and a tunnel | Dry |
| 4 | Storm Forest | Fast, hilly woodland | Rain |
| 5 | Mirage Grand Prix | Desert under lights | Dry, night |
| 6 | Sakura Pass | Mountain road in blossom | Dry |
| 7 | Glacier Run | Alpine snow and a tunnel | Light snow |
| 8 | Neon Bay | Neon city | Rain |
| 9 | Royal Park | Autumn parkland | Dry |
| 10 | Inferno Island | Volcano and lava fields | Dry, ash |

## Controls

| Key | Action |
|---|---|
| Arrow keys or WASD | Drive |
| Space | Boost |
| C | Change camera |
| R | Back to track |
| P or Esc | Pause |
| M | Sound on or off |

On a touch screen, use the on-screen buttons.

## Run locally

There is nothing to install or build. The game uses ES modules, so it needs a local web server:

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>. An internet connection is needed, because three.js and the font load from a CDN.

## Code

| File | Contents |
|---|---|
| `js/main.js` | Game loop, driving physics, rivals, cameras, menu and championship |
| `js/tracks.js` | Definitions of the ten tracks |
| `js/track.js` | Track geometry, racing line and speed profile |
| `js/world.js` | Road, barriers, buildings, sky, weather and post-processing |
| `js/nature.js` | Terrain, plants, water, lava, mountains and landmarks |
| `js/car.js` | Car model, cockpit and steering wheel |
| `js/gfx.js` | Shared shaders, textures and geometry helpers |
| `js/audio.js` | Engine, weather and effects made with Web Audio |

Built with JavaScript, GLSL and [three.js](https://threejs.org).

## License

Copyright (c) 2026 Sebastian Strus. All rights reserved.

The code is public for viewing only. You may not use, copy, modify or distribute it without written permission. See [LICENSE](LICENSE).
