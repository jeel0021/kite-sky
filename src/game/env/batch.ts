// Collects thousands of small parts and merges them into one mesh per material, so a whole city is a few draw calls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tileSize, type MaterialName } from './materials';

/** `facade` and `lit` show one cell of the window atlas, `shade` is a soft contact shadow, `glow` shines by itself. */
export type Kind = MaterialName | 'glow' | 'flat' | 'facade' | 'lit' | 'shade';
const PLAIN = new Set<Kind>(['glow', 'flat', 'facade', 'lit', 'shade']);
const unitBox = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
const unitQuad = new THREE.PlaneGeometry(1, 1).toNonIndexed();
const at = new THREE.Matrix4(), quat = new THREE.Quaternion(), euler = new THREE.Euler();
const colour = new THREE.Color();
export const ATLAS = 4;

export class Batch {
  private parts = new Map<Kind, THREE.BufferGeometry[]>();

  /** Takes ownership of `g`, which must already be in world space. Texture coordinates are laid on in metres. */
  add(g: THREE.BufferGeometry, kind: Kind, tint: string, keepUv = false) {
    if (g.index) { const flat = g.toNonIndexed(); g.dispose(); g = flat; }
    const pos = g.getAttribute('position'), normal = g.getAttribute('normal');
    const col = new Float32Array(pos.count * 3);
    colour.set(tint);
    for (let i = 0; i < pos.count; i++) colour.toArray(col, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (!keepUv) {
      const uv = new Float32Array(pos.count * 2);
      const [tw, th] = PLAIN.has(kind) ? [1, 1] : tileSize(kind as MaterialName);
      const planks = kind === 'wood'; // the grain runs along the picture's x: turn it to follow uprights
      for (let i = 0; i < pos.count; i++) {
        const nx = Math.abs(normal.getX(i)), ny = Math.abs(normal.getY(i)), nz = Math.abs(normal.getZ(i));
        const u = ny > 0.7 ? pos.getX(i) : nx > nz ? pos.getZ(i) : pos.getX(i), v = ny > 0.7 ? pos.getZ(i) : pos.getY(i);
        uv[i * 2] = (planks ? v : u) / tw;
        uv[i * 2 + 1] = (planks ? u : v) / th;
      }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    }
    if (!PLAIN.has(kind)) { // metres below the top and above the foot of this part: where rain stains and dust sit
      g.computeBoundingBox();
      const { min, max } = g.boundingBox!, tall = max.y - min.y > 1.4, edge = new Float32Array(pos.count * 2);
      for (let i = 0; i < pos.count; i++) { edge[i * 2] = tall ? max.y - pos.getY(i) : 9; edge[i * 2 + 1] = tall ? pos.getY(i) - min.y : 9; }
      g.setAttribute('edge', new THREE.BufferAttribute(edge, 2));
    }
    const list = this.parts.get(kind);
    if (list) list.push(g); else this.parts.set(kind, [g]);
  }

  box(kind: Kind, tint: string, w: number, h: number, d: number, x: number, y: number, z: number, ry = 0, rz = 0, rx = 0) {
    at.compose(new THREE.Vector3(x, y, z), quat.setFromEuler(euler.set(rx, ry, rz)), new THREE.Vector3(w, h, d));
    this.add(unitBox.clone().applyMatrix4(at), kind, tint);
  }

  /** One cell of the window atlas on a wall that faces `turn`. */
  pane(kind: 'facade' | 'lit', cell: number, tint: string, w: number, h: number, x: number, y: number, z: number, turn: number, mirror = false) {
    at.compose(new THREE.Vector3(x, y, z), quat.setFromEuler(euler.set(0, turn, 0)), new THREE.Vector3(w, h, 1));
    const g = unitQuad.clone().applyMatrix4(at), uv = g.getAttribute('uv');
    const cx = cell % ATLAS, cy = ATLAS - 1 - Math.floor(cell / ATLAS), pad = 0.012;
    for (let i = 0; i < uv.count; i++) {
      const u = mirror ? 1 - uv.getX(i) : uv.getX(i);
      uv.setXY(i, (cx + pad + u * (1 - 2 * pad)) / ATLAS, (cy + pad + uv.getY(i) * (1 - 2 * pad)) / ATLAS);
    }
    this.add(g, kind, tint, true);
  }

  /** A soft dark patch where something stands on a floor. */
  shade(w: number, d: number, x: number, y: number, z: number, turn = 0) {
    at.compose(new THREE.Vector3(x, y, z), quat.setFromEuler(euler.set(-Math.PI / 2, 0, turn)), new THREE.Vector3(w * 1.5, d * 1.5, 1));
    this.add(unitQuad.clone().applyMatrix4(at), 'shade', '#000000', true);
  }

  shape(kind: Kind, tint: string, g: THREE.BufferGeometry, x: number, y: number, z: number) {
    this.add(g.translate(x, y, z), kind, tint);
  }

  build(material: (kind: Kind) => THREE.Material, shadows: boolean) {
    const group = new THREE.Group();
    for (const [kind, list] of this.parts) {
      const mesh = new THREE.Mesh(mergeGeometries(list)!, material(kind));
      mesh.castShadow = shadows && !PLAIN.has(kind) || (shadows && kind === 'flat');
      mesh.receiveShadow = shadows && kind !== 'glow' && kind !== 'shade';
      if (kind === 'shade') mesh.renderOrder = 1;
      group.add(mesh);
      list.forEach((g) => g.dispose());
    }
    this.parts.clear();
    return group;
  }
}
