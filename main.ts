// Hand-in program for Golden Boot, a soccer game built for the
// make.fun bounty "Make the best soccer game".
// Node 22, standard library only. It copies game/ and screenshots/
// from beside this file into the output directory and writes
// dossier.json there with the vendored make.fun library, which is
// what the judge reads. Outside the grader, MAKEFUN_OUTPUT_DIR
// stands in for /output.

import { cpSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The grader mounts /output under a read-only parent, so the
// directory itself must never be deleted: create it, then empty
// only its contents.
mkdirSync(out, { recursive: true });
for (const entry of readdirSync(out)) {
  rmSync(join(out, entry), { recursive: true, force: true });
}

cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// Refuse to hand in a broken bundle: the gate wants 3 or 4
// screenshots beside a playable game/index.html.
const shots = readdirSync(join(out, 'screenshots'))
  .filter((name) => /\.(png|jpe?g)$/i.test(name));
if (shots.length < 3 || shots.length > 4) {
  throw new Error(`expected 3 or 4 screenshots, found ${shots.length}`);
}
if (!readdirSync(join(out, 'game')).includes('index.html')) {
  throw new Error('game/index.html is missing');
}

const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
console.log(
  `Golden Boot handed in: game, ${shots.length} screenshots and dossier written.`,
);
