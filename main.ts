// Ember Maze hand-in program (Node 22, standard library only).
//
// The playable game lives in game/ as plain static files. This program
// copies game/ and screenshots/ into the output directory the grader
// provides (/output, or MAKEFUN_OUTPUT_DIR when run locally) and writes
// dossier.json there using the kit's vendored buildDossier, so the
// judge reads exactly the summary the gate rebuilds and compares.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// Caps mirror the scorer's limits: dossier text, screenshot count and
// size, and the game tree's entry/byte/path budgets.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('dossier.json written to ' + out);
} catch (err) {
  console.error('main.ts: no dossier.json written: ' + (err instanceof Error ? err.message : String(err)));
  process.exitCode = 1;
}
