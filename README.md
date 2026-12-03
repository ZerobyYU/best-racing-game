# Sunset Grand Prix

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/ZerobyYU/best-racing-game/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/ZerobyYU/best-racing-game/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

A top-down circuit racer for the [make.fun racing game bounty](https://make.fun/bounty/best-racing-game-20261202-2000): four cars, three laps, one sunset circuit.

## The game

- The whole loop is always on screen: striped mown grass, red-and-white kerbs, a chequered start/finish line, a grandstand with a crowd, trees and a pond inside the loop.
- Arcade driving: accelerate, brake and reverse, steering that bites harder the faster you go, grass that drags you down, a soft track edge you slide along instead of sticking to, and car-to-car bumping.
- Three computer rivals (Nova, Ember, Mint) each aim a different distance into every corner, picked by the race seed, with a touch of rubber-banding so the pack stays together.
- A proper race: 3-2-1-GO lights, a lap counter, live places (1st–4th), speed in km/h, race/lap/best-lap clocks, a minimap with every car on it, and results that fill in live as each rival crosses the line. Close finishes use the crossing fraction inside the physics tick.
- Your best finish is kept between visits, by place first, then by time. Small WebAudio beeps for the lights and the finish; no audio files, no network requests while playing.

## Controls

- `↑` / `W` accelerate, `↓` / `S` brake and reverse, `←` `→` / `A` `D` steer
- `Space` / `Enter` or click: start, race again
- `P` / `Esc`: pause or resume the lights or the race
- On touchscreens, separate steering, gas, brake and pause buttons appear. Steering and throttle can be held at the same time.

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

## Layout

- `game/index.html` — the page; `game/src/` — the game, one job per file:
  - `config.js` — tuning, colours, the loop's waymarks, the four drivers
  - `track.js` — the loop as a smooth closed spline, sampled evenly
  - `world.js` — handling, computer rivals, laps, places, clocks
  - `render.js` — all painting: loop, cars, HUD, minimap, cards
  - `input.js` — keyboard and touch
  - `shots.js` — the staged screenshot scenes (`?shot=start|play|duel|end`)
  - `main.js` — boot, the fixed-tick loop, screens
  - `random.js` — the seeded dice that makes races repeatable
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`
- `screenshots/` — four real renders of the game, taken in a headless browser
- `shots.json` — the queries that stage each screenshot

## Screenshots

Staged with `?shot=…&seed=…` and taken from the real game running in a browser — never edited or composited:

1. `1-start.jpg` — title card over the demo race
2. `2-play.jpg` — mid-race, lap 3
3. `3-duel.jpg` — the pack bunched up early in the race
4. `4-finish.jpg` — the results card
