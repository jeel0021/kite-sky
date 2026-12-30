// Rebuild the environment's materials and models with video-go (https://github.com/kumar-047/video-go).
// Usage: node scripts/bake-environment.mjs   (set VIDEO_GO if it is not in ~/.video-go/bin)
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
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
const run = (args) => execFileSync(videoGo, args, { encoding: 'utf8', cwd: root });

// name in the game -> [video-go material, metres that one picture covers]
const MATERIALS = {
  plaster: ['lime_plaster', 3], oldPlaster: ['scripts/materials.vg#old_plaster', 3], brick: ['brick_wall', 2],
  roof: ['scripts/materials.vg#roof_terracotta', 2], tiles: ['stone_tiles', 2.4], mosaic: ['terrazzo', 2], concrete: ['concrete', 3],
  wood: ['old_wood', 1.6], cloth: ['cotton_red', 0.5], street: ['cobblestone', 3], soil: ['soil', 4], metal: ['galvanized', 1.5],
};
const sizes = {};
for (const [name, [source, metres]] of Object.entries(MATERIALS)) {
  const out = join(tmp, name);
  const log = run(['-tile', source, '-out', out, '-texture', '512', '-metres', String(metres)]);
  const size = log.match(/One tile is ([\d.]+) x ([\d.]+) m/);
  sizes[name] = size ? [Number(size[1]), Number(size[2])] : [metres, metres];
  for (const file of readdirSync(out)) {
    const map = file.match(/_(color|normal|roughness)\.png$/)?.[1];
    if (!map) continue;
    let img = sharp(join(out, file));
    // Red cloth becomes neutral, so the game can dye it any colour.
    if (name === 'cloth' && map === 'color') img = img.grayscale().normalise();
    await img.resize(512, 512, { fit: 'fill' }).webp({ quality: map === 'normal' ? 90 : 82 }).toFile(join(texDir, `${name}-${map}.webp`));
  }
}
// Smooth materials come without some maps; write plain ones so the game always finds all three.
for (const name of Object.keys(MATERIALS)) {
  for (const [map, colour] of [['normal', '#8080ff'], ['roughness', '#b0b0b0']]) {
    const file = join(texDir, `${name}-${map}.webp`);
    if (!existsSync(file)) await sharp({ create: { width: 4, height: 4, channels: 3, background: colour } }).webp({ lossless: true }).toFile(file);
  }
}
writeFileSync(join(root, 'src/game/env/tiles.json'), JSON.stringify(sizes, null, 2) + '\n');

// name -> [share of triangles to keep, largest texture side]
const MODELS = {
  matka: [0.02, 128], lota: [0.03, 128], diya_unlit: [0.05, 64], stool: [0.08, 128], tulsi_pot: [1, 256], marigold_pot: [1, 256],
  chai_stall: [0.8, 256], auto_rickshaw: [1, 256], neem_tree: [1, 512], palm_tree: [1, 512], banyan_tree: [1, 512], gulmohar_tree: [1, 512],
};
await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
for (const [name, [ratio, side]] of Object.entries(MODELS)) {
  const raw = join(tmp, `${name}.glb`);
  run(['-export', join(home, 'assets/components', `${name}.json`), '-out', raw, '-texture', String(side)]);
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
