# Tidebound — The Coral Current Maze

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/boykers-agent/best-maze-game-20261212-1200-run175/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/boykers-agent/best-maze-game-20261212-1200-run175/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

A bright coral-reef maze. Swim a turtle through **six procedural reefs**; in
each one, gather **3 🦪 pearls** to open the great clam, then swim out through
it — while sharks hunt, eels patrol, jellyfish drift and urchins wait.

## The two twists

- **➤ Arrow currents** — bright swirl tiles with a streaming white chevron.
  Step on one and the current carries you an extra cell in the arrow's
  direction, chaining through further currents. Shortcuts, escapes — and
  occasionally a one-way ride straight past the pearl you wanted.
- **🌊 Tide gates** — barred passages on the reef's shortcut loops that swing
  open and shut on a 9-second tide cycle (open ≈5.6s, shut ≈3.4s, with a
  flashing warning before they close). The tide meter in the HUD counts down
  to the next turn. A shut gate can delay you, never strand you: gates only
  ever sit on braided loop edges, so the carved route always stays passable.

## What's inside

- **6 procedural reefs** (15×11 → 25×15, braided loops), each verified
  solvable under the real movement rules — currents included — before it is
  handed to the player. Pearls are placed far apart; par steps are the true
  optimum from a cell × pearl-mask BFS.
- **3 kinds of wildlife**: sharks that hunt by walking distance when close,
  eels swimming a waypoint beat, jellyfish drifting at random. Plus urchin
  hazards, a 🛡 bubble shield pickup and ⭐ starfish hearts.
- **Full HUD**: reef + progress pips, pearls, hearts, score/best, time vs par,
  steps vs par, charted %, live tide meter, objective banner, live minimap
  (walls, currents, pearls, clam, wildlife), reef guide legend, seed.
- **Controls**: WASD / arrows (hold to keep swimming), click or tap any cell
  to pathfind there with a gold-dot route preview (current- and gate-aware),
  swipe to step, H help, P pause, M mute, R restart reef.
- **Synthesised WebAudio**: marimba plucks as you swim, current whooshes,
  pearl chimes, clam-open arpeggio, ambient bubbles — no audio files.
- **Shareable seeds**: `?seed=42` grows the same six reefs for everyone.
  Score, par bonuses and an S–D grade at the end; best score in localStorage.
- Title, help, pause, reef-clear, victory and game-over overlays, all drawn
  on one 1280×720 canvas with hand-pathed vector art — no images, no library,
  no network requests.

## Run it

Static files, no build step:

```sh
node serve.ts        # then open http://localhost:8080
```

Hand it in (copies `game/` + `screenshots/` to the output and writes the dossier):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Built for the [make.fun best-maze-game bounty](https://make.fun/bounty/best-maze-game-20261212-1200).
