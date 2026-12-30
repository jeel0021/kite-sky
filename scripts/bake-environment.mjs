// Rebuild the environment's materials and models with video-go (https://github.com/kumar-047/video-go).
// Usage: node scripts/bake-environment.mjs [name ...]   (names of single materials or models; set VIDEO_GO if it is not in ~/.video-go/bin)
import { execFile } from 'node:child_process';
import { existsSync, readFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, simplify, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const home = join(homedir(), '.video-go');
const videoGo = process.env.VIDEO_GO ?? join(home, 'bin', 'video-go');
const tmp = mkdtempSync(join(tmpdir(), 'manjha-env-'));
const texDir = join(root, 'public/art/materials'), modelDir = join(root, 'public/models');
mkdirSync(texDir, { recursive: true });
mkdirSync(modelDir, { recursive: true });
const run = async (args) => (await promisify(execFile)(videoGo, args, { cwd: root })).stdout;
const only = process.argv.slice(2), wanted = (name) => !only.length || only.includes(name);

// name in the game -> [video-go material, metres that one picture covers, pixels]
const MATERIALS = {
  plaster: ['lime_plaster', 3, 1024], oldPlaster: ['scripts/materials.vg#old_plaster', 3, 1024], brick: ['brick_wall', 2, 1024],
  roof: ['scripts/materials.vg#roof_terracotta', 2, 512], tiles: ['stone_tiles', 2.4, 1024], mosaic: ['terrazzo', 2, 512], concrete: ['concrete', 3, 1024],
  wood: ['old_wood', 1.6, 512], cloth: ['cotton_red', 0.5, 512], street: ['cobblestone', 3, 512], soil: ['soil', 4, 512], metal: ['galvanized', 1.5, 512],
  sandstone: ['scripts/materials.vg#carved_sandstone', 2.5, 1024], rust: ['scripts/materials.vg#rusty_sheet', 1.4, 512],
};
const sizesFile = join(root, 'src/game/env/tiles.json');
const sizes = JSON.parse(readFileSync(sizesFile, 'utf8'));
async function bake([name, [source, metres, px]]) {
  const out = join(tmp, name);
  const log = await run(['-tile', source, '-out', out, '-texture', String(px), '-metres', String(metres)]);
  const size = log.match(/One tile is ([\d.]+) x ([\d.]+) m/);
  sizes[name] = size ? [Number(size[1]), Number(size[2])] : [metres, metres];
  for (const file of readdirSync(out)) {
    const map = file.match(/_(color|normal|roughness)\.png$/)?.[1];
    if (!map) continue;
    let img = sharp(join(out, file));
    // Red cloth becomes neutral, so the game can dye it any colour.
    if (name === 'cloth' && map === 'color') img = img.grayscale().normalise();
    const side = map === 'roughness' ? 512 : px;
    await img.resize(side, side, { fit: 'fill' }).webp({ quality: map === 'normal' ? 84 : 78 }).toFile(join(texDir, `${name}-${map}.webp`));
  }
}
const jobs = Object.entries(MATERIALS).filter(([name]) => wanted(name));
await Promise.all([0, 1, 2].map(async () => { while (jobs.length) await bake(jobs.shift()); }));
// Smooth materials come without some maps; write plain ones so the game always finds all three.
for (const name of Object.keys(MATERIALS)) {
  for (const [map, colour] of [['normal', '#8080ff'], ['roughness', '#b0b0b0']]) {
    const file = join(texDir, `${name}-${map}.webp`);
    if (!existsSync(file)) await sharp({ create: { width: 4, height: 4, channels: 3, background: colour } }).webp({ lossless: true }).toFile(file);
  }
}
writeFileSync(sizesFile, JSON.stringify(sizes, null, 2) + '\n');

// name -> [share of triangles to keep, largest texture side]
const MODELS = {
  matka: [0.02, 128], lota: [0.03, 128], diya_unlit: [0.05, 64], stool: [0.08, 128], tulsi_pot: [1, 256], marigold_pot: [1, 256],
  chai_stall: [0.8, 256], auto_rickshaw: [1, 256], neem_tree: [1, 512], palm_tree: [1, 512], banyan_tree: [1, 512], gulmohar_tree: [1, 512],
};
await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
for (const [name, [ratio, side]] of Object.entries(MODELS)) {
  if (!wanted(name)) continue;
  const raw = join(tmp, `${name}.glb`);
  await run(['-export', join(home, 'assets/components', `${name}.json`), '-out', raw, '-texture', String(side)]);
  const doc = await io.read(raw);
  await doc.transform(
    weld(),
    ...(ratio < 1 ? [simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.02 })] : []),
    dedup(), prune(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [side, side], quality: 82 }),
    meshopt({ encoder: MeshoptEncoder }),
  );
  await io.write(join(modelDir, `${name}.glb`), doc);
}
rmSync(tmp, { recursive: true, force: true });
const total = (dir) => (readdirSync(dir).reduce((n, f) => n + statSync(join(dir, f)).size, 0) / 1e6).toFixed(2);
console.log(`materials ${total(texDir)} MB, models ${total(modelDir)} MB`);
