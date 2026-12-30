// Collects thousands of small parts and merges them into one mesh per material, so a whole city is a few draw calls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tileSize, type MaterialName } from './materials';

export type Kind = MaterialName | 'glow' | 'flat';
const unitBox = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
const at = new THREE.Matrix4(), quat = new THREE.Quaternion(), euler = new THREE.Euler();
const colour = new THREE.Color();

export class Batch {
  private parts = new Map<Kind, THREE.BufferGeometry[]>();

  /** Takes ownership of `g`, which must already be in world space. Texture coordinates are laid on in metres. */
  add(g: THREE.BufferGeometry, kind: Kind, tint: string) {
    if (g.index) { const flat = g.toNonIndexed(); g.dispose(); g = flat; }
    const pos = g.getAttribute('position'), normal = g.getAttribute('normal');
    const uv = new Float32Array(pos.count * 2), col = new Float32Array(pos.count * 3);
    const [tw, th] = kind === 'glow' || kind === 'flat' ? [1, 1] : tileSize(kind);
    colour.set(tint);
    for (let i = 0; i < pos.count; i++) {
      const nx = Math.abs(normal.getX(i)), ny = Math.abs(normal.getY(i)), nz = Math.abs(normal.getZ(i));
      uv[i * 2] = (ny > 0.7 ? pos.getX(i) : nx > nz ? pos.getZ(i) : pos.getX(i)) / tw;
      uv[i * 2 + 1] = (ny > 0.7 ? pos.getZ(i) : pos.getY(i)) / th;
      colour.toArray(col, i * 3);
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const list = this.parts.get(kind);
    if (list) list.push(g); else this.parts.set(kind, [g]);
  }

  box(kind: Kind, tint: string, w: number, h: number, d: number, x: number, y: number, z: number, ry = 0, rz = 0) {
    at.compose(new THREE.Vector3(x, y, z), quat.setFromEuler(euler.set(0, ry, rz)), new THREE.Vector3(w, h, d));
    this.add(unitBox.clone().applyMatrix4(at), kind, tint);
  }

  shape(kind: Kind, tint: string, g: THREE.BufferGeometry, x: number, y: number, z: number) {
    this.add(g.translate(x, y, z), kind, tint);
  }

  build(material: (kind: Kind) => THREE.Material, shadows: boolean) {
    const group = new THREE.Group();
    for (const [kind, list] of this.parts) {
      const mesh = new THREE.Mesh(mergeGeometries(list)!, material(kind));
      mesh.castShadow = shadows && kind !== 'glow';
      mesh.receiveShadow = shadows;
      group.add(mesh);
      list.forEach((g) => g.dispose());
    }
    this.parts.clear();
    return group;
  }
}
