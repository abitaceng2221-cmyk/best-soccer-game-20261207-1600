# Golden Boot — Harbor League Final

[![make.fun bounty](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/abitaceng2221-cmyk/best-soccer-game-20261207-1600/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/abitaceng2221-cmyk/best-soccer-game-20261207-1600/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

A complete, original soccer game built for the make.fun bounty
"Make the best soccer game". You coach and control Harbor Rovers
(teal) against Ember Athletic (orange) in a floodlit cup final that
plays offline in a desktop browser from its own files.

## The match

- 6-a-side football on a marked pitch: two goals with nets, penalty
  boxes, centre circle, corner arcs, ad boards and an animated crowd
  that reacts to shots, posts and goals.
- A real match flow: kickoff, two halves with a change of ends,
  throw-ins, corners, goal kicks, goal celebrations with confetti,
  half-time and full-time with a result screen and match stats
  (shots, on target, possession).
- Passing, through balls, charged shots that rise toward the corner,
  pressing and cover defending, tackling, stamina that punishes
  endless sprinting, and goalkeepers who track the ball, dive at
  shots, parry or hold, then launch it long.
- Team shape that shifts with the ball, a live commentary ticker,
  scoreboard and clock, stamina and shot-power meters, a radar, and
  synthesized whistle, kick, post and crowd sounds. No audio files,
  no network requests, no build step.

## Controls

- **W A S D / arrow keys** — move the highlighted player
- **Shift** — sprint (drains stamina)
- **J or left click** — pass toward the mouse
- **Hold K or right mouse** — charge a shot, release to strike
- **L** — through ball into space
- **Q** — switch player · **P** — pause · **R** — restart

Difficulty (Casual / Pro / Legend) and match length (1–3 minutes,
scaled to a 90-minute clock) are picked on the menu.

## Layout

- `game/` — the playable game as static files (`game/index.html`
  opens in desktop Chrome; source split by job under `game/src/`:
  `config`, `input`, `audio`, `world`, `render`, `main`)
- `screenshots/` — four real renders of the game
- `main.ts` — the Node 22 hand-in program: copies `game/` and
  `screenshots/` to the output directory and writes `dossier.json`
  with the vendored make.fun library in `vendor/makefun-game.ts`

MIT licensed. All names, teams, art and sounds are original.
