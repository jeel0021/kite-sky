// One PBR material per baked video-go tile. Colour comes from vertex colours, so one material serves many walls.
import * as THREE from 'three';
import tiles from './tiles.json';

export type MaterialName = keyof typeof tiles;
export const tileSize = (name: MaterialName) => tiles[name] as [number, number];

const loader = new THREE.TextureLoader();
/** A painted or baked picture from public/art. The surface keeps its plain colour until (and unless) it loads. */
export function loadTexture(path: string, apply: (t: THREE.Texture) => void, colour = true) {
  loader.load(`/art/${path}.webp`, (t) => {
    if (colour) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    apply(t);
  });
}

export function makeMaterials(alive: () => boolean) {
  const made = new Map<MaterialName, THREE.MeshStandardMaterial>();
  return (name: MaterialName) => {
    let m = made.get(name);
    if (m) return m;
    m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: name === 'metal' ? 0.55 : 0.92, metalness: name === 'metal' ? 0.5 : 0, side: name === 'cloth' ? THREE.DoubleSide : THREE.FrontSide });
    made.set(name, m);
    const set = (key: 'map' | 'normalMap' | 'roughnessMap') => (t: THREE.Texture) => {
      if (!alive()) return t.dispose();
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      m![key] = t;
      if (key === 'roughnessMap') m!.roughness = 1;
      m!.needsUpdate = true;
    };
    loadTexture(`materials/${name}-color`, set('map'));
    loadTexture(`materials/${name}-normal`, set('normalMap'), false);
    loadTexture(`materials/${name}-roughness`, set('roughnessMap'), false);
    return m;
  };
}
