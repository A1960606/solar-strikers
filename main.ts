// Entry program: hand in game/ + screenshots/ and write the judge's dossier.
// Node 22, standard library only. Run: node main.ts
// Outside the grader, MAKEFUN_OUTPUT_DIR selects the output directory.

import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const output = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const gameSource = join(here, 'game');
const shotsSource = join(here, 'screenshots');
const gameTarget = join(output, 'game');
const shotsTarget = join(output, 'screenshots');

// The scorer's gate limits. Only text_max_bytes changes the dossier bytes; the
// rest make this program refuse exactly where buildDossier would refuse.
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(output, { recursive: true });
rmSync(gameTarget, { recursive: true, force: true });
rmSync(shotsTarget, { recursive: true, force: true });
cpSync(gameSource, gameTarget, { recursive: true });
mkdirSync(shotsTarget, { recursive: true });
if (existsSync(shotsSource)) cpSync(shotsSource, shotsTarget, { recursive: true });

try {
  const dossier = buildDossier(output, caps);
  writeFileSync(join(output, 'dossier.json'), dossier);
  console.log(`main.ts: wrote ${join(output, 'dossier.json')} (${dossier.byteLength} bytes)`);
} catch (error) {
  if (!(error instanceof DossierError)) throw error;
  console.error(`main.ts: no dossier.json written: ${error.message}`);
  process.exitCode = 1;
}