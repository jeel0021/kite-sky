// The 3D view of one terrace: puts the town, sky, people, kites and lines together and moves them every frame.
import * as THREE from 'three';
import type { Terrace } from './data';
import { kiteById, manjhaById } from './data';
import { EYE, gaze, HAND, mulberry, nearest, round, sight, type KiteView, type Vec, type View } from './sim';
import { buildCity } from './env/city';
import { Backdrop, STILL } from './env/backdrop';
import type { Kind } from './env/batch';
import { late, loadTexture, loads, makeMaterials, settled, wake, type MaterialName, type Tier } from './env/materials';
import { placeProps } from './env/props';
import { SkyDome } from './env/sky';
import { KiteFactory, KNOT, TIES } from './kites';
import { CAST, People, POSE } from './people';
import { Thread } from './thread';

type KiteObj = { group: THREE.Group; face: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; line: Thread; bridle: Thread; /** the knot the line is tied to */ knot: THREE.Vector3; /** how far the middle of the line hangs or trails off the straight way, in metres; and where that straight middle was */ belly: THREE.Vector3; mid: THREE.Vector3; /** the hand that holds the line */ grip: THREE.Vector3; loots: number; /** when it last caught a falling kite */ took: number; /** how fast the nose is seen to turn */ turn: number; label?: THREE.Sprite; key: string; pos: THREE.Vector3; heading: number; seen: boolean; hurt: number; /** where another line saws on this one: how far along, how firmly we draw it, and whether it is the lower of the two */ hook: { p: THREE.Vector3; /** how far it is bent there, as an angle seen from the eye */ bend: THREE.Vector3; t: number; far: number; k: number; on: boolean; under: boolean }; /** the body that flies it */ body: { who: number; flip: boolean; cuts: number; glad: number; hand: THREE.Vector3 | null } };
/** A kite nobody holds. Once caught: by whom, how far up that line, from where, and how long ago. */
type LooseObj = { face: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; line: Thread; ring: THREE.Sprite; pos: THREE.Vector3; size: number; trail: THREE.Vector3[]; t: number; colours: string[]; age: number; by?: string; s?: number; from?: THREE.Vector3 };
export type Quality = 'auto' | Tier;

const FOV = 60;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** A first guess from the device; the frame clock corrects it while playing. */
export function guessTier(): Tier {
  const phone = matchMedia('(pointer: coarse)').matches, cores = navigator.hardwareConcurrency ?? 4, memory = (navigator as { deviceMemory?: number }).deviceMemory ?? 8;
  if (phone) return cores >= 8 && memory >= 6 ? 'medium' : 'low';
  return cores >= 8 ? 'high' : cores >= 4 ? 'medium' : 'low';
}

function canvasTexture(w: number, h: number, paint: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  paint(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const softDot = () => canvasTexture(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(0.35, 'rgba(255,255,255,.5)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
const softBox = () => canvasTexture(64, 64, (g) => { for (let i = 0; i < 16; i++) { g.fillStyle = 'rgba(255,255,255,.13)'; g.beginPath(); g.roundRect(i * 1.25, i * 1.25, 64 - i * 2.5, 64 - i * 2.5, 16 - i * 0.6); g.fill(); } });

function nameTag(text: string, colour: string) {
  const map = canvasTexture(256, 64, (g) => {
    g.font = '600 27px system-ui, sans-serif';
    const w = Math.min(236, g.measureText(text).width + 42);
    g.fillStyle = 'rgba(16,20,34,.62)'; g.beginPath(); g.roundRect(128 - w / 2, 10, w, 42, 21); g.fill();
    g.fillStyle = colour; g.beginPath(); g.arc(128 - w / 2 + 18, 31, 6, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.fillText(text, 128 - w / 2 + 31, 32, w - 40);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, transparent: true, sizeAttenuation: false, fog: false, toneMapped: false }));
  s.scale.set(0.2, 0.05, 1); s.center.set(0.5, -0.55); s.renderOrder = 6;
  return s;
}

type Rope = { f: KiteView; o: KiteObj; hand: THREE.Vector3 };
const bent = new THREE.Vector3(); // scratch
const rest = () => new Promise<void>((r) => setTimeout(r));

/** Where the line lies in each hand picture, in pixels of 768: `line` leaves for the kite, `tail` comes from the reel. */
const GRIPS = { hold: { line: [176, 168], tail: [195, 374] }, pull: { line: [190, 174], tail: [210, 374] }, release: { line: [350, 197], tail: [220, 375] } } as const;

export class Scene {
  readonly tier: Tier;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 2200);
  private sky!: SkyDome;
  private factory!: KiteFactory;
  private people!: People;
  private kites = new Map<string, KiteObj>();
  private loose = new Map<number, LooseObj>();
  private flag!: THREE.Mesh<THREE.PlaneGeometry>;
  private birds!: THREE.InstancedMesh;
  private birdPath: { r: number; h: number; p: number; s: number; way: number; far: number }[] = [];
  private lanterns: { mesh: THREE.InstancedMesh; halo: THREE.Points; at: { x: number; z: number; phase: number }[] } | null = null;
  private sparks!: THREE.Points;
  private spark: { p: THREE.Vector3; v: THREE.Vector3; life: number }[] = Array.from({ length: 70 }, () => ({ p: V(0, -500), v: V(), life: 0 }));
  private hands = new THREE.Group();
  private hand!: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private firki!: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private slackLine = new Thread(21, { color: '#ffffff', world: 0.0016, minPx: 1, maxPx: 2, glint: 0 });
  private handMaps: Partial<Record<'hold' | 'pull' | 'release', THREE.Texture>> = {};
  private handKick = 0;
  private lineAt = new THREE.Vector2(...GRIPS.hold.line);
  private tailAt = new THREE.Vector2(...GRIPS.hold.tail);
  private gripTo = new THREE.Vector2();
  private dye = { value: new THREE.Color('#ff2f92') };
  /** Everything that never moves. In play it is one ready-made picture all round. */
  private town = new THREE.Group();
  private back!: Backdrop;
  private look = { yaw: 0, pitch: 0 };
  private shake = 0;
  private time = 0;
  private intro = 0;
  private disposed = false;
  private dot = softDot();
  private pixel: number;
  private focus = 0; private saw = V(); private fov = FOV; private working = false;
  private slow = 0; private counted = 0; private spent = 0;
  private nose = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0.34, 0, -0.3, -0.2, 0, 0, -0.06, 0, 0, 0.34, 0, 0, -0.06, 0, 0.3, -0.2, 0], 3)), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.8, depthTest: false, side: THREE.DoubleSide, toneMapped: false, fog: false }));
  private ringMap = canvasTexture(128, 128, (g) => { g.strokeStyle = '#ffe08a'; g.lineWidth = 7; g.setLineDash([26, 14]); g.beginPath(); g.arc(64, 64, 54, 0, 7); g.stroke(); });

  constructor(private canvas: HTMLCanvasElement, private terrace: Terrace, quality: Quality = 'auto', private fixed = quality !== 'auto') {
    this.tier = quality === 'auto' ? guessTier() : quality;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.pixel = Math.min(window.devicePixelRatio, this.tier === 'high' ? 2 : this.tier === 'medium' ? 1.75 : 1.4);
    this.renderer.setPixelRatio(this.pixel);
    canvas.addEventListener('webglcontextrestored', this.restore); // after three.js itself has recovered
  }

  /**
   * Getting ready happens in two steps behind the loading screen, so that nothing is left to do in play.
   * First: grow the town and download everything.
   */
  load(progress: (part: number) => void) {
    return this.work(async () => {
      loads.onProgress = (_, done, total) => { if (!this.disposed) progress((done / total) * 0.8); };
      const t = this.terrace, alive = () => !this.disposed, rand = mulberry(t.id * 31 + 7), night = t.sky === 'night';
      this.sky = new SkyDome(this.scene, this.renderer, t.sky, t.style, t.id * 13 + 1, this.tier, alive);
      this.town.add(this.sky.skyline); this.scene.add(this.town);
      this.back = new Backdrop(this.renderer, this.scene, this.sky.heaven.uniforms);
      this.camera.layers.enable(STILL);
      const painting = this.sky.heaven.begin(this.breath, alive); // goes on while the pictures and models come in
      const m = this.sky.mood, tint = new THREE.Color(m.tint), haze = new THREE.Color(m.haze), sun = new THREE.Color(m.sun);
      Thread.sun.value.copy(sun); Thread.haze.value.copy(haze); Thread.fog.value = m.fog * 0.6;
      this.factory = new KiteFactory({ sun: sun.clone().multiplyScalar(night ? 0.35 : 1), sunDir: this.sky.sunDir, sky: tint.clone().multiplyScalar(night ? 0.95 : 1), haze, fog: m.fog * 0.55, glow: night ? 0.25 : 0 }, alive);
      this.people = new People(this.scene, tint, haze, m.fog, sun, this.tier, alive);
      await rest(); if (this.disposed) return;
      this.buildTown(alive);
      await rest(); if (this.disposed) return;

      this.scene.add(this.factory.crowd(this.tier === 'low' ? 26 : 44, rand, ['#d6336c', '#e8a317', '#2f74c0', '#3a9d5d', '#7a3fa0', '#f2ede2', '#d9480f', '#222222', '#c92a2a']));
      this.buildFlag(alive);
      this.buildBirds(rand, night, alive);
      if (night) this.buildLanterns(rand);
      this.buildHands(tint, alive);

      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.spark.length * 3), 3));
      this.sparks = new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffd98a', size: 0.4, map: this.dot, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }));
      this.sparks.frustumCulled = false; this.sparks.renderOrder = 5;
      this.nose.renderOrder = 4;
      this.scene.add(this.sparks, this.nose, this.camera);
      this.resize();
      await Promise.all([painting, settled(5000)]);
      loads.onProgress = () => {}; // pictures that come later, like the kite of somebody who has just joined, are not part of getting ready
    });
  }

  /** Second, with the players known: send pictures to the graphics card, build every shader, and choose a sharpness this device can hold. */
  warm(v: View, me: string, progress: (part: number) => void) {
    return this.work(async () => {
      this.arrange(v, me, 0);
      await settled(1500); if (this.disposed) return; // a kite has its painted paper until its picture comes
      let since = performance.now();
      for (const t of this.textures()) if (t.image) {
        this.renderer.initTexture(t);
        if (performance.now() - since > 14) { await rest(); if (this.disposed) return; since = performance.now(); }
      }
      progress(0.86);
      this.sky.lightFromSky();
      await rest(); if (this.disposed) return;
      await Promise.race([this.renderer.compileAsync(this.scene, this.camera), new Promise((r) => setTimeout(r, 8000))]); if (this.disposed) return;
      progress(0.92);
      this.draw(); // also draws the shadows, once
      await rest(); if (this.disposed) return;
      this.sharpen();
      while (this.back.update()) { await this.breath(); if (this.disposed) return; }
      this.ownLayers(); this.unload();
      this.factory.apart = true;
      late.arrived = () => { if (!this.disposed) { this.renderer.shadowMap.needsUpdate = true; this.back.refresh(); } };
      progress(0.97);
      await rest(); if (this.disposed) return;
      this.hertz = await this.rate(); if (this.disposed) return;
      const least = Math.min(this.pixel, 1); // below one dot per screen point the kites turn to mush
      this.cost();
      if (!this.fixed) for (let i = 0; i < 3; i++) {
        const goal = 550 / this.hertz, ms = Math.min(this.cost(), this.cost(), this.cost());
        await rest(); if (this.disposed) return;
        if (ms <= goal || this.pixel <= least) break;
        this.pixel = Math.max(least, this.pixel * Math.max(0.7, Math.sqrt(goal / ms))); this.renderer.setPixelRatio(this.pixel); this.resize();
      }
      this.draw();
      this.time = this.intro = 0;
      progress(1);
    });
  }

  /** Runs one loading step. If the player leaves in the middle, the clean-up waits for the step to stop. */
  private async work(job: () => Promise<void>) {
    await rest(); if (this.disposed) return;
    this.working = true;
    try { await job(); } finally { this.working = false; if (this.disposed) this.clear(); }
  }
  /** Milliseconds the graphics card really needs for one picture. */
  private cost() {
    const gl = this.renderer.getContext(), from = performance.now();
    this.draw(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    return performance.now() - from;
  }
  private hertz = 60;
  /** How often this screen can show a new picture: 60, 90 or 120 times a second. Taken while nothing is being drawn. */
  private rate() {
    return new Promise<number>((done) => {
      const gaps: number[] = []; let last = 0;
      const tick = (now: number) => { if (last) gaps.push(now - last); last = now; if (gaps.length < 14) requestAnimationFrame(tick); else finish(); };
      const finish = () => { clearTimeout(late); gaps.sort((a, b) => a - b); done(Math.min(120, Math.max(60, Math.round(1000 / (gaps[gaps.length >> 1] || 16.7))))); };
      const late = setTimeout(finish, 600); // a hidden tab draws nothing
      requestAnimationFrame(tick);
    });
  }
  /** Draw the town once, all the way round, as sharp as this screen needs it. */
  private sharpen() {
    if (!this.placed) return;
    const need = Thread.res.y / Math.tan((this.fov * Math.PI) / 360), most = this.tier === 'high' ? 2560 : this.tier === 'medium' ? 1536 : 1152;
    const gl = this.renderer.capabilities.maxTextureSize;
    this.town.traverse((o) => o.layers.set(STILL));
    this.back.fit(this.eye, Math.min(most, gl, Math.max(512, Math.ceil(need / 64) * 64)));
  }
  /** From now on the camera sees only what moves; the town and the sky are in the pictures. */
  private ownLayers() { this.camera.layers.set(0); this.sky.dome.visible = false; }
  /** The town is in the pictures now, so the phone may forget what it was made of. Before it is drawn again, `recall` brings its pictures back. */
  private unload() {
    const still = new Set<THREE.Object3D>(), kept = new Set<THREE.Texture>();
    this.town.traverse((o) => still.add(o));
    this.scene.traverse((o) => { if (!still.has(o)) this.texturesOf(o, kept); });
    const gone = new Set<THREE.Texture>();
    for (const o of still) { this.texturesOf(o, gone); (o as THREE.Mesh).geometry?.dispose(); if (o instanceof THREE.InstancedMesh) o.dispose(); }
    for (const t of gone) if (!kept.has(t) && !t.isRenderTargetTexture) t.dispose();
    this.here = false;
  }
  /** Are the town's pictures here to be drawn from? If not, fetch them (the browser has kept them); until then the old view stays. */
  private here = true;
  private calling = false;
  private recall() {
    if (this.here || this.calling) return this.here;
    this.calling = true;
    const need = new Set<THREE.Texture>();
    this.town.traverse((o) => this.texturesOf(o, need));
    void wake(need, () => !this.disposed).then(async (all) => {
      if (!all) await new Promise((r) => setTimeout(r, 5000)); // no internet just now: try again a little later
      this.calling = false; this.here = all; this.renderer.shadowMap.needsUpdate = true; // shadows fall from the town, so they are drawn with it
    });
    return false;
  }
  /** Wait until the graphics chip has done what it was given, so that work never piles up on a small one. */
  private breath = async () => {
    const gl = this.renderer.getContext() as WebGL2RenderingContext, done = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), from = performance.now();
    gl.flush();
    do await rest(); while (done && performance.now() - from < 2000 && !gl.isContextLost() && gl.clientWaitSync(done, 0, 0) === gl.TIMEOUT_EXPIRED);
    if (done) gl.deleteSync(done);
  };
  /** Phones may take the graphics away from a page in the background. When they come back, everything we painted ourselves is painted again. */
  private restore = () => {
    if (this.disposed || !this.back?.ready) return;
    this.renderer.shadowMap.needsUpdate = true;
    void this.sky.heaven.begin(this.breath, () => !this.disposed).then(() => { if (!this.disposed) { this.sky.lightFromSky(); this.back.refresh(); } });
  };
  private placed = false;
  private roof: { hx: number; hy: number; hz: number } = { hx: 0, hy: 0, hz: 0 };
  private eye = V();
  private draw() { this.renderer.render(this.scene, this.camera); }

  /** Houses, terrace and props, grown from the terrace seed. Shadows are drawn once: the town never moves. */
  private buildTown(alive: () => boolean) {
    const t = this.terrace, sun = this.sky.sun, city = buildCity(t, this.tier), tile = makeMaterials(alive, this.tier);
    const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
    const lit = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, emissive: '#000000', emissiveIntensity: t.sky === 'night' ? 0.95 : 0.7 });
    loadTexture('facade', (map) => { if (!alive()) return map.dispose(); paint.map = lit.map = lit.emissiveMap = map; lit.emissive.set('#ffffff'); paint.needsUpdate = lit.needsUpdate = true; });
    const own: Partial<Record<Kind, THREE.Material>> = {
      glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
      flat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.05 }),
      facade: paint, lit,
      shade: new THREE.MeshBasicMaterial({ color: '#0d0805', map: null, alphaMap: softBox(), transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
    };
    const material = (kind: Kind) => own[kind] ?? tile(kind as MaterialName);
    const far = city.far.build(material, false), street = city.street.build(material, true);
    this.town.add(far, street, city.ours.build(material, true));
    for (const side of [far, street]) { const twin = side.clone(); twin.rotation.y = Math.PI; twin.position.z = 1; this.town.add(twin); }

    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    const size = this.tier === 'high' ? 4096 : this.tier === 'medium' ? 2048 : 1024;
    sun.castShadow = true;
    sun.shadow.mapSize.set(size, size);
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05; sun.shadow.radius = 2.5;
    sun.target.position.set(0, -4, 0);
    sun.position.copy(this.sky.sunDir).multiplyScalar(130).add(sun.target.position);
    Object.assign(sun.shadow.camera, { left: -62, right: 62, top: 60, bottom: -60, near: 1, far: 300 });
    placeProps(this.town, city.props, alive, (p) => Math.abs(p.z) < 62, () => (this.renderer.shadowMap.needsUpdate = true));

    // Wires sag; all of them are one object.
    const pts: number[] = [];
    for (const [a, b] of city.wires) {
      const sag = a.distanceTo(b) * 0.035, n = 10;
      for (let i = 0; i < n; i++) for (const s of [i / n, (i + 1) / n]) pts.push(a.x + (b.x - a.x) * s, a.y + (b.y - a.y) * s - Math.sin(Math.PI * s) * sag, a.z + (b.z - a.z) * s);
    }
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.town.add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: '#1d1a18', transparent: true, opacity: 0.6 })));

    if (city.lamps.length) {
      const lg = new THREE.BufferGeometry().setFromPoints(city.lamps);
      this.town.add(new THREE.Points(lg, new THREE.PointsMaterial({ color: '#ff9a3c', size: 1.3, map: this.dot, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })));
      const warm = new THREE.PointLight('#ff9a48', t.sky === 'night' ? 9 : 5, 14, 1.8);
      warm.position.set(0, 1.9, -3.4); warm.layers.enableAll();
      this.scene.add(warm);
    }
    // Soft shadows under everybody's feet, and the spare kites on our wall.
    const feet = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.1, 0.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#0d0805', alphaMap: this.dot, transparent: true, opacity: 0.42, depthWrite: false }), city.people.length), at = new THREE.Matrix4();
    city.people.forEach((p, i) => feet.setMatrixAt(i, at.makeTranslation(p.x, p.y + 0.025, p.z)));
    feet.renderOrder = 1;
    this.town.add(feet);
    this.people.crowd(city.people);
    const stock = ['neela', 'mirchi', 'kesar'];
    city.spare.forEach((s, i) => {
      const k = kiteById(stock[i]), face = this.factory.mesh(k.design, null);
      face.scale.setScalar(0.42); face.position.set(s.x, s.y, s.z); face.rotation.set(s.lean, s.turn, 0.06 * (i - 1));
      face.material.uniforms.bend.value = 0.5;
      this.town.add(face);
    });
  }

  private buildFlag(alive: () => boolean) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.032, 4.4, 10), new THREE.MeshStandardMaterial({ color: '#a58d62', roughness: 0.8 }));
    pole.position.set(4.35, 2.2, -4.35);
    const cloth = new THREE.MeshStandardMaterial({ color: '#f07a1d', side: THREE.DoubleSide, roughness: 0.9, emissive: '#b4460a', emissiveIntensity: this.terrace.sky === 'night' ? 0.12 : 0.35 });
    loadTexture('materials/cloth-normal', (n) => { if (!alive()) return n.dispose(); n.wrapS = n.wrapT = THREE.RepeatWrapping; n.repeat.set(5, 3); cloth.normalMap = n; cloth.needsUpdate = true; }, false);
    this.flag = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.8, 22, 8), cloth);
    this.flag.frustumCulled = false;
    this.town.add(pole); this.scene.add(this.flag);
  }

  private buildBirds(rand: () => number, night: boolean, alive: () => boolean) {
    const n = night ? 0 : this.tier === 'low' ? 8 : 20;
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { map: { value: null }, time: { value: 0 }, haze: { value: new THREE.Color(this.sky.mood.haze) } },
      vertexShader: 'attribute float phase; uniform float time; varying vec2 u; void main(){ float c = sin(time * 0.35 + phase * 30.0) > 0.1 ? floor(mod(time * 8.0 + phase * 9.0, 4.0)) : 1.0; u = vec2((uv.x + c) / 4.0, uv.y); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform sampler2D map; uniform vec3 haze; varying vec2 u; void main(){ vec4 t = texture2D(map, u); if (t.a < 0.05) discard; gl_FragColor = vec4(mix(t.rgb, haze, 0.22), t.a);\n#include <colorspace_fragment>\n}',
    });
    this.birds = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, Math.max(1, n));
    this.birds.count = n; this.birds.visible = false; this.birds.frustumCulled = false; this.birds.renderOrder = 1;
    const phase = new Float32Array(Math.max(1, n));
    for (let i = 0; i < n; i++) { phase[i] = rand(); this.birdPath.push({ r: 14 + rand() * 50, h: 18 + rand() * 45, way: ((i + rand()) / n) * Math.PI * 2, p: rand() * 7, s: (0.1 + rand() * 0.12) * (rand() < 0.5 ? 1 : -1), far: 60 + rand() * 90 }); }
    this.birds.geometry.setAttribute('phase', new THREE.InstancedBufferAttribute(phase, 1));
    loadTexture('birds', (t) => { if (!alive()) return t.dispose(); mat.uniforms.map.value = t; this.birds.visible = true; });
    this.scene.add(this.birds);
  }

  /** Tukkals: paper lanterns carried up the line of a white kite, the sign of Uttarayan night. */
  private buildLanterns(rand: () => number) {
    const strings = 12, per = 7, n = strings * per, at: { x: number; z: number; phase: number }[] = [];
    for (let s = 0; s < strings; s++) { const way = ((s + rand() * 0.7) / strings) * Math.PI * 2, d = 55 + rand() * 80; at.push({ x: Math.sin(way) * d, z: -Math.cos(way) * d, phase: rand() * 7 }); }
    const mesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.34, 0.25, 0.72, 8, 1, true), new THREE.MeshBasicMaterial({ color: '#ffb861', side: THREE.DoubleSide, toneMapped: false, fog: false }), n);
    mesh.frustumCulled = false;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const halo = new THREE.Points(g, new THREE.PointsMaterial({ color: '#ff8c2e', size: 4.6, map: this.dot, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }));
    halo.frustumCulled = false;
    this.lanterns = { mesh, halo, at };
    this.scene.add(mesh, halo);
  }

  private buildHands(tint: THREE.Color, alive: () => boolean) {
    const card = () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: tint, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false })); m.visible = false; m.renderOrder = 10; return m; };
    this.hand = card(); this.firki = card();
    // The photographed reel is wound with pink thread: dye exactly those pixels with the manjha in use.
    this.firki.material.onBeforeCompile = (s) => {
      s.uniforms.dye = this.dye;
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 dye;')
        .replace('#include <map_fragment>', `#include <map_fragment>
          vec3 raw = texture2D(map, vMapUv).rgb;
          float thread = smoothstep(0.08, 0.3, min(raw.r, raw.b) - raw.g) * step(0.36, vMapUv.y) * step(vMapUv.y, 0.75);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuse * dye * clamp(raw.r * 1.12, 0.0, 1.15), thread);`);
    };
    this.slackLine.renderOrder = 11; this.slackLine.material.depthTest = false;
    this.hands.add(this.firki, this.hand);
    this.camera.add(this.hands);
    this.scene.add(this.slackLine);
    this.slackLine.visible = false;
    for (const k of ['hold', 'pull', 'release'] as const) loadTexture(`hand-${k}`, (t) => { if (!alive()) return t.dispose(); this.handMaps[k] = t; if (k === 'hold') { this.hand.material.map = t; this.hand.material.needsUpdate = true; this.hand.visible = true; } });
    loadTexture('firki', (t) => { if (!alive()) return t.dispose(); this.firki.material.map = t; this.firki.material.needsUpdate = true; this.firki.visible = this.slackLine.visible = true; });
  }

  private newKite(f: KiteView, mine: boolean): KiteObj {
    const group = new THREE.Group(), face = this.factory.mesh(f.design, f.kiteId);
    group.add(face);
    const line = new Thread(mine ? 40 : 24, mine
      ? { color: manjhaById(f.manjhaId).color, world: 0.006, minPx: 1.9, maxPx: 7, glint: 0.8 }
      : { color: new THREE.Color(manjhaById(f.manjhaId).color).lerp(new THREE.Color('#ffffff'), 0.35).getStyle(), world: 0.004, minPx: 1.15, maxPx: 3, opacity: 0.85, glint: 0.4 });
    const bridle = new Thread(5, { color: '#f4e9dc', world: 0.004, minPx: 0.7, maxPx: 2, opacity: 0.8, glint: 0 });
    this.scene.add(group, line, bridle);
    let label: THREE.Sprite | undefined;
    if (!mine) { label = nameTag(f.name, f.design.a); this.scene.add(label); }
    return { group, face, line, bridle, knot: V(f.x, f.y, f.z), belly: V(), mid: V(), grip: V(f.hx, f.hy, f.hz), loots: f.loots, took: -9, turn: 0, label, key: JSON.stringify([mine || f.name, f.design, f.kiteId, f.manjhaId, mine]), pos: V(f.x, f.y, f.z), heading: f.heading, seen: true, hurt: 0, hook: { p: V(), bend: V(), t: 0.5, far: 1, k: 0, on: false, under: false }, body: { who: [...f.id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % CAST, flip: false, cuts: f.cuts + f.loots, glad: 0, hand: null } };
  }

  private drop(...list: (THREE.Object3D | undefined)[]) {
    for (const o of list) {
      if (!o) continue;
      o.removeFromParent();
      o.traverse((c) => {
        (c.userData.gone as (() => void) | undefined)?.();
        const m = c as THREE.Mesh, mat = m.material as (THREE.Material & { map?: THREE.Texture }) | undefined;
        if (c instanceof Thread) m.geometry.dispose(); // kite faces share one geometry, owned by the factory
        if (c instanceof THREE.Sprite && mat?.map !== this.ringMap) mat?.map?.dispose();
        mat?.dispose();
      });
    }
  }

  resize() {
    const w = this.canvas.clientWidth, h = Math.max(1, this.canvas.clientHeight);
    this.renderer.setSize(w, h, false);
    this.renderer.getDrawingBufferSize(Thread.res);
    this.camera.aspect = w / h;
    this.camera.fov = this.fov = w < h ? 82 : FOV;
    this.camera.updateProjectionMatrix();
    if (this.back?.ready) this.sharpen();
  }

  /** Something happened: shake the view, throw sparks or paper, and let the neighbours shout. */
  cut(at: Vec, mine: boolean) {
    this.shake = Math.max(this.shake, mine ? 1 : 0.15);
    if (mine) at = this.saw; // where the player saw the lines cross
    const far = Math.min(1, this.camera.position.distanceTo(V(at.x, at.y, at.z)) / 45);
    (this.sparks.material as THREE.PointsMaterial).size = Math.max(0.06, 0.42 * far);
    for (const s of this.spark) { s.p.set(at.x, at.y, at.z); s.v.set(Math.random() - 0.5, Math.random() - 0.35, Math.random() - 0.5).normalize().multiplyScalar((2 + Math.random() * 9) * far); s.life = 0.35 + Math.random() * 0.6; }
    if (mine) this.people.cheer(2.6);
  }
  /** The neighbours dance, and the camera gets a small punch. */
  party(seconds: number) { this.people.cheer(seconds); this.shake = Math.max(this.shake, 0.45); }
  /** Where the player's ears are, and which way the player looks. */
  ear() { return { at: this.camera.position, to: this.camera.getWorldDirection(this.facing) }; }
  /** Which way the player looks, round from straight ahead. */
  get yaw() { return this.look.yaw; }
  private facing = new THREE.Vector3();
  tug() { this.handKick = 1; }
  shock() { this.shake = 1; }

  /** Drop resolution when frames come late, step by step; raise it again only when there is a lot of room. */
  private traded?: { fps: number; pixel: number };
  /** 2: draw only every second time the screen asks. An even 60 looks smoother than a jumping 85, and the phone stays cooler. */
  pace = 1;
  private steady() { if (this.pace === 1 && this.hertz >= 110) { this.pace = 2; this.hertz /= 2; this.slow = 0; } else this.slow = -1e9; }
  private watchSpeed(dt: number) {
    if (this.fixed || this.time < 3) return;
    this.counted++; this.spent += dt;
    if (this.spent < 1.5) return;
    const fps = this.counted / this.spent;
    this.counted = this.spent = 0;
    this.slow = fps < this.hertz * 0.82 ? this.slow + 1 : 0;
    const sharpness = (to: number) => { this.pixel = to; this.renderer.setPixelRatio(to); this.resize(); };
    if (this.traded) { // did fewer dots buy any speed? If not, the picture was not the problem: give the sharpness back for good.
      if (fps < this.traded.fps * 1.08) { sharpness(this.traded.pixel); this.steady(); }
      this.traded = undefined;
    } else if (this.slow >= 2 && this.pixel > 1) { this.slow = 0; this.traded = { fps, pixel: this.pixel }; sharpness(Math.max(1, this.pixel * 0.82)); }
    else if (this.slow >= 2) this.steady();
  }

  render(v: View, me: string, dt: number) {
    this.watchSpeed(dt);
    this.arrange(v, me, dt);
    this.draw();
  }

  private arrange(v: View, me: string, dt: number) {
    this.time += dt;
    this.intro = Math.min(1, this.intro + dt / 2.2);
    const k = 1 - Math.exp(-dt * 16);
    const mine = v.flyers.find((f) => f.id === me), base = (this.roof = mine ?? this.roof); // for a moment without a place in the sky we stay on our roof: another roof means drawing the whole town again
    Thread.time.value = this.time;
    this.factory.time = this.time;

    // The eye first: everything else is drawn from here.
    const eye = this.eye.set(base.hx + EYE.x, base.hy + EYE.y, base.hz + EYE.z), own = this.kites.get(me), flying = own && mine && !mine.down;
    const { pitch, yaw } = flying ? gaze(own.pos, eye) : { pitch: 0.06, yaw: 0 };
    const ease = 1 - (1 - this.intro) ** 3, p = -0.2 + (pitch + 0.2) * ease; // the game opens on the terrace, then looks up
    // The head follows the kite, however far round it goes, but not at once: first the kite is seen to fly off, and the further it gets the quicker we turn.
    const gap = Math.hypot(round(this.look.yaw, yaw) - this.look.yaw, p - this.look.pitch), turn = this.intro < 1 ? 1 : 1 - Math.exp(-dt * (1.2 + 4 * gap));
    this.look.yaw += (round(this.look.yaw, yaw) - this.look.yaw) * turn; this.look.pitch += (p - this.look.pitch) * turn;
    this.focus += ((mine?.contact ? 1 : 0) - this.focus) * (1 - Math.exp(-dt * 3)); // lean in while lines are locked
    if (Math.abs(this.camera.fov - this.fov * (1 - 0.12 * this.focus)) > 0.01) { this.camera.fov = this.fov * (1 - 0.12 * this.focus); this.camera.updateProjectionMatrix(); }
    this.shake *= Math.exp(-dt * 5);
    const sh = this.shake * 0.05 + (mine?.contact ? 0.0015 + mine.tension * 0.001 : 0);
    // Breathing and shaking turn the head a little; the eye itself stays in its place, because the town is a picture seen from there.
    this.camera.position.copy(eye);
    this.camera.rotation.set(this.look.pitch + Math.sin(this.time * 1.3) * 0.0022 + Math.cos(this.time * 53) * sh * 0.3, -this.look.yaw + Math.sin(this.time * 0.9) * 0.0022 + Math.sin(this.time * 47) * sh * 0.3, 0, 'YXZ');
    this.placed = !!mine || this.placed;
    if (this.back.ready) { this.sharpen(); if (!this.back.done && this.recall()) { this.back.update(); if (this.back.done) this.unload(); } }
    this.sky.update(dt);
    this.camera.updateMatrixWorld();
    const grip = this.placeHands(mine, dt);

    for (const o of this.kites.values()) o.seen = false;
    const fliers: Parameters<People['update']>[1] = [], ropes: Rope[] = [];
    for (const f of v.flyers) {
      const isMe = f.id === me;
      let o = this.kites.get(f.id);
      const key = JSON.stringify([isMe || f.name, f.design, f.kiteId, f.manjhaId, isMe]);
      if (o && o.key !== key) { this.drop(o.group, o.line, o.bridle, o.label); o = undefined; }
      if (!o) this.kites.set(f.id, (o = this.newKite(f, isMe)));
      o.seen = true;
      o.group.visible = o.line.visible = o.bridle.visible = !f.down;
      if (o.label) o.label.visible = !f.down;
      const target = V(f.x, f.y, f.z);
      if (o.pos.distanceTo(target) > 25) o.pos.copy(target);
      o.pos.lerp(target, isMe ? 1 - Math.exp(-dt * 24) : k);
      const swing = Math.atan2(Math.sin(f.heading - o.heading), Math.cos(f.heading - o.heading)) * (isMe ? 1 - Math.exp(-dt * 24) : k);
      o.heading += swing;
      if (dt > 0) o.turn += (Math.max(-5, Math.min(5, swing / dt)) - o.turn) * (1 - Math.exp(-dt * 8));
      o.group.position.copy(o.pos); o.group.scale.setScalar(this.near(o.pos));
      const buzz = f.contact ? Math.sin(this.time * 61) * 0.015 : 0;
      o.group.lookAt(isMe ? this.camera.position : V(f.hx, f.hy + 1.6, f.hz + 1));
      o.group.rotateZ(o.heading * -1 + buzz);
      // The bridle holds the nose towards the flyer. A tight line sets the paper square to the wind; on a slack one it lies down and rocks on its bow.
      const slackness = Math.exp(-f.tension * 2.4), crooked = Math.abs(f.quirk);
      o.group.rotateX(0.1 + 0.34 * slackness);
      o.group.rotateY(Math.max(-0.4, Math.min(0.4, o.turn * 0.09)) + Math.sin(this.time * 2.3 + f.hx) * 0.16 * slackness + f.quirk * 0.28);
      if (crooked) o.group.rotateZ(Math.sin(this.time * 6.1 + f.hx) * 0.13 * crooked); // badly balanced, it never holds still
      const tied = (p: THREE.Vector3, out: THREE.Vector3) => out.copy(p).multiplyScalar(o.face.scale.x * o.group.scale.x).applyQuaternion(o.group.quaternion).add(o.pos);
      tied(KNOT, o.knot);
      o.bridle.lay((s, out) => { if (s === 0.5) out.copy(o.knot); else { tied(TIES[s < 0.5 ? 0 : 1], out); out.lerp(o.knot, s < 0.5 ? s * 2 : 2 - s * 2); } });
      o.hurt += ((100 - f.health) / 100 - o.hurt) * k;
      const u = o.face.material.uniforms;
      o.line.material.uniforms.worn.value = o.hurt; // a pench wears the line, not the paper
      u.power.value += (Math.min(1, 0.6 * f.tension + 0.4 * f.power + f.vel * 0.02) - u.power.value) * k;
      o.label?.position.copy(o.pos);

      if (isMe) { ropes.push({ f, o, hand: grip }); continue; }
      // Their body does what their kite shows: arm over arm while they pull, open hands while line runs out, fists up after a cut.
      const b = o.body;
      if (f.cuts + f.loots > b.cuts) b.glad = this.time + 1.8;
      b.cuts = f.cuts + f.loots;
      const pulling = f.pull || f.power > 0.4 || f.slide > 3, reach = Math.sin(this.time * 15 + f.hx) > 0;
      const pose = f.down ? POSE.hold : this.time < b.glad ? POSE.cheer : f.dheel ? POSE.release : pulling && reach ? POSE.pull : POSE.hold;
      const man = { x: f.hx, y: f.hy + 0.06, z: f.hz + HAND.z - 0.3, who: b.who, tall: 1.76, phase: 0.6, pose, flip: b.flip };
      man.flip = b.flip = f.down ? b.flip : this.people.faces(man, o.pos, this.camera.position, b.flip);
      fliers.push(man);
      this.people.hand(man, this.camera.position, bent);
      b.hand = b.hand ? b.hand.lerp(bent, 1 - Math.exp(-dt * 40)) : bent.clone();
      ropes.push({ f, o, hand: b.hand });
    }
    this.crossLines(v, me, ropes, dt);
    // Every line has its own layer: the further away the hand that holds it, the lower. In a pench the rules say who is on top.
    ropes.sort((a, b) => b.hand.distanceToSquared(this.eye) - a.hand.distanceToSquared(this.eye)).forEach((r, i) => { r.o.line.renderOrder = 3 + i * 0.05; });
    for (const c of v.contacts) {
      const top = this.kites.get(c.over)?.line, low = this.kites.get(c.over === c.a ? c.b : c.a)?.line;
      if (top && low && top.renderOrder < low.renderOrder) top.renderOrder = low.renderOrder + 0.01;
    }
    for (const { f, o, hand } of ropes) {
      o.grip.copy(hand); if (f.loots > o.loots) o.took = this.time; o.loots = f.loots;
      const end = o.knot, len = hand.distanceTo(end), { p, t, k: held } = o.hook;
      const flat = Math.hypot(end.x - hand.x, end.z - hand.z) || 1, ax = (hand.z - end.z) / flat, az = (end.x - hand.x) / flat; // sideways, whichever way the line runs
      // The belly of the line. Its own weight bends it, less the harder the kite pulls; loose line bends it further, by as much as those metres
      // take up in a shallow bow (3/8 of length times slack, squared); and the air holds it back when the kite darts off.
      const firm = 0.14 + Math.max(0, f.tension), hang = Math.min(0.17 * len, Math.hypot((0.0022 * len * len) / 50 / firm, Math.sqrt(0.375 * len * f.slack)));
      bent.addVectors(hand, end).multiplyScalar(0.5);
      const trail = V().subVectors(o.mid, bent); o.mid.copy(bent);
      if (dt > 0 && trail.length() < 8) { const way = V().subVectors(end, hand).divideScalar(len); trail.addScaledVector(way, -trail.dot(way)).multiplyScalar((0.0008 * len) / firm / dt).clampLength(0, 0.012 * len); } else trail.set(0, 0, 0);
      const sway = v.wind.x * 0.3 * hang; trail.x += sway * ax; trail.z += sway * az; trail.y -= (hang * flat) / len;
      o.belly.lerp(trail, 1 - Math.exp(-dt * (4 + 7 * f.tension)));
      const look = o.line.material.uniforms; // a line in a pench stands out
      look.minPx.value = f.id === me ? 1.9 : 1.15 + held * 0.9; look.opacity.value = f.id === me ? 1 : 0.85 + held * 0.15;
      look.under.value.y = o.hook.under ? held : 0;
      o.line.lay((s, out) => {
        const bow = 4 * s * (1 - s);
        out.lerpVectors(hand, end, s).addScaledVector(o.belly, bow);
        if (held > 0.01) { // hooked, it hangs in two shorter bows, one on each side of the other line
          const near = s < t, part = near ? t : 1 - t, q = near ? s / t : (s - t) / (1 - t);
          if (near) bent.lerpVectors(hand, p, q); else bent.lerpVectors(p, end, q);
          out.lerp(bent.addScaledVector(o.belly, 4 * q * (1 - q) * part * part), held);
        }
      }, t);
    }
    const lead = this.kites.get(me); // a small arrow ahead of our kite's nose: this is where a pull will take it
    this.nose.visible = !!(lead && flying && !mine.rise);
    if (lead) { this.nose.quaternion.copy(lead.group.quaternion); this.nose.scale.copy(lead.group.scale); this.nose.position.set(0, 1.75 * lead.group.scale.y, 0).applyQuaternion(lead.group.quaternion).add(lead.pos); }
    for (const [id, o] of this.kites) if (!o.seen) { this.drop(o.group, o.line, o.bridle, o.label); this.kites.delete(id); }
    this.people.update(dt, fliers);
    this.moveLoose(v, me, k, dt);
    this.moveCatches(v, me, dt);
    this.moveSparks(v, dt);
    this.moveBits(dt);
    this.moveFlag(v);
    this.moveSkyLife(dt);
  }

  /**
   * Where lines saw at each other both are bent a little towards one place, a hand's breadth apart in depth: the line
   * the rules call `over` nearer to us, the other just behind it. The bend glides, so neither line ever jumps.
   */
  private crossLines(v: View, me: string, ropes: Rope[], dt: number) {
    const hooks = this.hooks; hooks.length = 0;
    const was = new Set(ropes.filter((r) => r.o.hook.on).map((r) => r.o.hook));
    for (const { o } of ropes) o.hook.on = false;
    const eye = this.camera.position, right = V().setFromMatrixColumn(this.camera.matrixWorld, 0), off = (q: THREE.Vector3) => q.clone().sub(eye), soft = 1 - Math.exp(-dt * 26);
    for (const c of v.contacts) {
      const a = ropes.find((r) => r.f.id === c.a), b = ropes.find((r) => r.f.id === c.b);
      if (!a || !b) continue;
      const a0 = off(a.hand), a1 = off(a.o.knot), b0 = off(b.hand), b1 = off(b.o.knot), hit = sight(a0, a1, b0, b1);
      const push = Math.max(-1, Math.min(1, b.f.tension + b.f.slide * 0.06 - a.f.tension - a.f.slide * 0.06));
      // Seen from here they cross at this place. When the drawn lines just miss each other, both lean over a little to where the rules say they touch.
      const way = (hit ? a0.clone().lerp(a1, hit[0]) : V(c.x, c.y, c.z).sub(eye)).normalize();
      const ta = hit ? hit[0] : nearest(way, a0, a1)[0], tb = hit ? hit[1] : nearest(way, b0, b1)[0];
      const far = Math.max(0.6, (a0.lerp(a1, ta).length() + b0.lerp(b1, tb).length()) / 2);
      const side = Math.max(-1, Math.min(1, (right.dot(b1) / b1.length() - right.dot(a1) / a1.length()) * 8)); // fades through nothing when the kites pass each other
      // The bend is measured from each line's own straight way and is only ever slight. Seen from far to the side the two may not
      // quite touch; that is better than a line with a corner in it, tied to a place it does not pass.
      const na = V().lerpVectors(a.hand, a.o.knot, ta).sub(eye).normalize(), nb = V().lerpVectors(b.hand, b.o.knot, tb).sub(eye).normalize(), both = na.clone().add(nb).multiplyScalar(0.5);
      [a, b].forEach((r, i) => {
        const h = r.o.hook, t = Math.min(0.97, Math.max(0.03, i ? tb : ta)), k = was.has(h) ? soft : 1;
        h.t += (t - h.t) * k; h.far += (far - h.far) * k;
        h.bend.lerp(both.clone().sub(i ? nb : na).addScaledVector(right, push * side * 0.022).clampLength(0, 0.045), k);
        h.under = c.over !== r.f.id;
        h.p.lerpVectors(r.hand, r.o.knot, h.t).sub(eye).normalize().add(h.bend).normalize().multiplyScalar(h.far * (h.under ? 1.004 : 0.996)).add(eye);
        h.on = true;
      });
      const mine = a.f.id === me || b.f.id === me, seen = b.f.id === me ? b : a;
      hooks.push(seen.o.hook.p);
      if (mine) this.saw.copy(seen.o.hook.p);
    }
    for (const { o } of ropes) o.hook.k += ((o.hook.on ? 1 : 0) - o.hook.k) * (1 - Math.exp(-dt * 16));
  }
  private hooks: THREE.Vector3[] = [];

  /** Both hands belong to the camera. Returns where the line leaves the fingers, in the world. */
  private placeHands(mine: KiteView | undefined, dt: number) {
    this.handKick *= Math.exp(-dt * 9);
    const half = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)), wide = half * this.camera.aspect;
    const size = half * (this.camera.aspect < 1 ? 0.8 : 1.12), out = !!mine?.dheel, pull = this.handKick > 0.25 || !!mine?.pull;
    const bob = Math.sin(this.time * 1.7) * 0.008 + (mine?.contact ? Math.sin(this.time * 63) * 0.004 : 0);
    const pose = pull ? 'pull' : out ? 'release' : 'hold', { line, tail } = GRIPS[pose];
    const gx = Math.min(wide * 0.27, 0.32) + this.handKick * 0.07 + (out ? Math.sin(this.time * 19) * 0.006 : 0), gy = -half * 0.5 + bob - this.handKick * half * 0.2 - (mine?.pull ? half * 0.06 : 0) + (out ? half * 0.05 : 0);
    const map = this.handMaps[pose] ?? this.handMaps.hold;
    if (map && this.hand.material.map !== map) { this.hand.material.map = map; }
    this.hand.scale.setScalar(size);
    this.hand.position.set(gx + size * (0.5 - 185 / 768), gy + size * (175 / 768 - 0.5), -1);
    const fs = half * 1.3, fx = Math.min(-0.3 * wide, fs * 0.61 - wide), fy = -half * 0.38 + bob * 0.7, // the sleeve runs off the left edge of any screen
      lean = -0.52 + (out ? Math.sin(this.time * 31) * 0.03 : -this.handKick * 0.06) + Math.sin(this.time * 1.4 + 1) * 0.006;
    this.firki.scale.setScalar(fs); this.firki.position.set(fx, fy, -1);
    this.firki.rotation.z = lean; // the reel leans in towards the other hand
    const up = !mine || mine.down ? 0 : 1;
    this.hands.position.y = (this.intro < 1 ? (this.intro - 1) * 0.9 : 0) - (1 - up) * 0.12;
    // The line slides from the fist into the open palm and back; it does not jump.
    const spot = ([px, py]: readonly [number, number]) => V(gx + (size * (px - 185)) / 768, gy - (size * (py - 175)) / 768 + this.hands.position.y, -1);
    this.lineAt.lerp(this.gripTo.set(line[0], line[1]), 1 - Math.exp(-dt * 22)); this.tailAt.lerp(this.gripTo.set(tail[0], tail[1]), 1 - Math.exp(-dt * 22));
    const grip = spot([this.lineAt.x, this.lineAt.y]).applyMatrix4(this.camera.matrixWorld), heel = spot([this.tailAt.x, this.tailAt.y]).applyMatrix4(this.camera.matrixWorld);
    const spool = V(fx + fs * (0.245 * Math.cos(lean) - 0.111 * Math.sin(lean)), fy + fs * (0.245 * Math.sin(lean) + 0.111 * Math.cos(lean)) + this.hands.position.y, -1).applyMatrix4(this.camera.matrixWorld);
    // From the reel to the heel of the hand. A closed fist hides the rest; over an open palm the line can be seen running.
    this.slackLine.lay((s, o) => {
      const open = pose === 'release', k = open ? Math.min(1, s / 0.8) : s;
      o.lerpVectors(spool, heel, k); o.y -= Math.sin(Math.PI * k) * (out ? 0.018 + Math.sin(this.time * 40 + k * 9) * 0.003 : 0.09 + this.handKick * 0.07 + (mine?.pull ? 0.05 : 0));
      if (open && s > 0.8) o.lerpVectors(heel, grip, (s - 0.8) / 0.2);
    });
    if (mine) { this.dye.value.set(manjhaById(mine.manjhaId).color); this.slackLine.material.uniforms.color.value.copy(this.dye.value); }
    return grip;
  }

  /** On a long line a kite would shrink to a dot: from 80 m on it keeps the size it has there. */
  private near(p: THREE.Vector3) { return Math.max(1, p.distanceTo(this.camera.position) / 80); }

  private moveLoose(v: View, me: string, k: number, dt: number) {
    const alive = new Set(v.loose.map((l) => l.id));
    for (const l of v.loose) {
      let m = this.loose.get(l.id);
      if (!m) {
        const face = this.factory.mesh(l.design, null), line = new Thread(14, { color: '#f4e9dc', minPx: 1, maxPx: 2, opacity: 0.8 }), pos = V(l.x, l.y, l.z);
        const ring = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.ringMap, transparent: true, depthTest: false, sizeAttenuation: false, toneMapped: false, fog: false }));
        ring.renderOrder = 6;
        face.position.copy(pos);
        face.material.uniforms.power.value = 1;
        this.loose.set(l.id, (m = { face, line, ring, pos, t: l.t, colours: [], age: 0, size: face.scale.x, trail: Array.from({ length: 14 }, () => pos.clone()) }));
        this.scene.add(face, line, ring);
      }
      m.pos.lerp(V(l.x, l.y, l.z), k);
      m.face.position.copy(m.pos); m.face.scale.setScalar(m.size * this.near(m.pos)); m.ring.position.copy(m.pos);
      m.t = l.t; m.colours = [l.design.a, l.design.b];
      // The ring closes and turns green as our line comes near: a little more, and it is ours.
      const own = this.kites.get(me), eye = this.camera.position, gap = own?.line.visible ? nearest(m.pos.clone().sub(eye), own.grip.clone().sub(eye), own.knot.clone().sub(eye))[1] : 9, close = Math.max(0, 1 - gap / 0.16);
      m.ring.scale.setScalar(0.085 - close * 0.02 + Math.sin(this.time * (6 + close * 10)) * 0.006); m.ring.material.rotation = this.time * (0.9 + close * 3); m.ring.material.color.set('#ffffff').lerp(this.green, close);
      // It comes down like a leaf: it slides to one side with that wing low, stops, and slides back.
      m.face.rotation.set(-0.75 + Math.cos(l.t * 3.8) * 0.35, Math.sin(l.t * 1.9) * 0.75, Math.sin(l.t * 1.9 + 0.6) * 0.9 + l.t * 0.5);
      m.trail[0].copy(m.pos);
      for (let i = 1; i < m.trail.length; i++) {
        const q = m.trail[i]; q.y -= dt * 2.2; q.x -= (v.wind.x * 1.5 * Math.cos(l.out) + 1.2 * Math.sin(l.out)) * dt; q.z += (1.2 * Math.cos(l.out) - v.wind.x * 1.5 * Math.sin(l.out)) * dt;
        const d = q.distanceTo(m.trail[i - 1]);
        if (d > 0.62) q.lerp(m.trail[i - 1], 1 - 0.62 / d);
      }
      const trail = m.trail;
      m.line.lay((s, o) => o.copy(trail[Math.min(13, Math.round(s * 13))]));
    }
    for (const [id, m] of this.loose) if (!alive.has(id)) {
      this.loose.delete(id);
      if (m.t < 29.5 && m.pos.y > -3.5) this.catches.push(m); else this.drop(m.face, m.line, m.ring);
    }
  }

  /** A caught kite: it snaps to the line that touched it, runs down it round and round, and bursts into bits of paper in the hand. */
  private moveCatches(v: View, me: string, dt: number) {
    const eye = this.camera.position, off = (p: THREE.Vector3) => p.clone().sub(eye);
    this.catches = this.catches.filter((c) => {
      c.age += dt;
      if (!c.by) { // who has just taken one, and whose line is nearest? The news can come a moment later than the kite goes.
        let best = 9;
        for (const f of v.flyers) {
          const o = this.kites.get(f.id);
          if (!o || !o.line.visible || this.time - o.took > 0.9) continue;
          const [at, gap] = nearest(off(c.pos), off(o.grip), off(o.knot));
          if (gap < best) { best = gap; c.by = f.id; c.s = Math.max(0.12, at); }
        }
        if (c.by) { this.kites.get(c.by)!.took = -9; c.age = 0; c.from = c.pos.clone(); this.burst(c.pos, c.colours, 16); }
        else if (c.age > 0.6) { this.drop(c.face, c.line, c.ring); return false; }
        else return true;
      }
      const o = this.kites.get(c.by), mine = c.by === me, last = mine ? 1.35 : 1.1, u = Math.min(1, c.age / last);
      if (!o || !o.line.visible || u >= 1) { this.burst(c.pos, c.colours, mine ? 46 : 20); this.drop(c.face, c.line, c.ring); return false; }
      const grab = 1 - (1 - Math.min(1, c.age / 0.16)) ** 3, w = Math.max(0, (u - 0.16) / 0.84), run = w * w * (3 - 2 * w), s = c.s! * (1 - run) + 0.005, on = this.point.lerpVectors(o.grip, o.knot, s).addScaledVector(o.belly, 4 * s * (1 - s));
      const far = on.distanceTo(eye), wide = Math.min(0.7, far * 0.02) * grab * (1 - run), turn = c.age * 15;
      on.addScaledVector(this.side.setFromMatrixColumn(this.camera.matrixWorld, 0), Math.cos(turn) * wide).addScaledVector(this.side.setFromMatrixColumn(this.camera.matrixWorld, 1), Math.sin(turn) * wide);
      c.pos.lerpVectors(c.from!, on, grab);
      // Into our own hand it shrinks as it comes, or it would fill the view.
      const size = c.size * this.near(c.pos) * (1 + 0.35 * Math.sin(Math.min(1, c.age / 0.3) * Math.PI)), fit = Math.min(size, 0.12 * Math.max(0.6, c.pos.distanceTo(eye)));
      c.face.position.copy(c.pos); c.face.scale.setScalar(fit); c.face.quaternion.copy(this.camera.quaternion); c.face.rotateZ(turn * 0.7); c.face.rotateY(Math.sin(turn) * 0.7);
      c.ring.position.copy(c.pos); c.ring.scale.setScalar(0.07 + c.age * 0.5); c.ring.material.color.copy(this.green); c.ring.material.opacity = Math.max(0, 1 - c.age * 3.2);
      c.trail[0].copy(c.pos);
      const link = Math.min(0.62, 0.012 * c.pos.distanceTo(eye) + 0.03);
      for (let i = 1; i < c.trail.length; i++) { const q = c.trail[i], d = q.distanceTo(c.trail[i - 1]); if (d > link) q.lerp(c.trail[i - 1], 1 - link / d); }
      c.line.lay((q, out) => out.copy(c.trail[Math.min(13, Math.round(q * 13))]));
      return true;
    });
  }
  private catches: LooseObj[] = [];
  private green = new THREE.Color('#7dff9b');
  private point = new THREE.Vector3();
  private side = new THREE.Vector3();

  /** Bits of kite paper in the air. They keep one size on screen, near or far. */
  private bits?: { points: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>; list: { v: THREE.Vector3; life: number }[]; next: number };
  private burst(at: THREE.Vector3, colours: string[], count: number) {
    if (!this.bits) {
      const n = 120, g = new THREE.BufferGeometry();
      for (const name of ['position', 'color']) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(n * 3).fill(name === 'color' ? 1 : -500), 3).setUsage(THREE.DynamicDrawUsage));
      const points = new THREE.Points(g, new THREE.PointsMaterial({ size: 5, sizeAttenuation: false, vertexColors: true, depthTest: false, transparent: true, toneMapped: false, fog: false }));
      points.frustumCulled = false; points.renderOrder = 12;
      this.bits = { points, list: Array.from({ length: n }, () => ({ v: V(), life: 0 })), next: 0 };
      this.scene.add(points);
    }
    const { points, list } = this.bits, pos = points.geometry.getAttribute('position'), col = points.geometry.getAttribute('color'), far = at.distanceTo(this.camera.position), tint = new THREE.Color();
    points.material.size = 5 * this.renderer.getPixelRatio();
    for (let i = 0; i < count; i++) {
      const k = this.bits.next = (this.bits.next + 1) % list.length;
      list[k].life = 0.7 + Math.random() * 0.7; list[k].v.set(Math.random() - 0.5, Math.random() - 0.25, Math.random() - 0.5).normalize().multiplyScalar(far * (0.12 + Math.random() * 0.4));
      pos.setXYZ(k, at.x, at.y, at.z); tint.set(colours[i % 3 ? i % 2 : 0] ?? '#ffd23f'); col.setXYZ(k, tint.r, tint.g, tint.b);
    }
    col.needsUpdate = true;
  }
  private moveBits(dt: number) {
    if (!this.bits) return;
    const { points, list } = this.bits, pos = points.geometry.getAttribute('position');
    points.visible = false;
    list.forEach((b, i) => {
      if (b.life <= 0) return;
      points.visible = true; b.life -= dt;
      const reach = b.v.length(); b.v.multiplyScalar(Math.exp(-dt * 2.4)); b.v.y -= dt * reach * 0.9; // light paper: soon slow, then it sinks
      if (b.life <= 0) pos.setXYZ(i, 0, -500, 0);
      else pos.setXYZ(i, pos.getX(i) + (b.v.x + Math.sin(this.time * 9 + i) * reach * 0.25) * dt, pos.getY(i) + b.v.y * dt, pos.getZ(i) + b.v.z * dt);
    });
    pos.needsUpdate = true;
  }

  private moveSparks(v: View, dt: number) {
    const sp = this.sparks.geometry.getAttribute('position') as THREE.BufferAttribute;
    let fresh = this.hooks.length ? 1 : 0;
    const size = (this.sparks.material as THREE.PointsMaterial);
    this.spark.forEach((s, i) => {
      if (s.life > 0) { s.life -= dt; s.v.y -= 16 * size.size * dt; s.p.addScaledVector(s.v, dt); }
      else if (fresh && Math.random() < 0.6) { fresh--; const c = this.hooks[i % this.hooks.length], far = Math.min(1, c.distanceTo(this.camera.position) / 45); size.size = Math.max(0.05, 0.2 * far); s.p.copy(c); s.v.set(Math.random() - 0.5, Math.random() - 0.2, Math.random() - 0.5).multiplyScalar(13 * far); s.life = 0.1 + Math.random() * 0.22; }
      else s.p.y = -500;
      sp.setXYZ(i, s.p.x, s.p.y, s.p.z);
    });
    sp.needsUpdate = true;
  }

  /** The flag shows the wind that is on its way. */
  private moveFlag(v: View) {
    const fp = this.flag.geometry.getAttribute('position'), s = v.flag.s, limp = Math.max(0, 1.25 - s), hang = Math.min(1, Math.max(0, (0.75 - s) / 0.5)), out = 1 - hang * 0.7, dir = Math.atan2(0.45, v.flag.x || 0.2);
    for (let i = 0; i < fp.count; i++) {
      const u = (i % 23) / 22, w = Math.floor(i / 23) / 8 - 0.5;
      const wave = Math.sin(this.time * (4 + s * 5) - u * 7 + w) * 0.13 * u * out + Math.sin(this.time * (9 + s * 6) - u * 13) * 0.04 * u * out; // with no wind the cloth folds and hangs
      fp.setXYZ(i, 4.35 + Math.cos(dir) * u * 1.25 * (1 - limp * 0.4) * out + wave * Math.sin(dir), 3.95 - w * 0.8 * (1 - u * 0.12) - u * u * limp * 0.95 - u * hang * 0.5 + wave * 0.25, -4.35 - Math.sin(dir) * u * 1.1 * out + wave);
    }
    fp.needsUpdate = true;
    this.flag.geometry.computeVertexNormals();
  }

  private m4 = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private moveSkyLife(dt: number) {
    (this.birds.material as THREE.ShaderMaterial).uniforms.time.value += dt;
    this.birdPath.forEach((b, i) => {
      const a = this.time * b.s + b.p, x = Math.sin(b.way) * b.far + Math.cos(a) * b.r, z = -Math.cos(b.way) * b.far + Math.sin(a) * b.r;
      this.q.copy(this.camera.quaternion).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), Math.sin(a) * 0.5));
      this.birds.setMatrixAt(i, this.m4.compose(V(x, b.h + Math.sin(a * 2.3) * 3, z), this.q, V(2.4, 2.4, 2.4)));
    });
    this.birds.instanceMatrix.needsUpdate = true;
    if (!this.lanterns) return;
    const { mesh, halo, at } = this.lanterns, hp = halo.geometry.getAttribute('position') as THREE.BufferAttribute, one = V(1, 1, 1);
    at.forEach((s, i) => { for (let j = 0; j < 7; j++) {
      const n = i * 7 + j, h = 14 + j * 4.2, sway = Math.sin(this.time * 0.5 + s.phase + j * 0.4) * (1 + j * 0.5);
      const p = V(s.x + sway + j * 1.4, h + Math.sin(this.time * 0.8 + s.phase + j) * 0.5, s.z - j * 2.6);
      mesh.setMatrixAt(n, this.m4.compose(p, this.q.setFromAxisAngle(V(0, 0, 1), Math.sin(this.time * 1.7 + n) * 0.16), one));
      hp.setXYZ(n, p.x, p.y, p.z);
    } });
    mesh.instanceMatrix.needsUpdate = hp.needsUpdate = true;
  }

  /** Every picture in use, for sending to the graphics card and for throwing away. */
  private textures() {
    const all = new Set<THREE.Texture>([this.dot, this.ringMap, ...Object.values(this.handMaps)]);
    this.scene.traverse((o) => this.texturesOf(o, all));
    return all;
  }
  private texturesOf(o: THREE.Object3D, into: Set<THREE.Texture>) {
    for (const m of [(o as THREE.Mesh).material ?? []].flat() as (THREE.MeshStandardMaterial & { uniforms?: Record<string, THREE.IUniform> })[])
      for (const x of [...Object.values(m), ...Object.values(m.uniforms ?? {}).map((u) => u.value)]) if ((x as THREE.Texture)?.isTexture) into.add(x as THREE.Texture);
  }

  dispose() { this.disposed = true; loads.onProgress = late.arrived = () => {}; if (!this.working) this.clear(); }

  private clear() {
    this.canvas.removeEventListener('webglcontextrestored', this.restore);
    const textures = this.textures();
    this.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      mesh.geometry?.dispose();
      for (const m of [mesh.material ?? []].flat()) m.dispose();
      if (o instanceof THREE.InstancedMesh) o.dispose();
      if (o instanceof THREE.Light) o.dispose();
    });
    textures.forEach((t) => t.dispose());
    this.factory?.dispose(); this.sky?.dispose(); this.back?.dispose();
    this.scene.clear();
    this.renderer.dispose();
  }
}
