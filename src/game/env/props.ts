// Models baked from video-go (public/models), drawn as many instances of one mesh.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

import { loads } from './materials';

export type PropName = 'matka' | 'lota' | 'diya_unlit' | 'stool' | 'tulsi_pot' | 'marigold_pot' | 'chai_stall' | 'auto_rickshaw' | 'neem_tree' | 'palm_tree' | 'banyan_tree' | 'gulmohar_tree';
export type Place = { x: number; y: number; z: number; turn?: number; size?: number };

const loader = new GLTFLoader(loads).setMeshoptDecoder(MeshoptDecoder);

export function placeProps(scene: THREE.Object3D, places: Map<PropName, Place[]>, alive: () => boolean, shadows: (p: Place) => boolean, loaded: () => void) {
  const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), m = new THREE.Matrix4();
  for (const [name, list] of places) {
    loader.load(`/models/${name}.glb`, (gltf) => {
      if (!alive()) return;
      gltf.scene.updateMatrixWorld(true);
      gltf.scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        // Real see-through glass makes the renderer draw the whole town twice. A plain shiny surface looks the same here.
        const glass = mesh.material as THREE.MeshPhysicalMaterial;
        if (glass.transmission > 0) { mesh.material = new THREE.MeshStandardMaterial({ color: glass.color, roughness: 0.08, transparent: true, opacity: 0.4, depthWrite: false }); glass.dispose(); }
        const copies = new THREE.InstancedMesh(mesh.geometry, mesh.material, list.length);
        list.forEach((p, i) => {
          const s = p.size ?? 1;
          m.compose(new THREE.Vector3(p.x, p.y, p.z), q.setFromAxisAngle(up, p.turn ?? 0), new THREE.Vector3(s, s, s));
          copies.setMatrixAt(i, m.multiply(mesh.matrixWorld));
        });
        copies.computeBoundingSphere();
        copies.castShadow = list.some(shadows);
        copies.receiveShadow = true;
        scene.add(copies);
      });
      loaded();
    }, undefined, () => console.warn(`model ${name} did not load`));
  }
}
