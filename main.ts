// Harbour Lights Derby — make.fun entry point (Node 22, standard library only).
//
// The game is the plain static site in game/: a night-time 5-a-side match between Harbour Lights
// (blue, the player's side) and Market Rovers (red), two minutes on the clock, one keyboard player
// alongside four AI teammates and a diving keeper. A desktop browser loads it offline from
// game/index.html and its ES modules — no library, no network.
//
// Handing it in means copying game/ and screenshots/ (three JPG renders, the first by name the
// cover) next to each other in the output directory, then writing dossier.json there: the summary
// the judge reads, produced by the vendored make.fun library. Outside the grader's container,
// MAKEFUN_OUTPUT_DIR stands in for /output:
//
//   rm -rf out && mkdir -p out && MAKEFUN_OUTPUT_DIR=./out node main.ts
//
// To play locally, `node serve.ts` and open http://localhost:8080.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { closeSync, lstatSync, openSync, readSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DossierError,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const entryRoot = fileURLToPath(new URL('.', import.meta.url));
const handIn = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps, read from reference/gate.json. Only text_max_bytes changes the dossier's bytes;
// the rest are here so this program refuses whatever the scorer would refuse (screenshots beyond
// four or 256 KiB, game/ beyond 993 entries or 48 MiB, a game path beyond 1000 bytes).
const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** Copy the playable site and its screenshots into the hand-in directory. */
function stage(): void {
  mkdirSync(handIn, { recursive: true });
  cpSync(join(entryRoot, 'game'), join(handIn, 'game'), { recursive: true });
  mkdirSync(join(handIn, 'screenshots'), { recursive: true });
  const shots = join(entryRoot, 'screenshots');
  if (existsSync(shots)) cpSync(shots, join(handIn, 'screenshots'), { recursive: true });
}

/** Thousands separators, so a byte count in a refusal reads at a glance. */
const count = (value: number): string => value.toLocaleString('en-US');

/**
 * Why the scorer would refuse `dir`, one line each, gathered from the same rules buildDossier
 * applies while stopping at the first one: the game tree's entry, byte and path caps plus the
 * index.html rule, then the screenshots' count, name, size and format rules. `root` says which
 * tree the caps are named for, game or app.
 */
function refusals(dir: string, root: 'game' | 'app', caps: DossierCaps): string[] {
  const reasons: string[] = [];
  const capsFor = caps as unknown as Record<string, number | undefined>;
  const maxEntries = capsFor[`${root}_max_files`] ?? Number.POSITIVE_INFINITY;
  const maxTreeBytes = capsFor[`${root}_max_bytes`] ?? Number.POSITIVE_INFINITY;
  const maxPathBytes = capsFor[`${root}_path_max_bytes`] ?? GAME_PATH_MAX_BYTES;

  const isDir = (path: string): boolean => {
    try {
      return lstatSync(path).isDirectory();
    } catch {
      return false;
    }
  };
  const readDir = (path: string, label: string) => {
    try {
      return readdirSync(path, { withFileTypes: true });
    } catch {
      reasons.push(`dossier: ${label} cannot be read`);
      return [];
    }
  };

  // ---- game (or app): walk every entry, summing files, as buildDossier walks it.
  const treeRoot = join(dir, root);
  if (!isDir(treeRoot)) {
    reasons.push(`dossier: ${root}/ is missing or not a directory (a directory of static files with its index.html at the root)`);
  } else {
    const files: { rel: string; bytes: number }[] = [];
    let entries = 0;
    let longPaths = 0;
    const pending: string[] = [''];
    while (pending.length > 0) {
      const rel = pending.pop()!;
      const label = rel === '' ? `${root}/` : `${root}/${rel}/`;
      for (const dirent of readDir(rel === '' ? treeRoot : join(treeRoot, rel), label)) {
        const path = rel === '' ? dirent.name : `${rel}/${dirent.name}`;
        const shown = `${root}/${path}`;
        entries += 1;
        const pathBytes = Buffer.byteLength(path);
        if (pathBytes > maxPathBytes) {
          longPaths += 1;
          if (longPaths <= 5) reasons.push(`dossier cap: ${shown} is a path of ${count(pathBytes)} bytes (max ${count(maxPathBytes)})`);
        }
        const stat = lstatSync(join(treeRoot, path));
        if (stat.isDirectory()) pending.push(path);
        else if (stat.isFile()) files.push({ rel: path, bytes: stat.size });
        else reasons.push(`dossier: ${shown} is a symbolic link or special file (only plain files and directories belong here)`);
      }
    }
    if (longPaths > 5) reasons.push(`dossier cap: ... and ${count(longPaths - 5)} more paths under ${root}/ over ${count(maxPathBytes)} bytes`);
    if (entries > maxEntries) reasons.push(`dossier cap: ${root}/ holds ${count(entries)} files and directories (max ${count(maxEntries)})`);

    const bytes = files.reduce((sum, file) => sum + file.bytes, 0);
    if (bytes > maxTreeBytes) {
      const biggest = [...files].sort((a, b) => b.bytes - a.bytes).slice(0, 3).map((f) => `${root}/${f.rel} (${count(f.bytes)} bytes)`);
      reasons.push(`dossier cap: ${root}/'s files total ${count(bytes)} bytes (max ${count(maxTreeBytes)}); largest: ${biggest.join(', ')}`);
    }

    const index = files.find((file) => file.rel === 'index.html');
    if (index === undefined && isDir(join(treeRoot, 'index.html'))) {
      reasons.push(`dossier: ${root}/index.html is a directory, not the page`);
    } else if (index === undefined) {
      reasons.push(`dossier: ${root}/index.html is missing (the page a browser opens, at ${root}'s root)`);
    } else if (index.bytes > INDEX_HTML_MAX_BYTES) {
      reasons.push(`dossier cap: ${root}/index.html is ${count(index.bytes)} bytes (max ${count(INDEX_HTML_MAX_BYTES)})`);
    }
  }

  // ---- screenshots: non-hidden plain files in name order, the first the cover.
  const shotRoot = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!isDir(shotRoot)) {
    reasons.push('dossier: screenshots/ is missing or not a directory (3 or 4 PNG or JPEG renders, the first by name the cover)');
  } else {
    const names = readDir(shotRoot, 'screenshots/')
      .filter((dirent) => dirent.isFile() && !dirent.name.startsWith('.'))
      .map((dirent) => dirent.name)
      .sort();
    if (names.length === 0) reasons.push('dossier: screenshots/ holds no image (the first by name is the cover)');
    if (names.length > maxShots) reasons.push(`dossier cap: screenshots/ holds ${count(names.length)} files (max ${count(maxShots)}): ${names.join(', ')}`);

    const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of names) {
      const path = join(shotRoot, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        reasons.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      }
      const size = lstatSync(path).size;
      if (size > maxShotBytes) reasons.push(`dossier cap: screenshots/${name} is ${count(size)} bytes (max ${count(maxShotBytes)})`);
      const head = Buffer.alloc(8);
      const fd = openSync(path, 'r');
      try {
        readSync(fd, head, 0, 8, 0);
      } finally {
        closeSync(fd);
      }
      const jpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      if (!head.equals(PNG) && !jpeg) {
        reasons.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG (only images here; keep a list such as shots.json beside the directory)`);
      }
    }
  }
  return reasons;
}

/** The stderr message when buildDossier refuses: every reason found above, then its own words. */
function refusalMessage(dir: string, root: 'game' | 'app', caps: DossierCaps, error: Error): string {
  let reasons: string[] = [];
  try {
    reasons = refusals(dir, root, caps);
  } catch {
    // Something vanished while being walked; the error below still names what was refused.
  }
  if (reasons.length === 0) return `main.ts: no dossier.json written: ${error.message}`;
  const heading = `main.ts: no dossier.json written: buildDossier refuses this entry (${reasons.length === 1 ? '1 reason' : `${reasons.length} reasons`}):`;
  return [heading, ...reasons.map((reason) => `  ${reason}`), `(buildDossier stopped at the first: ${error.message})`].join('\n');
}

stage();

try {
  writeFileSync(join(handIn, 'dossier.json'), buildDossier(handIn, CAPS));
} catch (error) {
  if (!(error instanceof DossierError)) throw error;
  // A local run is the only place these lines are visible: the grader keeps a run's stderr.
  console.error(refusalMessage(handIn, 'game', CAPS, error));
  process.exitCode = 1;
}
