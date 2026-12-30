// Manjha: a line of constant thinness on screen, with twist, soft edges and small glints of ground glass.
import * as THREE from 'three';

const vertex = `
attribute vec3 next; attribute vec2 info; uniform vec2 res; uniform float world, minPx, maxPx; varying float side, along, px, dist;
void main(){
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0), q = projectionMatrix * modelViewMatrix * vec4(next, 1.0);
  vec2 d = q.xy / max(q.w, 0.05) - p.xy / max(p.w, 0.05); d.x *= res.x / res.y;
  d = length(d) > 1e-6 ? normalize(d) : vec2(0.0, 1.0); if (info.y < 0.0) d = -d;
  px = clamp(world * res.y / max(p.w, 0.1), minPx, maxPx);
  side = info.x; along = abs(info.y); dist = p.w;
  p.xy += vec2(-d.y * res.y / res.x, d.x) * side * (px + 1.0) / res.y * p.w;
  gl_Position = p;
}`;
const fragment = `
uniform vec3 color, sun, haze; uniform float opacity, time, glint, fog; varying float side, along, px, dist;
float h(float n){ return fract(sin(n * 91.345) * 47453.21); }
void main(){
  float edge = smoothstep(1.0, 1.0 - 1.6 / (px + 1.0), abs(side));
  vec3 c = color * (0.72 + 0.42 * sqrt(max(0.0, 1.0 - side * side)));
  c *= 1.0 - smoothstep(3.0, 7.0, px) * 0.28 * (0.5 + 0.5 * sin(along * 260.0 + side * 2.2)); // twisted strands, seen up close
  float spark = step(0.97, h(floor(along * 60.0) + floor(time * 5.0) * 0.37));
  c += sun * spark * glint * 0.3;
  float f = 1.0 - exp(-fog * fog * dist * dist);
  gl_FragColor = vec4(mix(c, haze, f * 0.7), opacity * edge);
  #include <colorspace_fragment>
}`;

export type ThreadLook = { color: string; world?: number; minPx?: number; maxPx?: number; opacity?: number; glint?: number };

export class Thread extends THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  constructor(readonly points: number, look: ThreadLook) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(points * 6), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('next', new THREE.BufferAttribute(new Float32Array(points * 6), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('info', new THREE.BufferAttribute(new Float32Array(points * 4), 2).setUsage(THREE.DynamicDrawUsage));
    const index: number[] = [];
    for (let i = 0; i < points - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setIndex(index);
    super(g, new THREE.ShaderMaterial({
      vertexShader: vertex, fragmentShader: fragment, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: {
        res: { value: Thread.res }, time: Thread.time, sun: Thread.sun, haze: Thread.haze, fog: Thread.fog,
        color: { value: new THREE.Color(look.color) }, world: { value: look.world ?? 0.012 }, minPx: { value: look.minPx ?? 1 }, maxPx: { value: look.maxPx ?? 9 },
        opacity: { value: look.opacity ?? 1 }, glint: { value: look.glint ?? 0.5 },
      },
    }));
    this.frustumCulled = false;
    this.renderOrder = 3;
  }
  // Shared by every line in the sky.
  static res = new THREE.Vector2(1, 1);
  static time = { value: 0 };
  static sun = { value: new THREE.Color() };
  static haze = { value: new THREE.Color() };
  static fog = { value: 0 };

  private p = new THREE.Vector3();
  private n = new THREE.Vector3();
  /** Lay the line: `at` writes point i (0..1 along it) into the vector. */
  lay(at: (s: number, out: THREE.Vector3) => void) {
    const pos = this.geometry.getAttribute('position') as THREE.BufferAttribute, next = this.geometry.getAttribute('next') as THREE.BufferAttribute, info = this.geometry.getAttribute('info') as THREE.BufferAttribute;
    const last = this.points - 1;
    let along = 0.001;
    at(0, this.p);
    for (let i = 0; i <= last; i++) {
      if (i < last) at((i + 1) / last, this.n); // the last point looks back at the one before it
      const { p, n } = this, back = i === last ? -1 : 1;
      if (i === last) { const j = (i - 1) * 2; n.set(pos.getX(j), pos.getY(j), pos.getZ(j)); }
      for (const s of [0, 1]) { const k = i * 2 + s; pos.setXYZ(k, p.x, p.y, p.z); next.setXYZ(k, n.x, n.y, n.z); info.setXY(k, s ? 1 : -1, along * back); }
      if (i < last) { along += p.distanceTo(n); p.copy(n); }
    }
    pos.needsUpdate = next.needsUpdate = info.needsUpdate = true;
  }
}
