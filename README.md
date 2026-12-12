# Ember Maze

[![make.fun competition](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/shinobu00013/ember-maze-20261212/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/shinobu00013/ember-maze-20261212/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

An entry for the make.fun bounty [Make the best maze game](https://make.fun/bounty/best-maze-game-20261212-1200).

You are the last firefly of the hollow. The gate home only opens for a
full lantern, so wander three stone mazes — First Hollow, Cold
Galleries, and The Deep Hearth — gathering three ember shards in each
before slipping through the EXIT gate. Your map fills in as you
explore, the clock never stops, and every step is counted.

## How to play

- **WASD / arrow keys** — move tile by tile
- **Click a tile** — the firefly walks the shortest open route there
- **P** — pause, **R** — restart the level, **M** — mute
- **Enter** — begin, resume, or continue

Mazes are carved from a seed (recursive backtracker with a few extra
loops knocked through), the gate stands on the room farthest from your
starting corner, and shards are spread across far rooms so collecting
them tours the whole maze. Sound is synthesized live with WebAudio —
there are no audio files, no libraries, and no network requests.

## Run it

```sh
node serve.ts        # play at http://localhost:8080
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # build the dossier
```

Screenshot poses are deterministic: append `?shot=start&seed=7`,
`?shot=play&seed=7`, or `?shot=end&seed=7` to stage each scene.

## License

MIT — see [LICENSE](LICENSE).
