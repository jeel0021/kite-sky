// Neighbours: photographed people on upright cards that always face us. One draw call per person type.
// Each picture holds four poses side by side: flying, pulling, letting line out, cheering.
import * as THREE from 'three';
import { loadTexture, type Tier } from './env/materials';

export const POSE = { hold: 0, pull: 1, release: 2, cheer: 3 } as const;
export const CAST = 8;
export type Spot = { x: number; y: number; z: number; who: number; tall?: number; flip?: boolean; phase?: number };
type Extra = Spot & { pose: number; until: number };

const MAX = 24;
export class People {
  private meshes: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>[] = [];
  private extras: Extra[] = [];
  private cheerUntil = 0;
  private time = { value: 0 };

  constructor(scene: THREE.Scene, tint: THREE.Color, haze: THREE.Color, fog: number, rim: THREE.Color, private tier: Tier, alive: () => boolean) {
    for (let who = 0; who < CAST; who++) {
      const g = new THREE.PlaneGeometry(0.5, 1).translate(0, 0.5, 0);
      g.setAttribute('look', new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage));
      const m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        uniforms: { map: { value: null }, tint: { value: tint }, haze: { value: haze }, rim: { value: rim }, fog: { value: fog }, time: this.time },
        vertexShader: `attribute vec3 look; uniform float time; varying vec2 u; varying float dist, high;
          void main(){
            u = vec2((look.x + (look.y > 0.5 ? 1.0 - uv.x : uv.x)) / 4.0, uv.y); high = uv.y;
            vec3 o = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz; float s = length(instanceMatrix[1].xyz);
            vec3 to = cameraPosition - o; vec2 r = normalize(vec2(to.z, -to.x));
            float sway = sin(time * 1.4 + look.z * 40.0) * 0.012 * uv.y * uv.y;
            vec3 p = o + vec3(r.x, 0.0, r.y) * (position.x + sway) * s + vec3(0.0, position.y * s * (1.0 + 0.004 * sin(time * 2.2 + look.z * 20.0)), 0.0);
            vec4 mv = viewMatrix * vec4(p, 1.0); dist = -mv.z; gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: `uniform sampler2D map; uniform vec3 tint, haze, rim; uniform float fog; varying vec2 u; varying float dist, high;
          void main(){ vec4 t = texture2D(map, u); if (t.a < 0.45) discard;
            vec3 c = t.rgb * tint * mix(0.72, 1.06, smoothstep(0.0, 0.35, high)); c += rim * t.rgb * 0.12 * high;
            gl_FragColor = vec4(mix(c, haze, 1.0 - exp(-fog * fog * dist * dist)), 1.0);
            #include <colorspace_fragment>
          }`,
      }), MAX);
      m.count = 0; m.frustumCulled = false; m.visible = false;
      this.meshes.push(m);
      scene.add(m);
      loadTexture(`person-${who + 1}`, (t) => { if (!alive()) return t.dispose(); t.anisotropy = 2; m.material.uniforms.map.value = t; m.visible = true; });
    }
  }

  /** People who are only there for the festival. */
  crowd(spots: Spot[]) {
    const keep = this.tier === 'low' ? 0.45 : this.tier === 'medium' ? 0.75 : 1;
    this.extras = spots.filter((_, i) => i % 20 < keep * 20).map((s) => ({ ...s, pose: 0, until: (s.phase ?? 0) * 4 }));
  }
  cheer(seconds: number) { this.cheerUntil = Math.max(this.cheerUntil, this.time.value + seconds); }

  private m = new THREE.Matrix4();
  update(dt: number, fliers: (Spot & { pose: number })[]) {
    const now = (this.time.value += dt);
    for (const m of this.meshes) m.count = 0;
    for (const e of this.extras) if (now > e.until) {
      // Most of the time they fly, in short pulls and releases; now and then somebody cheers.
      const r = Math.random();
      e.pose = e.pose === POSE.pull ? POSE.hold : r < 0.5 ? POSE.pull : r < 0.75 ? POSE.release : r < 0.82 ? POSE.cheer : POSE.hold;
      e.until = now + (e.pose === POSE.pull ? 0.22 + Math.random() * 0.2 : e.pose === POSE.cheer ? 1.4 : 0.5 + Math.random() * 1.6);
    }
    for (const p of [...fliers, ...this.extras]) {
      const mesh = this.meshes[p.who % CAST];
      if (mesh.count >= MAX) continue;
      const s = p.tall ?? 1.72, pose = now < this.cheerUntil && (p.phase ?? 0) < 0.55 ? POSE.cheer : p.pose;
      const hop = pose === POSE.cheer ? Math.abs(Math.sin(now * 7 + (p.phase ?? 0) * 9)) * 0.09 : 0;
      mesh.setMatrixAt(mesh.count, this.m.makeScale(s, s, s).setPosition(p.x, p.y + hop, p.z));
      (mesh.geometry.getAttribute('look') as THREE.InstancedBufferAttribute).setXYZ(mesh.count, pose, p.flip ? 1 : 0, p.phase ?? 0);
      mesh.count++;
    }
    for (const m of this.meshes) { m.instanceMatrix.needsUpdate = true; m.geometry.getAttribute('look').needsUpdate = true; }
  }
}
