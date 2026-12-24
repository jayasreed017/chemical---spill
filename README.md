# Chemical Spill (G0992)

An emergency-response grid puzzle in HTML5, CSS and vanilla JavaScript.

## Run
Open `index.html` in a browser. No installation is needed.

## Controls
- Click or tap a tile next to your route to add it. Click a route tile to remove it.
- WASD or arrow keys (on-screen arrows on touch devices) walk the worker along the route.
- R restarts the level. Esc pauses and resumes.

## Levels
1. **Initial Containment** (90 s, unlimited supplies): build a route around one spill to the exit.
2. **Hazardous Facility** (120 s, 39 supplies): connect both switches and the exit, walk over both switches, then leave. Removed tiles are not refunded.

## Losing
Stepping into chemicals, running out of time, or using all supplies before the route is complete.

## Scoring
Level 1: 500. Level 2: 1000 plus 50 per unused supply. Both add 10 per second left. Each switch adds 100. Each invalid tile click costs 20.
