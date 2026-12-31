// The sky itself, computed: sunlight scattered by air and dust, and clouds with real depth, grown from noise.
// It is far too much work for every frame, so it is painted into a picture of the whole sky, a small piece at a time.
// Three pictures take turns: two are shown, one melting into the other, while the third is painted for a few seconds later.
import * as THREE from 'three';
import type { Sky } from '../data';
import { mulberry } from '../sim';
import type { Tier } from './materials';

/** `sun` is how high the sun stands for the air (radians), `dust` how hazy, `cover` how cloudy, `high` how much thin high cloud. */
type Air = { sun: number; dust: number; /** how much a low sun turns red */ red: number; cover: number; high: number; expose: number; warm: [number, number, number] };
const AIR: Record<Sky, Air> = {
  dawn: { sun: 0.15, dust: 0.75, red: 1.2, cover: 0.44, high: 0.5, expose: 0.7, warm: [1.12, 0.95, 1.04] },
  noon: { sun: 0.93, dust: 0.45, red: 1, cover: 0.45, high: 0.3, expose: 0.5, warm: [0.97, 1, 1.05] },
  golden: { sun: 0.17, dust: 0.85, red: 1.2, cover: 0.46, high: 0.45, expose: 0.72, warm: [1.14, 0.95, 0.97] },
  dusk: { sun: 0.075, dust: 0.9, red: 1.45, cover: 0.46, high: 0.7, expose: 0.98, warm: [1.12, 0.87, 1.12] },
  night: { sun: 0.62, dust: 0.4, red: 1, cover: 0.42, high: 0.25, expose: 0.022, warm: [0.75, 0.86, 1.2] },
};
const SIZE: Record<Tier, [number, number, number, number]> = { low: [1280, 320, 40, 48], medium: [1792, 448, 56, 64], high: [3072, 768, 80, 96] }; // width, height, steps through the clouds, noise cube
const LAYER = 1.5; // km: how high the clouds drift
const CYCLE = 5; // seconds from one picture to the next

/** Turns a direction into a place in the picture: more rows near the horizon, where people look. */
const PLACE = `
vec2 place(vec3 n){ float e = asin(clamp(n.y, 0.0, 1.0)) / 1.5707963; return vec2(atan(n.x, -n.z) / 6.2831853 + 0.5, (sqrt(0.2025 + 2.2 * e) - 0.45) / 1.1); }`;

/** For any shader that shows the sky. Costs two picture reads. */
export const SKY = `
uniform sampler2D skyA, skyB; uniform vec4 skyWind; uniform float skyMix, skyDisc, skyStars, skyTime; uniform vec3 skySun, skyDir;
${PLACE}
float starHash(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
vec3 skyAt(vec3 n){
  n = normalize(n); float up = max(n.y, 0.0);
  // Between two paintings the clouds are carried along by the wind, so they glide while they change shape.
  vec4 a = texture2D(skyA, place(normalize(n - vec3(skyWind.x, 0.0, skyWind.y) * up * skyWind.z)));
  vec4 b = texture2D(skyB, place(normalize(n - vec3(skyWind.x, 0.0, skyWind.y) * up * skyWind.w)));
  vec4 c = mix(a, b, skyMix);
  float d = max(dot(n, skyDir), 0.0), clear = c.a * c.a;
  if (skyStars > 0.5) {
    vec3 g = n * 190.0, cell = floor(g); float s = starHash(cell);
    if (s > 0.9955) { float r = length(fract(g) - 0.5), tw = 0.75 + 0.25 * sin(skyTime * (2.0 + 5.0 * fract(s * 7919.0)) + s * 900.0);
      c.rgb += mix(vec3(0.7, 0.8, 1.0), vec3(1.0, 0.88, 0.72), fract(s * 3571.0)) * smoothstep(0.42, 0.05, r) * tw * clear * smoothstep(0.03, 0.3, up) * (0.25 + 0.75 * fract(s * 1237.0)); }
    // A moon with its dark seas.
    vec3 side = normalize(cross(skyDir, vec3(0.0, 1.0, 0.0))); vec2 m = vec2(dot(n, side), dot(n, cross(side, skyDir))) / 0.021; float r = length(m);
    if (d > 0.9 && r < 1.1) { float seas = 0.82 + 0.18 * sin(m.x * 4.1 + 1.0 + sin(m.y * 3.0) * 1.3) * sin(m.y * 3.7 + 0.6);
      c.rgb = mix(c.rgb, vec3(0.93, 0.94, 0.9) * seas * (0.75 + 0.25 * sqrt(max(0.0, 1.0 - r * r))), smoothstep(1.02, 0.94, r) * (0.25 + 0.75 * clear) * step(0.5, skyDisc)); }
    c.rgb += skySun * pow(d, 600.0) * 0.16 * clear * skyDisc;
  } else c.rgb += skySun * skyDisc * clear * (smoothstep(0.99985, 0.99994, d) * 1.4 + pow(d, 2500.0) * 0.55 + pow(d, 240.0) * 0.16);
  return c.rgb;
}`;

const quadVertex = 'out vec2 q; void main(){ q = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

/** A cube of noise that repeats without a seam: billows, and cells of three sizes. */
const noiseFragment = `
precision highp float; in vec2 q; out vec4 o; uniform float layer, n;
vec3 h3(vec3 p, float n){ p = mod(p, n); p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6))); return fract(sin(p) * 43758.5453); }
float cells(vec3 p, float n){ p *= n; vec3 i = floor(p), f = p - i; float d = 1.0;
  for (int x = -1; x < 2; x++) for (int y = -1; y < 2; y++) for (int z = -1; z < 2; z++) { vec3 g = vec3(x, y, z), r = g + h3(i + g, n) - f; d = min(d, dot(r, r)); }
  return 1.0 - sqrt(d); }
float slope(vec3 p, float n){ p *= n; vec3 i = floor(p), f = p - i, u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); float v = 0.0;
  for (int x = 0; x < 2; x++) for (int y = 0; y < 2; y++) for (int z = 0; z < 2; z++) { vec3 g = vec3(x, y, z), w = mix(1.0 - u, u, g); v += w.x * w.y * w.z * dot(h3(i + g, n) * 2.0 - 1.0, f - g); }
  return v; }
void main(){
  vec3 p = vec3(q.x, fract(q.y * 8.0), (layer + floor(q.y * 8.0) + 0.5) / n); float b = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { b += a * slope(p, 4.0 * exp2(float(i))); a *= 0.5; }
  b = clamp(b * 0.9 + 0.5, 0.0, 1.0);
  float c1 = cells(p, 4.0), c2 = cells(p, 8.0), c3 = cells(p, 16.0), c4 = cells(p, 28.0);
  float w = c1 * 0.625 + c2 * 0.25 + c3 * 0.125;
  o = vec4(clamp((b - (w - 1.0)) / (2.0 - w) * 1.0, 0.0, 1.0), w, c2 * 0.6 + c3 * 0.4, c3 * 0.55 + c4 * 0.45);
}`;

const skyFragment = `
precision highp float; precision highp sampler3D; in vec2 q; out vec4 o;
uniform sampler3D noise; uniform vec3 dir, warm, seed, sunlight, ambient; uniform vec2 wind; uniform float time, dust, cover, high, expose, night; uniform vec2 grid;
const float PI = 3.14159265, R = 6360.0, TOP = 60.0;
const vec3 BR = vec3(5.8e-3, 13.5e-3, 33.1e-3), BO = vec3(0.65e-3, 1.88e-3, 0.085e-3); // per km
float edge(vec3 p, vec3 d, float r){ float b = dot(p, d), c = dot(p, p) - r * r, k = b * b - c; return k < 0.0 ? -1.0 : -b + sqrt(k); }
vec3 mass(vec3 p){ float h = max(0.0, length(p) - R); return vec3(exp(-h / 8.0), exp(-h / 1.3) * dust, max(0.0, 1.0 - abs(h - 25.0) / 15.0)); }
uniform float red;
vec3 dim(vec3 m){ return exp(-(BR * red * m.x + vec3(9.5e-3, 10.4e-3, 11.6e-3) * m.y + BO * m.z)); }
vec3 toSun(vec3 p, vec3 d){ float l = edge(p, d, R + TOP) / 8.0; vec3 m = vec3(0.0); for (int i = 0; i < 8; i++) m += mass(p + d * (float(i) + 0.5) * l) * l; return dim(m); }
float hg(float c, float g){ float k = 1.0 + g * g - 2.0 * g * c; return (1.0 - g * g) / (4.0 * PI * k * sqrt(k)); }
/** Light that air and dust send our way. */
vec3 air(vec3 n, vec3 sun){
  vec3 p = vec3(0.0, R + 0.05, 0.0), m = vec3(0.0), sum = vec3(0.0); float l = edge(p, n, R + TOP), c = dot(n, sun), was = 0.0;
  float pr = 3.0 / (16.0 * PI) * (1.0 + c * c), pm = hg(c, 0.76) * 0.85 + hg(c, 0.2) * 0.15;
  for (int i = 0; i < 24; i++) {
    float t = l * pow((float(i) + 1.0) / 24.0, 2.2), s = t - was; vec3 at = p + n * (was + s * 0.5), k = mass(at); was = t; m += k * s * 0.5;
    vec3 lit = toSun(at, sun), here = dim(m); m += k * s * 0.5;
    // Light that has bounced more than once comes from everywhere and is bluer.
    vec3 round = (lit * 0.6 + 0.4 * dim(vec3(3.0, 1.2 * dust, 4.0)) * smoothstep(-0.1, 0.35, sun.y)) * mix(0.085, 0.045, smoothstep(0.1, 0.6, sun.y));
    sum += here * s * (BR * k.x * (lit * pr + round) + vec3(8.6e-3, 8.4e-3, 8.0e-3) * k.y * (lit * pm + round));
  }
  return sum * 20.0;
}
const float LOW = ${LAYER.toFixed(1)}, DEEP = 1.5;
float field(vec3 p){ vec2 w = p.xz - wind * time; return textureLod(noise, vec3(w * 0.021 + seed.xy, seed.z + time * 0.0006), 0.0).g; }
/** How thick the cloud is at a place. Shapes drift with the wind and slowly turn into other shapes. */
float cloud(vec3 p, float fine){
  float h = (length(p + vec3(0.0, R, 0.0)) - R - LOW) / DEEP; if (h <= 0.0 || h >= 1.0) return 0.0;
  float want = clamp(cover + (field(p) - 0.55) * 1.7, 0.0, 0.92), tall = mix(0.35, 1.0, smoothstep(0.35, 0.8, want));
  if (want < 0.05) return 0.0;
  vec3 w = vec3(p.x - wind.x * time, p.y - time * 0.0035, p.z - wind.y * time);
  float body = textureLod(noise, w * vec3(0.19, 0.21, 0.19) + seed, 0.0).r * smoothstep(0.0, 0.1, h) * smoothstep(tall, tall * 0.25, h);
  float d = (body - (1.0 - want)) / want * 1.6; if (d <= 0.0) return 0.0;
  if (fine > 0.5) { vec4 k = textureLod(noise, w * 1.25 + seed.zxy + vec3(0.0, time * 0.004, 0.0), 0.0); float bite = k.b * 0.6 + k.a * 0.4; d -= (1.0 - min(d, 1.0)) * mix(bite, 1.0 - bite, smoothstep(0.0, 0.35, h)) * 0.72; }
  return clamp(d, 0.0, 1.0) * mix(0.5, 1.0, h);
}
float soft(vec2 p){ return textureLod(noise, vec3(p, seed.x + time * 0.0008), 0.0).r; }
void main(){
  float e = (0.45 * q.y + 0.55 * q.y * q.y) * 0.5 * PI, a = (q.x - 0.5) * 2.0 * PI; vec3 n = vec3(sin(a) * cos(e), sin(e), -cos(a) * cos(e));
  vec3 back = air(normalize(n + vec3(0.0, 0.012, 0.0)), dir), c = back; float clear = 1.0;
  vec3 eye = vec3(0.0, R, 0.0);
  float mu = dot(n, dir);
  // Thin ice cloud, very high: long combed streaks.
  { float t = edge(eye, n, R + 8.5); vec2 p = n.xz * t - wind * time * 1.6; p = mat2(0.86, 0.5, -0.5, 0.86) * p;
    vec2 bend = vec2(soft(p * 0.012), soft(p * 0.012 + 0.4)) * 7.0;
    float s = soft((p + bend) * vec2(0.012, 0.055)) * 0.6 + soft((p + bend * 1.6) * vec2(0.035, 0.15)) * 0.28 + soft(p * vec2(0.11, 0.35)) * 0.12, patchy = soft(p * 0.007 + 0.7);
    float k = smoothstep(0.5, 0.86, s + (patchy - 0.5) * 0.6) * high * smoothstep(0.02, 0.22, n.y);
    c = mix(c, sunlight * (0.042 + 0.16 * hg(mu, 0.6)) + ambient * 0.6, k * 0.7); clear *= 1.0 - k * 0.45; }
  // Heaps of cloud with depth. The ray walks through the layer; every step asks how much sun gets through to it.
  float t0 = edge(eye, n, R + LOW), t1 = edge(eye, n, R + LOW + DEEP), seen = 1.0;
  if (n.y > 0.012 && t0 < 60.0) {
    float s = min(t1 - t0, 9.0) / float(STEPS), t = t0 + s * (0.35 + 0.3 * fract(time * 0.618 + 52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))), far = 0.0, weight = 0.0; vec3 sum = vec3(0.0);
    for (int i = 0; i < STEPS; i++) {
      vec3 p = n * t; float d = cloud(p, 1.0);
      if (d > 0.004) {
        float tau = 0.0, l = 0.07; vec3 g = p;
        for (int j = 0; j < 5; j++) { g += dir * l; tau += cloud(g, j < 2 ? 1.0 : 0.0) * l; l *= 1.75; }
        tau *= 26.0; float h = clamp((length(p + eye) - R - LOW) / DEEP, 0.0, 1.0);
        float glow = 0.0, x = 1.0, y = 1.0, z = 1.0; // light that has bounced many times inside goes deeper and spreads wider
        for (int j = 0; j < 4; j++) { glow += x * exp(-tau * y) * mix(hg(mu, 0.8 * z), hg(mu, -0.25 * z), 0.35); x *= 0.62; y *= 0.36; z *= 0.5; }
        vec3 lit = sunlight * glow * mix(1.4, 0.95, smoothstep(0.1, 0.7, dir.y)) * mix(1.0, 1.0 - exp(-d * 9.0 - 0.35), 0.45) + ambient * mix(0.35, 1.0, h) * 0.26;
        float pass = exp(-d * 26.0 * s); sum += seen * (1.0 - pass) * lit; far += seen * (1.0 - pass) * t; weight += seen * (1.0 - pass); seen *= pass;
        if (seen < 0.015) { seen = 0.0; break; }
      }
      t += s;
    }
    if (weight > 0.0) { float veil = exp(-far / weight * 0.034 * (0.6 + 0.5 * dust)); // far clouds sink into the haze
      c = mix(c, c * seen + sum, veil); clear *= mix(1.0, seen, 0.3 + 0.7 * veil); }
  }
  c *= warm * expose; if (night > 0.5) c += vec3(0.0065, 0.0095, 0.021) + vec3(0.05, 0.034, 0.024) * exp(-n.y * 9.0) * 0.55; // the town's own light
  c = c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14); // film
  c = mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  o = vec4(clamp(c, 0.0, 1.0) + (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0, clear);
}`;

/** The colour of the sun above the clouds, and of the sky around them: the sums of `air` in the shader, done once. They are the same for every dot. */
function lights(o: Air, sun: THREE.Vector3) {
  type V3 = [number, number, number];
  const R = 6360, BR: V3 = [5.8e-3, 13.5e-3, 33.1e-3], BO: V3 = [0.65e-3, 1.88e-3, 0.085e-3], BM: V3 = [9.5e-3, 10.4e-3, 11.6e-3], SM: V3 = [8.6e-3, 8.4e-3, 8e-3];
  const edge = (p: THREE.Vector3, d: THREE.Vector3, r: number) => { const b = p.dot(d); return -b + Math.sqrt(Math.max(0, b * b - p.lengthSq() + r * r)); };
  const mass = (p: THREE.Vector3): V3 => { const h = Math.max(0, p.length() - R); return [Math.exp(-h / 8), Math.exp(-h / 1.3) * o.dust, Math.max(0, 1 - Math.abs(h - 25) / 15)]; };
  const dim = (m: V3) => BR.map((b, i) => Math.exp(-(b * o.red * m[0] + BM[i] * m[1] + BO[i] * m[2]))) as V3;
  const toSun = (p: THREE.Vector3) => { const l = edge(p, sun, R + 60) / 8, m: V3 = [0, 0, 0]; for (let i = 0; i < 8; i++) mass(p.clone().addScaledVector(sun, (i + 0.5) * l)).forEach((v, k) => { m[k] += v * l; }); return dim(m); };
  const hg = (c: number, g: number) => { const k = 1 + g * g - 2 * g * c; return (1 - g * g) / (4 * Math.PI * k * Math.sqrt(k)); }, step = THREE.MathUtils.smoothstep;
  const air = (n: THREE.Vector3) => {
    const p = new THREE.Vector3(0, R + 0.05, 0), m: V3 = [0, 0, 0], sum: V3 = [0, 0, 0], l = edge(p, n, R + 60), c = n.dot(sun), pr = (3 / (16 * Math.PI)) * (1 + c * c), pm = hg(c, 0.76) * 0.85 + hg(c, 0.2) * 0.15, spread = dim([3, 1.2 * o.dust, 4]);
    for (let i = 0, was = 0; i < 24; i++) {
      const t = l * ((i + 1) / 24) ** 2.2, s = t - was, at = p.clone().addScaledVector(n, was + s / 2), k = mass(at), lit = toSun(at); was = t;
      k.forEach((v, j) => { m[j] += v * s * 0.5; }); const here = dim(m); k.forEach((v, j) => { m[j] += v * s * 0.5; });
      for (let j = 0; j < 3; j++) { const round = (lit[j] * 0.6 + 0.4 * spread[j] * step(sun.y, -0.1, 0.35)) * (0.085 - 0.04 * step(sun.y, 0.1, 0.6)); sum[j] += here[j] * s * (BR[j] * k[0] * (lit[j] * pr + round) + SM[j] * k[1] * (lit[j] * pm + round)); }
    }
    return new THREE.Vector3(...sum).multiplyScalar(20);
  };
  return { sun: new THREE.Vector3(...toSun(new THREE.Vector3(0, R + 3, 0))).multiplyScalar(20), sky: air(new THREE.Vector3(0, 1, 0)).multiplyScalar(1.1).addScaledVector(air(new THREE.Vector3(-sun.x, 0.35, -sun.z).normalize()), 0.55) };
}

export class Heaven {
  /** What the shaders that use SKY need. */
  readonly uniforms: Record<string, THREE.IUniform>;
  private maps: THREE.WebGLRenderTarget[];
  private cube: THREE.Data3DTexture;
  private paint: THREE.ShaderMaterial;
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera();
  private quad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private w: number; private h: number;
  private tiles: number; private piece = 0; private next = 2;
  private stamps = [0, CYCLE, CYCLE * 2];
  private time = 0;
  private wind: THREE.Vector2;

  constructor(private renderer: THREE.WebGLRenderer, sky: Sky, sun: THREE.Vector3, sunColour: THREE.Color, seed: number, tier: Tier) {
    const rand = mulberry(seed * 97 + 5), air = AIR[sky], [w, h, steps, n] = SIZE[tier];
    this.w = w; this.h = h; this.tiles = (w / 64) * (h / 64);
    const flat = Math.hypot(sun.x, sun.z), dir = new THREE.Vector3((sun.x / flat) * Math.cos(air.sun), Math.sin(air.sun), (sun.z / flat) * Math.cos(air.sun));
    const way = rand() * 7; this.wind = new THREE.Vector2(Math.cos(way), Math.sin(way)).multiplyScalar(0.012); // km a second
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), undefined as unknown as THREE.ShaderMaterial);
    this.quad.frustumCulled = false; this.scene.add(this.quad);

    this.cube = new THREE.Data3DTexture(new Uint8Array(n * n * n * 4), n, n, n);
    this.cube.minFilter = this.cube.magFilter = THREE.LinearFilter; this.cube.wrapS = this.cube.wrapT = this.cube.wrapR = THREE.RepeatWrapping;
    const light = lights(air, dir);
    this.paint = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: quadVertex, fragmentShader: skyFragment, defines: { STEPS: steps }, depthTest: false, depthWrite: false,
      uniforms: {
        noise: { value: this.cube }, dir: { value: dir }, warm: { value: new THREE.Vector3(...air.warm) }, seed: { value: new THREE.Vector3(rand(), rand(), rand()) }, wind: { value: this.wind }, time: { value: 0 },
        dust: { value: air.dust }, red: { value: air.red }, sunlight: { value: light.sun }, ambient: { value: light.sky }, cover: { value: air.cover + (rand() - 0.5) * 0.12 }, high: { value: air.high * (0.6 + rand() * 0.8) }, expose: { value: air.expose }, night: { value: sky === 'night' ? 1 : 0 },
      },
    });
    this.maps = [0, 1, 2].map(() => new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping }));
    this.uniforms = {
      skyA: { value: this.maps[0].texture }, skyB: { value: this.maps[1].texture }, skyMix: { value: 0 }, skyWind: { value: new THREE.Vector4(this.wind.x / LAYER, this.wind.y / LAYER, 0, 0) },
      skyDisc: { value: 1 }, skyStars: { value: sky === 'night' ? 1 : 0 }, skySun: { value: sunColour }, skyDir: { value: dir }, skyTime: { value: 0 },
    };
  }

  /** Grow the noise and paint the first two pictures. `rest` lets the graphics chip finish each strip: one long job could make a phone give up. */
  async begin(rest: () => Promise<void>, alive: () => boolean) {
    const strips = this.w / 128;
    if (!this.cube.version) { await this.grow(rest, alive); if (!alive()) return; }
    this.time = 0; this.piece = 0; this.next = 2; this.stamps = [0, CYCLE, CYCLE * 2]; this.show(0, 1);
    for (const i of [0, 1]) for (let x = 0; x < strips; x++) { if (!alive()) return; this.brush(i, x * 128, 0, 128, this.h); await rest(); }
    this.begun = true;
  }
  /** The noise is computed slice by slice on a flat sheet, read back and kept as plain data. (Drawing straight into a 3D picture and then reading from it crashes some graphics drivers.) */
  private async grow(rest: () => Promise<void>, alive: () => boolean) {
    const n = this.cube.image.width as number, data = this.cube.image.data as unknown as Uint8Array, thick = 8, sheet = new THREE.WebGLRenderTarget(n, n * thick, { depthBuffer: false });
    const mix = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: quadVertex, fragmentShader: noiseFragment, uniforms: { layer: { value: 0 }, n: { value: n } }, depthTest: false, depthWrite: false });
    this.quad.material = mix;
    for (let from = 0; from < n && alive(); from += thick) {
      mix.uniforms.layer.value = from;
      this.alone(() => { this.renderer.setRenderTarget(sheet); this.renderer.render(this.scene, this.camera); });
      await rest();
      this.renderer.readRenderTargetPixels(sheet, 0, 0, n, n * thick, data.subarray(from * n * n * 4, (from + thick) * n * n * 4));
    }
    mix.dispose(); sheet.dispose(); this.quad.material = this.paint; this.cube.needsUpdate = true;
  }
  private begun = false;
  private show(p: number, q: number) {
    const u = this.uniforms, wind = u.skyWind.value;
    u.skyA.value = this.maps[p].texture; u.skyB.value = this.maps[q].texture;
    u.skyMix.value = Math.min(1, Math.max(0, (this.time - this.stamps[p]) / CYCLE)); wind.z = this.time - this.stamps[p]; wind.w = this.time - this.stamps[q];
  }

  private brush(i: number, x: number, y: number, w: number, h: number) {
    const map = this.maps[i];
    map.scissorTest = true; map.scissor.set(x, y, w, h);
    this.paint.uniforms.time.value = this.stamps[i];
    this.alone(() => { this.renderer.setRenderTarget(map); this.renderer.render(this.scene, this.camera); });
  }
  /** Draw into a picture and leave the renderer as it was. */
  private alone(job: () => void) {
    const r = this.renderer, clear = r.autoClear, shadow = r.shadowMap.needsUpdate;
    r.autoClear = false; r.shadowMap.needsUpdate = false; job(); r.setRenderTarget(null); r.autoClear = clear; r.shadowMap.needsUpdate = shadow;
  }

  update(dt: number) {
    if (!this.begun) return;
    const time = (this.time += dt), a = (this.next + 1) % 3, b = (this.next + 2) % 3;
    // Keep pace: when this picture is due, every piece of it has been painted.
    const due = Math.min(this.tiles, Math.ceil(((time - this.stamps[a]) / CYCLE) * this.tiles * 1.05));
    if (this.piece < due) {
      const across = this.w / 64, from = this.piece % across, n = Math.min(due - this.piece, across - from, 8);
      this.brush(this.next, from * 64, Math.floor(this.piece / across) * 64, n * 64, 64);
      this.piece += n;
    }
    this.uniforms.skyTime.value = time; this.show(a, b);
    if (time >= this.stamps[b] && this.piece >= this.tiles) {
      this.stamps[a] = this.stamps[this.next] + CYCLE; // the oldest picture is painted anew
      this.next = a; this.piece = 0;
      this.show((a + 1) % 3, (a + 2) % 3);
    }
  }

  dispose() { for (const m of this.maps) m.dispose(); this.cube.dispose(); this.paint.dispose(); this.quad.geometry.dispose(); }
}
