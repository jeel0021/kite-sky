// Manjha: a line of constant thinness on screen, with twist, soft edges and small glints of ground glass.
import * as THREE from 'three';

const vertex = `
attribute vec3 next; attribute vec2 info; uniform vec2 res; uniform float world, minPx, maxPx, lift; varying float side, along, px, dist;
void main(){
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0), q = projectionMatrix * modelViewMatrix * vec4(next, 1.0);
  // The end of a piece that lies behind us is moved to just in front of the eye: a point behind the eye has no place on screen.
  const float eye = 0.12;
  if (p.w < eye && q.w > eye) p = mix(p, q, (eye - p.w) / (q.w - p.w)); else if (q.w < eye && p.w > eye) q = mix(q, p, (eye - q.w) / (p.w - q.w));
  vec2 d = q.xy / max(q.w, 0.05) - p.xy / max(p.w, 0.05); d.x *= res.x / res.y;
  d = length(d) > 1e-6 ? normalize(d) : vec2(0.0, 1.0); if (info.y < 0.0) d = -d;
  px = clamp(world * res.y / max(p.w, 0.1), minPx, maxPx);
  side = info.x; along = abs(info.y); dist = p.w;
  p.xy += vec2(-d.y * res.y / res.x, d.x) * side * (px + 1.0) / res.y * max(p.w, eye);
  // Depth: the line counts as a little nearer than it is, so it never sinks in and out of the paper it is tied to.
  if (p.w > eye) { float near = max(p.w - lift, p.w * 0.6); p.z = (projectionMatrix[3][2] - projectionMatrix[2][2] * near) / near * p.w; }
  gl_Position = p;
}`;
const fragment = `
uniform vec3 color, sun, haze; uniform float opacity, time, glint, fog, worn; uniform vec2 under; varying float side, along, px, dist;
float h(float n){ return fract(sin(n * 91.345) * 47453.21); }
void main(){
  float edge = smoothstep(1.0, 1.0 - 1.6 / (px + 1.0), abs(side));
  vec3 c = color * (0.72 + 0.42 * sqrt(max(0.0, 1.0 - side * side)));
  c *= 1.0 - smoothstep(3.0, 7.0, px) * 0.28 * (0.5 + 0.5 * sin(along * 260.0 + side * 2.2)); // twisted strands, seen up close
  float spark = step(0.97, h(floor(along * 60.0) + floor(time * 5.0) * 0.37));
  spark *= 1.0 - smoothstep(0.2, 0.6, fwidth(along) * 60.0); // glass grains smaller than a dot would only flicker
  c += sun * spark * glint * 0.3;
  // A worn line has lost its dye and glass in places: pale, thin fibres. Too far off to see them one by one, all of it looks paler.
  float bare = smoothstep(1.0 - worn, 1.25 - worn, h(floor(along * 90.0) + 3.0)), near = 1.0 - smoothstep(0.2, 0.7, fwidth(along) * 90.0), pale = mix(worn * 0.4, bare * 0.7, near);
  c = mix(c, vec3(0.93, 0.89, 0.82), pale); edge *= 1.0 - 0.4 * pale;
  float f = 1.0 - exp(-fog * fog * dist * dist);
  // Where another line lies on top of this one, it throws a small shadow on it: that tells the eye which is above.
  c *= 1.0 - under.y * 0.7 * (1.0 - smoothstep(1.5, 6.0, abs(along - under.x) / max(fwidth(along), 1e-5)));
  gl_FragColor = vec4(mix(c, haze, f * 0.7), opacity * edge);
  #include <colorspace_fragment>
}`;

export type ThreadLook = { color: string; world?: number; minPx?: number; maxPx?: number; opacity?: number; glint?: number; /** metres the line is drawn in front of where it is */ lift?: number };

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
        opacity: { value: look.opacity ?? 1 }, glint: { value: look.glint ?? 0.5 }, lift: { value: look.lift ?? 0.45 }, /** 0..1 */ worn: { value: 0 }, /** where another line lies over this one, in metres along it, and how firmly */ under: { value: new THREE.Vector2(0, 0) },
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
  /** Lay the line: `at` writes point i (0..1 along it) into the vector. `mark` is the place where another line lies over it. */
  lay(at: (s: number, out: THREE.Vector3) => void, mark = -1) {
    const pos = this.geometry.getAttribute('position') as THREE.BufferAttribute, next = this.geometry.getAttribute('next') as THREE.BufferAttribute, info = this.geometry.getAttribute('info') as THREE.BufferAttribute;
    const last = this.points - 1;
    let along = 0.001;
    at(0, this.p);
    for (let i = 0; i <= last; i++) {
      if (i < last) at((i + 1) / last, this.n); // the last point looks back at the one before it
      const { p, n } = this, back = i === last ? -1 : 1;
      if (i === last) { const j = (i - 1) * 2; n.set(pos.getX(j), pos.getY(j), pos.getZ(j)); }
      for (const s of [0, 1]) { const k = i * 2 + s; pos.setXYZ(k, p.x, p.y, p.z); next.setXYZ(k, n.x, n.y, n.z); info.setXY(k, s ? 1 : -1, along * back); }
      if (i < last) { const d = p.distanceTo(n), k = mark * last - i; if (k >= 0 && k < 1) this.material.uniforms.under.value.x = along + d * k; along += d; p.copy(n); }
    }
    pos.needsUpdate = next.needsUpdate = info.needsUpdate = true;
  }
}
