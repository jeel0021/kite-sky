// Paper kites: thin tissue that glows when the sun is behind it, bends on its bamboo, flutters, and tears when hurt.
import * as THREE from 'three';
import { artOf, kiteById, type Design } from './data';
import { paintKite } from './textures';
import { loadTexture, NOISE } from './env/materials';

const vertex = `
uniform float time, bend, power; varying vec2 u; varying vec3 n, w; varying float dist;
void main(){
  u = uv; vec3 p = position;
  float wing = abs(p.x);
  float bow = bend * (0.22 + 0.10 * power);
  float ripple = sin(time * 17.0 + p.x * 7.0 + p.y * 9.0) * 0.022 + sin(time * 29.0 + p.y * 15.0) * 0.010;
  float loose = smoothstep(0.1, 0.8, wing + max(0.0, -p.y) * 0.5); // the lower edges are not tied to bamboo
  p.z += -bow * wing * wing - 0.05 * bend * p.y * p.y + ripple * loose * (0.6 + power);
  vec3 no = normalize(vec3(2.0 * bow * p.x + cos(time * 17.0 + p.x * 7.0 + p.y * 9.0) * 0.14 * loose, 0.1 * bend * p.y + cos(time * 17.0 + p.x * 7.0 + p.y * 9.0) * 0.16 * loose, 1.0));
  n = normalize(mat3(modelMatrix) * no);
  vec4 wp = modelMatrix * vec4(p, 1.0); w = wp.xyz;
  vec4 mv = viewMatrix * wp; dist = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const fragment = `
uniform sampler2D map, paper; uniform vec3 sun, sunDir, sky, haze; uniform float fog, damage, seed, glow; varying vec2 u; varying vec3 n, w; varying float dist;
${NOISE}
void main(){
  vec4 t = texture2D(map, u); if (t.a < 0.5) discard;
  if (damage > 0.02) { // rips start at the rim and run inwards
    float rim = 1.0 - (abs(u.x - 0.5) + abs(u.y - 0.5)) * 2.0;
    float rip = noise2(u * 9.0 + seed) * 0.7 + noise2(u * 26.0 + seed) * 0.3;
    if (rip < damage * 0.62 && rim < damage * 0.75) discard;
  }
  vec3 view = normalize(cameraPosition - w), no = normalize(n); if (dot(no, view) < 0.0) no = -no;
  float front = max(dot(no, sunDir), 0.0), through = max(dot(-no, sunDir), 0.0);
  float behind = pow(max(dot(-view, sunDir), 0.0), 5.0);
  float fibre = 0.92 + 0.12 * texture2D(paper, u * 1.7).r;
  vec3 c = t.rgb * fibre;
  vec3 lit = c * (sky * 0.62 + sun * front * 0.62);                       // light that bounces off
  lit += c * c * 1.25 * sun * (through * 0.75 + behind * 0.9);            // light that comes through, richer in colour
  lit += c * glow;
  float f = 1.0 - exp(-fog * fog * dist * dist * 0.5);
  gl_FragColor = vec4(mix(lit, haze, f), 1.0);
  #include <colorspace_fragment>
}`;

/** Where the line is tied: the bridle (kanna) runs from two places on the spine to one knot in front of the paper. In kite sizes. */
export const KNOT = new THREE.Vector3(0, 0.16, 0.42), TIES = [new THREE.Vector3(0, 0.52, 0), new THREE.Vector3(0, -0.42, 0)] as const;

export class KiteFactory {
  private textures = new Map<string, { map: THREE.Texture; users: number }>();
  private geometry = new THREE.PlaneGeometry(2, 2, 14, 14);
  private tail = (() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -0.9, 0, -0.2, -1.22, 0.02, 0.2, -1.22, -0.02]), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0.5, 0.45, 0.42, 0.3, 0.58, 0.3]), 2)); return g; })();
  private shared: Record<string, THREE.IUniform>;
  private blank: THREE.DataTexture;

  constructor(light: { sun: THREE.Color; sunDir: THREE.Vector3; sky: THREE.Color; haze: THREE.Color; fog: number; glow: number }, private alive: () => boolean) {
    this.blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    this.blank.needsUpdate = true;
    this.shared = { time: { value: 0 }, paper: { value: this.blank }, sun: { value: light.sun }, sunDir: { value: light.sunDir }, sky: { value: light.sky }, haze: { value: light.haze }, fog: { value: light.fog }, glow: { value: light.glow } };
    loadTexture('paper', (t) => { if (!alive()) return t.dispose(); t.wrapS = t.wrapT = THREE.RepeatWrapping; this.shared.paper.value = t; }, false);
  }

  set time(t: number) { this.shared.time.value = t; }

  private texture(design: Design, apply: (t: THREE.Texture) => void) {
    const key = JSON.stringify(design), had = this.textures.get(key);
    if (had) { had.users++; apply(had.map); return key; }
    const made: THREE.Texture = new THREE.CanvasTexture(document.createElement('canvas'));
    made.image = paintKite(design, 384, () => (made.needsUpdate = true));
    made.colorSpace = THREE.SRGBColorSpace; made.anisotropy = 4;
    const mine = { map: made, users: 1 };
    this.textures.set(key, mine);
    apply(made);
    const art = artOf(design);
    if (art) loadTexture(`kite-${art}`, (t) => {
      if (!this.alive() || this.textures.get(key) !== mine) return t.dispose();
      mine.map = t;
      for (const m of this.wearing) if (m.uniforms.map.value === made) m.uniforms.map.value = t;
      made.dispose();
    }, true, this.apart);
    return key;
  }

  /** The game is running: kites that come now belong to people who have just joined. */
  apart = false;
  private wearing = new Set<THREE.ShaderMaterial>();
  /** People come and go all evening, each with a kite of their own: paper nobody flies any more is given back. A few are kept for the next kite. */
  private release(key: string) {
    const had = this.textures.get(key);
    if (!had) return;
    had.users--;
    for (const [k, t] of this.textures) { if (this.textures.size <= 14) break; if (t.users <= 0) { t.map.dispose(); this.textures.delete(k); } }
  }

  mesh(design: Design, kiteId: string | null, seed = 0) {
    const material = new THREE.ShaderMaterial({
      vertexShader: vertex, fragmentShader: fragment, side: THREE.DoubleSide,
      uniforms: { ...this.shared, map: { value: this.blank }, damage: { value: 0 }, bend: { value: 1 }, power: { value: 0 }, seed: { value: seed } },
    });
    const face = new THREE.Mesh(this.geometry, material);
    const key = this.texture(design, (t) => { material.uniforms.map.value = t; });
    this.wearing.add(material); face.userData.gone = () => { this.wearing.delete(material); this.release(key); };
    face.add(new THREE.Mesh(this.tail, material)); // the little paper fin at the foot
    face.scale.setScalar(0.92 * (kiteId ? kiteById(kiteId).size : 1));
    return face;
  }

  /** Kites of other families all over town: one draw call, each on its own small path. */
  crowd(count: number, rand: () => number, colours: string[]) {
    const g = new THREE.PlaneGeometry(1.5, 1.5, 1, 1).rotateZ(Math.PI / 4), mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { ...this.shared },
      vertexShader: `attribute float phase; varying vec3 c; varying vec2 q; varying float dist; uniform float time;
        void main(){ c = instanceColor; q = position.xy; float t = time * (0.25 + phase * 0.05) + phase * 40.0;
          float a = sin(t * 1.7) * 1.4 + t * 0.6, s = sin(a), k = cos(a); vec3 p = vec3(mat2(k, s, -s, k) * position.xy, 0.0);
          vec4 mv = modelViewMatrix * instanceMatrix * vec4(p, 1.0); mv.xy += vec2(sin(t) * 9.0, cos(t * 1.3) * 6.0); dist = -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 sky, sun, haze; uniform float fog; varying vec3 c; varying vec2 q; varying float dist;
        void main(){ vec3 k = c * (sky * 0.6 + sun * 0.5) * (q.x > 0.0 ? 1.0 : 0.72); if (abs(q.x) < 0.02) k *= 0.6;
          float f = 1.0 - exp(-fog * fog * dist * dist * 0.35); gl_FragColor = vec4(mix(k, haze, f), 1.0);
          #include <colorspace_fragment>
        }`,
    }), count);
    const m = new THREE.Matrix4(), phase = new Float32Array(count), col = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const a = ((i + rand()) / count) * Math.PI * 2, d = 420 + rand() * 330; // evenly all round, over the far end of the town
      m.makeTranslation(Math.sin(a) * d, 30 + rand() * d * 0.42, -Math.cos(a) * d);
      mesh.setMatrixAt(i, m); mesh.setColorAt(i, col.set(colours[Math.floor(rand() * colours.length)]));
      phase[i] = rand();
    }
    g.setAttribute('phase', new THREE.InstancedBufferAttribute(phase, 1));
    mesh.frustumCulled = false;
    return mesh;
  }

  dispose() {
    for (const t of this.textures.values()) t.map.dispose();
    (this.shared.paper.value as THREE.Texture).dispose();
    this.blank.dispose(); this.geometry.dispose(); this.tail.dispose();
  }
}
