// One PBR material per baked video-go tile. Colour comes from vertex colours, so one material serves many walls.
// A small shader patch ages every surface in world space: tint drift, rain streaks, dust, chipped paint.
import * as THREE from 'three';
import tiles from './tiles.json';

export type MaterialName = keyof typeof tiles;
export const tileSize = (name: MaterialName) => tiles[name] as [number, number];

/** Everything a terrace downloads goes through here, so the game knows when it has all arrived. */
export const loads = new THREE.LoadingManager();
let busy = false, moved = 0;
const move = (now: boolean) => { busy = now; moved = performance.now(); };
loads.onStart = () => move(true);
/** What to do when a picture arrives after the terrace was ready. One listener: the game being played. */
export const late = { arrived: () => {} };
loads.onLoad = () => { move(false); late.arrived(); };
for (const step of ['itemStart', 'itemEnd'] as const) { const does = loads[step]; loads[step] = (url) => { moved = performance.now(); does(url); }; }
/** Waits until everything is here, or until nothing at all has arrived for `patience` ms: one lost picture must not keep the game shut. */
export async function settled(patience: number) {
  const from = performance.now();
  while (busy && performance.now() - Math.max(moved, from) < patience) await new Promise((r) => setTimeout(r, 30));
}

// Pictures are decoded away from the main thread, already turned the way the graphics card wants them.
const HOW: ImageBitmapOptions = { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
const loader = new THREE.ImageBitmapLoader(loads).setOptions(HOW), again = new THREE.ImageBitmapLoader(new THREE.LoadingManager()).setOptions(HOW);
const asleep = new WeakMap<THREE.Texture, string>();
/** Bring back pictures whose memory was given up by dispose(). True when all of them are here. */
export async function wake(textures: Iterable<THREE.Texture>, alive: () => boolean) {
  const all = await Promise.all([...textures].filter((t) => asleep.has(t)).map(async (t) => {
    try {
      const image = await again.loadAsync(asleep.get(t)!);
      if (!alive()) return image.close();
      t.image = image; t.needsUpdate = true; asleep.delete(t);
      return true;
    } catch { return false; }
  }));
  return all.every(Boolean);
}
/** A picture from public/art. The surface keeps its plain look until (and unless) it loads. */
export function loadTexture(path: string, apply: (t: THREE.Texture) => void, colour = true, /** not part of the terrace: nobody waits for it and the town need not be drawn again */ apart = false) {
  const url = `/art/${path}.webp`;
  (apart ? again : loader).load(url, (image) => {
    const t = new THREE.Texture(image);
    t.flipY = false; t.needsUpdate = true;
    t.addEventListener('dispose', () => { (t.image as ImageBitmap).close(); asleep.set(t, url); });
    if (colour) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    apply(t);
  }, undefined, () => console.warn(`picture ${path} did not load`));
}

export const NOISE = `
float hash2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y); }
float fbm2(vec2 p){ return noise2(p) * 0.55 + noise2(p * 2.13 + 7.1) * 0.29 + noise2(p * 4.41 + 3.7) * 0.16; }
`;
/** How much of a baked picture's own colour stays: the rest comes from each house's paint. */
const KEEP: Partial<Record<MaterialName, number>> = { brick: 0.62, sandstone: 0.3, roof: 0.6, rust: 0.7, tiles: 0.6 };
const LIFT: Partial<Record<MaterialName, number>> = { brick: 1.35, sandstone: 1.6, roof: 1.25 };
const PAINTED = new Set(['plaster', 'oldPlaster', 'wood', 'concrete']);

function age(m: THREE.MeshStandardMaterial, name: MaterialName) {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 edge; varying vec3 vW; varying vec3 vWN; varying vec2 vEdge;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = mat3(modelMatrix) * objectNormal; vEdge = edge;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vW; varying vec3 vWN; varying vec2 vEdge;\n${NOISE}`)
      .replace('#include <map_fragment>', `
        #ifdef USE_MAP
          vec4 texel = texture2D(map, vMapUv);
          // The same tile again, turned and larger, hides the repeat.
          vec4 wide = texture2D(map, mat2(0.29, 0.21, -0.21, 0.29) * vMapUv + 0.37);
          texel.rgb = mix(texel.rgb, wide.rgb, 0.4);
          texel.rgb = mix(vec3(dot(texel.rgb, vec3(0.3, 0.55, 0.15))), texel.rgb, ${(KEEP[name] ?? 1).toFixed(2)}) * ${(LIFT[name] ?? 1).toFixed(2)};
          diffuseColor *= texel;
        #endif`)
      .replace('#include <color_fragment>', `
        float bare = dot(diffuseColor.rgb, vec3(0.333));
        #include <color_fragment>
        vec3 an = abs(vWN);
        vec2 wall = an.y > 0.7 ? vW.xz : vec2(an.x > an.z ? vW.z : vW.x, vW.y);
        float big = fbm2(wall * 0.23 + 3.0), mid = fbm2(wall * 1.3 + 11.0);
        diffuseColor.rgb *= 0.95 + 0.5 * big;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.86, 0.8, 0.68), smoothstep(0.45, 0.8, mid) * 0.7);
        ${PAINTED.has(name) ? `// flaked paint shows the grey-brown lime underneath
        float flake = smoothstep(0.63, 0.66, fbm2(wall * 0.85 + 40.0) * 0.72 + noise2(wall * 7.0) * 0.28);
        diffuseColor.rgb = mix(diffuseColor.rgb, bare * vec3(1.12, 1.02, 0.9), flake * 0.7);` : ''}
        if (an.y < 0.6) {
          float drip = noise2(vec2(wall.x * 5.0, wall.y * 0.22)) * 0.6 + noise2(vec2(wall.x * 15.0, wall.y * 0.5)) * 0.4;
          float under = exp(-vEdge.x * 0.75);
          diffuseColor.rgb *= 1.0 - smoothstep(0.3, 0.75, drip) * (0.1 + 0.42 * under);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.24, 0.17), exp(-vEdge.y * 1.6) * 0.45 * (0.5 + mid));
        } else if (vWN.y > 0.6) {
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.35, 0.27), smoothstep(0.35, 0.75, mid) * 0.25);
          diffuseColor.rgb *= 1.0 - smoothstep(0.5, 0.75, big * 0.6 + mid * 0.4) * 0.35;
        }`);
  };
  m.customProgramCacheKey = () => `aged-${name}`;
}

export type Tier = 'low' | 'medium' | 'high';

export function makeMaterials(alive: () => boolean, tier: Tier) {
  const made = new Map<MaterialName, THREE.MeshStandardMaterial>();
  return (name: MaterialName) => {
    let m = made.get(name);
    if (m) return m;
    const metal = name === 'metal' || name === 'rust';
    m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: metal ? 0.5 : 0.92, metalness: metal ? 0.35 : 0, side: name === 'cloth' ? THREE.DoubleSide : THREE.FrontSide });
    m.normalScale.setScalar(1.3);
    if (name !== 'cloth') age(m, name);
    made.set(name, m);
    const set = (key: 'map' | 'normalMap' | 'roughnessMap') => (t: THREE.Texture) => {
      if (!alive()) return t.dispose();
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      m![key] = t;
      if (key === 'roughnessMap') m!.roughness = 1;
      m!.needsUpdate = true;
    };
    loadTexture(`materials/${name}-color`, set('map'));
    if (tier === 'low') return m;
    loadTexture(`materials/${name}-normal`, set('normalMap'), false);
    if (tier === 'high') loadTexture(`materials/${name}-roughness`, set('roughnessMap'), false);
    return m;
  };
}
