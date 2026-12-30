// The 3D world: sky, city, terraces, neighbours, kites and lines. All geometry is built in code.
import * as THREE from 'three';
import type { Sky, Terrace } from './data';
import { manjhaById, kiteById, type Design } from './data';
import { HAND_Y, mulberry, type KiteView, type View } from './sim';
import { paintKite } from './textures';

const SKIES: Record<Sky, { top: string; low: string; sun: string; sunPos: [number, number, number]; light: number; ambient: number; fog: string }> = {
  dawn: { top: '#5b7fd1', low: '#ffc9a3', sun: '#ffd2a0', sunPos: [-0.7, 0.18, -0.7], light: 1.6, ambient: 1.2, fog: '#e8b9a8' },
  day: { top: '#2f7fe0', low: '#cfeaff', sun: '#fff6d8', sunPos: [0.5, 0.65, -0.5], light: 2.2, ambient: 1.4, fog: '#c4ddf0' },
  noon: { top: '#1d6fd8', low: '#a9d8ff', sun: '#ffffff', sunPos: [0.15, 0.9, -0.3], light: 2.5, ambient: 1.4, fog: '#bcd9ee' },
  dusk: { top: '#3b3a86', low: '#ff9b6a', sun: '#ffb25c', sunPos: [0.65, 0.12, -0.75], light: 1.5, ambient: 1, fog: '#c98080' },
  night: { top: '#050b24', low: '#2b2c5e', sun: '#dfe6ff', sunPos: [-0.4, 0.5, -0.7], light: 0.7, ambient: 0.9, fog: '#1c2047' },
};

type KiteObj = { group: THREE.Group; face: THREE.Mesh; line: THREE.Line; tail: THREE.Line; key: string; pos: THREE.Vector3; heading: number; seen: boolean; trail: THREE.Vector3[] };
type Person = { group: THREE.Group; label: THREE.Sprite; seen: boolean };

/** Painted art from public/art. Each surface keeps its drawn look until (and unless) the picture loads. */
const loader = new THREE.TextureLoader();
function art(name: string, apply: (t: THREE.Texture) => void, repeat?: [number, number]) {
  loader.load(`/art/${name}.webp`, (t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
    apply(t);
  });
}
const paint = (m: THREE.MeshLambertMaterial | THREE.SpriteMaterial, color = '#ffffff') => (t: THREE.Texture) => { m.map = t; m.color.set(color); m.needsUpdate = true; };

const mat = (color: string, extra: THREE.MeshLambertMaterialParameters = {}) => new THREE.MeshLambertMaterial({ color, ...extra });
const box = (w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0) => {
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  b.position.set(x, y, z);
  return b;
};
const lineObj = (points: number, color: string, opacity = 1) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(points * 3), 3));
  const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity }));
  l.frustumCulled = false;
  return l;
};
const setPoints = (l: THREE.Line, at: (i: number, n: number) => THREE.Vector3) => {
  const a = l.geometry.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < a.count; i++) { const p = at(i, a.count); a.setXYZ(i, p.x, p.y, p.z); }
  a.needsUpdate = true;
};

function textSprite(text: string, scale = 1) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d')!;
  g.font = 'bold 34px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 6; g.strokeStyle = 'rgba(20,10,30,.75)'; g.strokeText(text, 128, 32, 250);
  g.fillStyle = '#fff'; g.fillText(text, 128, 32, 250);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.scale.set(4 * scale, scale, 1);
  return s;
}

function facade(wall: string, night: boolean, rand: () => number) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = wall; g.fillRect(0, 0, 128, 128);
  for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) {
    g.fillStyle = '#ffffffaa'; g.fillRect(x * 32 + 7, y * 32 + 6, 18, 22);
    g.fillStyle = night && rand() < 0.45 ? '#ffd36b' : rand() < 0.5 ? '#2c4a63' : '#3d2b24';
    g.fillRect(x * 32 + 9, y * 32 + 8, 14, 18);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makePerson(shirt: string) {
  const p = new THREE.Group();
  const skin = mat('#b97a56');
  p.add(box(0.18, 0.8, 0.2, mat('#2f3542'), -0.13, 0.4), box(0.18, 0.8, 0.2, mat('#2f3542'), 0.13, 0.4));
  p.add(box(0.56, 0.7, 0.3, mat(shirt), 0, 1.15));
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10), skin);
  head.position.y = 1.72;
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat('#1c1410'));
  hair.position.y = 1.75;
  p.add(head, hair);
  for (const side of [-1, 1]) { // arms reach forward to the line
    const arm = box(0.12, 0.62, 0.12, mat(shirt), side * 0.3, 1.33, -0.2);
    arm.rotation.x = Math.PI / 2.6; arm.rotation.z = -side * 0.35;
    p.add(arm);
  }
  return p;
}

export class Scene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(66, 1, 0.1, 2000);
  private kites = new Map<string, KiteObj>();
  private loose = new Map<number, THREE.Mesh>();
  private people = new Map<string, Person>();
  private flag!: THREE.Mesh;
  private birds: THREE.Group[] = [];
  private spool = new THREE.Group();
  private sparks: THREE.Points;
  private look = new THREE.Vector3(0, 14, -40);
  private textures = new Map<string, THREE.CanvasTexture>();
  private marker = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.95, 3), new THREE.MeshBasicMaterial({ color: '#ffffff', depthTest: false, transparent: true, opacity: 0.9 }));
  private time = 0;
  private clouds: THREE.SpriteMaterial[] = [];

  constructor(private canvas: HTMLCanvasElement, private terrace: Terrace) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.build();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(60 * 3), 3));
    const dot = document.createElement('canvas');
    dot.width = dot.height = 32;
    const d2 = dot.getContext('2d')!, glow = d2.createRadialGradient(16, 16, 0, 16, 16, 16);
    glow.addColorStop(0, '#fff'); glow.addColorStop(1, 'rgba(255,255,255,0)');
    d2.fillStyle = glow; d2.fillRect(0, 0, 32, 32);
    this.sparks = new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffd76a', size: 0.45, map: new THREE.CanvasTexture(dot), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.sparks.frustumCulled = false;
    this.marker.renderOrder = 2;
    this.scene.add(this.sparks, this.marker);
    this.resize();
  }

  private build() {
    const t = this.terrace, sky = SKIES[t.sky], rand = mulberry(t.id * 977 + 5), night = t.sky === 'night';
    this.scene.fog = new THREE.Fog(sky.fog, 90, 520);
    const sunDir = new THREE.Vector3(...sky.sunPos).normalize();
    this.scene.add(new THREE.Mesh(
      new THREE.SphereGeometry(900, 32, 20),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, fog: false,
        uniforms: { top: { value: new THREE.Color(sky.top) }, low: { value: new THREE.Color(sky.low) }, sun: { value: new THREE.Color(sky.sun) }, dir: { value: sunDir } },
        vertexShader: 'varying vec3 v; void main(){ v = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: `uniform vec3 top, low, sun, dir; varying vec3 v;
          void main(){ float h = clamp(v.y, 0.0, 1.0); vec3 c = mix(low, top, pow(h, 0.55));
          float d = max(dot(normalize(v), dir), 0.0); c += sun * (smoothstep(0.9993, 0.9996, d) + pow(d, 24.0) * 0.28);
          gl_FragColor = vec4(c, 1.0); #include <colorspace_fragment>
          }`.replace('#include <colorspace_fragment>', '\n#include <colorspace_fragment>\n'),
      }),
    ));
    const light = new THREE.DirectionalLight(sky.sun, sky.light);
    light.position.copy(sunDir).multiplyScalar(100);
    this.scene.add(light, new THREE.HemisphereLight(sky.top, '#8a6a55', sky.ambient));

    // Soft clouds, or stars at night.
    if (night) {
      const pos = new Float32Array(900);
      for (let i = 0; i < 300; i++) { const a = rand() * 7, e = 0.1 + rand() * 1.3; pos.set([Math.cos(e) * Math.sin(a) * 800, Math.sin(e) * 800, Math.cos(e) * Math.cos(a) * 800], i * 3); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      this.scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: '#fff', size: 1.6, sizeAttenuation: false, fog: false })));
    } else {
      const c = document.createElement('canvas'); c.width = 256; c.height = 128;
      const g = c.getContext('2d')!;
      for (let i = 0; i < 26; i++) {
        const x = 50 + rand() * 156, y = 55 + rand() * 30, r = 18 + rand() * 26;
        const grad = g.createRadialGradient(x, y, 0, x, y, r);
        grad.addColorStop(0, 'rgba(255,255,255,.5)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = grad; g.fillRect(0, 0, 256, 128);
      }
      const tex = new THREE.CanvasTexture(c);
      for (let i = 0; i < 16; i++) {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.75, fog: false, depthWrite: false }));
        s.position.set((rand() - 0.5) * 900, 80 + rand() * 220, -350 - rand() * 250);
        s.scale.set(140 + rand() * 120, 60 + rand() * 40, 1);
        this.scene.add(s);
        if (i === 0) art('clouds', (t) => this.clouds.forEach((m) => paint(m)(t)));
        this.clouds.push(s.material);
      }
    }

    // A painted skyline far behind the built rooftops, mirrored so it has no seam.
    const skyline = new THREE.Mesh(
      new THREE.CylinderGeometry(420, 420, 165, 64, 1, true),
      new THREE.MeshBasicMaterial({ side: THREE.BackSide, transparent: true, alphaTest: 0.02, depthWrite: false, fog: false }),
    );
    skyline.position.y = -16 + 165 / 2;
    skyline.visible = false;
    this.scene.add(skyline);
    art(`skyline-${t.sky}`, (tex) => {
      tex.wrapS = THREE.MirroredRepeatWrapping; tex.repeat.set(4, 1);
      skyline.material.map = tex; skyline.material.needsUpdate = true; skyline.visible = true;
    });

    // Streets far below and the city of rooftops around.
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(2000, 2000), mat('#8c7866'));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -16;
    this.scene.add(ground);
    const walls = t.walls.map((w) => mat('#ffffff', { map: facade(w, night, rand), emissive: night ? '#332200' : '#000000' }));
    if (!night) walls.forEach((m, i) => art(`facade-${(i % 4) + 1}`, paint(m, new THREE.Color(t.walls[i]).lerp(new THREE.Color('#ffffff'), 0.65).getStyle())));
    const roofs = t.walls.map((w) => mat(new THREE.Color(w).multiplyScalar(0.8).getStyle()));
    const tank = mat('#22252b'), dome = mat('#f3e9d2'), wood = mat('#6b4a2f');
    for (let i = 0; i < 260; i++) {
      const w = 6 + rand() * 9, d = 6 + rand() * 9, h = 7 + rand() * 9;
      const x = (rand() - 0.5) * 300, z = -18 - Math.pow(rand(), 1.3) * 260;
      const k = Math.floor(rand() * walls.length);
      const top = -16 + h;
      this.scene.add(box(w, h, d, walls[k], x, -16 + h / 2, z), box(w + 0.4, 0.5, d + 0.4, roofs[k], x, top + 0.25, z));
      const extra = rand();
      if (t.water && extra < 0.35) {
        const tk = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1.8, 10), tank);
        tk.position.set(x + w / 4, top + 1.4, z); this.scene.add(tk);
      } else if (t.domes && extra > 0.82) {
        const dm = new THREE.Mesh(new THREE.SphereGeometry(Math.min(w, d) / 3, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), dome);
        dm.position.set(x, top + 0.5, z); this.scene.add(dm);
      } else if (extra > 0.6) this.scene.add(box(0.12, 3, 0.12, wood, x - w / 4, top + 1.5, z), box(2.4, 0.08, 0.08, wood, x - w / 4, top + 2.6, z));
      if (rand() < 0.12) { // distant kites of other families
        const far = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.4), new THREE.MeshBasicMaterial({ color: new THREE.Color().setHSL(rand(), 0.8, 0.55), side: THREE.DoubleSide }));
        far.rotation.z = Math.PI / 4; far.position.set(x + (rand() - 0.5) * 20, 15 + rand() * 55, z - 60);
        this.scene.add(far);
      }
    }
    if (t.hills) for (let i = 0; i < 9; i++) {
      const hill = new THREE.Mesh(new THREE.ConeGeometry(70 + rand() * 60, 50 + rand() * 70, 7), mat('#5d7a68'));
      hill.position.set((i - 4) * 110 + rand() * 40, 0, -430 - rand() * 60);
      this.scene.add(hill);
    }

    // Our terrace: floor, parapet with coloured posts, flag, and the line spool in hand.
    const floor = mat('#c9795a'), wall = mat('#efe1cc'), cap = mat('#b4553d');
    art('floor', paint(floor), [28, 3]);
    art('plaster', paint(wall), [24, 1]);
    this.scene.add(box(84, 16, 9, wall, 0, -8.1, 2.5), box(84, 0.2, 9, floor, 0, 0, 2.5));
    this.scene.add(box(84, 0.85, 0.35, wall, 0, 0.45, -2), box(84, 0.14, 0.5, cap, 0, 0.95, -2));
    for (let x = -40; x <= 40; x += 4) this.scene.add(box(0.45, 1.2, 0.45, cap, x, 0.6, -2));
    this.scene.add(box(0.1, 4.2, 0.1, wood));
    this.scene.children.at(-1)!.position.set(3.4, 2.1, -1.8);
    this.flag = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.7, 10, 1), mat('#ff7b00', { side: THREE.DoubleSide }));
    this.scene.add(this.flag);

    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.32, 16), mat('#e83e8c'));
    drum.rotation.z = Math.PI / 2;
    for (const side of [-1, 1]) {
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.035, 16), wood);
      rim.rotation.z = Math.PI / 2; rim.position.x = side * 0.18; this.spool.add(rim);
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.22, 8), wood);
      grip.rotation.z = Math.PI / 2; grip.position.x = side * 0.3; this.spool.add(grip);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), mat('#b97a56'));
      hand.position.x = side * 0.34; hand.scale.set(1, 0.8, 1.2); this.spool.add(hand);
    }
    this.spool.add(drum);
    this.spool.scale.setScalar(0.55);
    this.scene.add(this.spool);

    for (let i = 0; i < (night ? 0 : 14); i++) {
      const bird = new THREE.Group();
      const m = mat('#2a2633');
      const l = box(0.7, 0.06, 0.2, m, -0.33), r = box(0.7, 0.06, 0.2, m, 0.33);
      bird.add(l, r);
      bird.userData = { r: 30 + rand() * 90, h: 25 + rand() * 40, p: rand() * 7, s: 0.08 + rand() * 0.1 };
      this.birds.push(bird); this.scene.add(bird);
    }
  }

  private texture(design: Design) {
    const key = JSON.stringify(design);
    let t = this.textures.get(key);
    if (!t) {
      const made: THREE.CanvasTexture = new THREE.CanvasTexture(paintKite(design, 256, () => (made.needsUpdate = true)));
      made.colorSpace = THREE.SRGBColorSpace;
      this.textures.set(key, (t = made));
    }
    return t;
  }

  private kiteMesh(design: Design, size: number) {
    // A bowed diamond, so it catches the light like paper on bamboo.
    const g = new THREE.PlaneGeometry(1, 1, 8, 8);
    const pos = g.getAttribute('position'), uv = g.getAttribute('uv');
    for (let i = 0; i < pos.count; i++) {
      const u = uv.getX(i) - 0.5, v = uv.getY(i) - 0.5;
      const x = (u + v) * 0.5, y = (v - u) * 0.5; // turn the square into a diamond
      pos.setXYZ(i, x * 2, y > 0 ? y * 1.45 : y * 2.3, -x * x * 0.9); // short nose, long foot, wide wings
      uv.setXY(i, x + 0.5, y + 0.5);
    }
    g.computeVertexNormals();
    const face = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: this.texture(design), side: THREE.DoubleSide, alphaTest: 0.5 }));
    face.scale.setScalar(size);
    return face;
  }

  private newKite(f: KiteView, mine: boolean): KiteObj {
    const group = new THREE.Group();
    const size = 1.75 * kiteById(f.kiteId).size;
    const face = this.kiteMesh(f.design, size);
    const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.7, 4), new THREE.MeshBasicMaterial({ color: f.design.b }));
    tassel.position.y = -size * 1.2;
    tassel.rotation.z = Math.PI;
    group.add(face, tassel);
    const color = manjhaById(f.manjhaId).color;
    const line = lineObj(24, color, mine ? 0.95 : 0.6);
    const tail = lineObj(14, f.design.a);
    this.scene.add(group, line, tail);
    const pos = new THREE.Vector3(f.x, f.y, f.z);
    return { group, face, line, tail, key: JSON.stringify([f.design, f.kiteId, f.manjhaId, mine]), pos, heading: f.heading, seen: true, trail: Array.from({ length: 14 }, () => pos.clone()) };
  }

  private drop(o: THREE.Object3D) {
    this.scene.remove(o);
    o.traverse((c) => {
      const m = c as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material | undefined)?.dispose();
    });
  }

  resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.fov = w < h ? 84 : 66;
    this.camera.updateProjectionMatrix();
  }

  render(v: View, me: string, dt: number) {
    this.time += dt;
    const k = 1 - Math.exp(-dt * 14); // smooth between simulation frames
    const mine = v.flyers.find((f) => f.id === me);
    const myX = mine?.hx ?? 0;

    for (const o of this.kites.values()) o.seen = false;
    for (const p of this.people.values()) p.seen = false;
    for (const f of v.flyers) {
      const isMe = f.id === me;
      let person = this.people.get(f.id);
      if (!person && !isMe) {
        const group = makePerson(f.design.a);
        const label = textSprite(f.name, 0.32);
        label.position.y = 2.4;
        group.add(label);
        this.scene.add(group);
        this.people.set(f.id, (person = { group, label, seen: true }));
      }
      if (person) { person.seen = true; person.group.position.set(f.hx, 0.1, 0); person.group.visible = !isMe; }

      let o = this.kites.get(f.id);
      const key = JSON.stringify([f.design, f.kiteId, f.manjhaId, isMe]);
      if (o && o.key !== key) { [o.group, o.line, o.tail].forEach((x) => this.drop(x)); o = undefined; }
      if (!o) this.kites.set(f.id, (o = this.newKite(f, isMe)));
      o.seen = true;
      o.group.visible = o.line.visible = o.tail.visible = !f.down;
      const target = new THREE.Vector3(f.x, f.y, f.z);
      if (o.pos.distanceTo(target) > 25) { o.pos.copy(target); o.trail.forEach((p) => p.copy(target)); }
      o.pos.lerp(target, k);
      o.heading += Math.atan2(Math.sin(f.heading - o.heading), Math.cos(f.heading - o.heading)) * k;
      o.group.position.copy(o.pos);
      o.group.lookAt(isMe ? this.camera.position : new THREE.Vector3(myX, 1.7, 3));
      o.group.rotateZ(-o.heading + Math.PI * 0); // nose points where a tug will send it
      o.face.rotation.y = Math.sin(this.time * 9 + o.pos.x) * 0.12;

      const hand = new THREE.Vector3(f.hx, HAND_Y, isMe ? 0.6 : -0.6);
      const len = hand.distanceTo(o.pos);
      const slack = f.dheel ? 0.09 : f.power > 0.4 ? 0.012 : 0.045;
      const wind = v.wind.x * 0.02;
      setPoints(o.line, (i, n) => {
        const s = i / (n - 1), p = hand.clone().lerp(o!.pos, s);
        const bow = Math.sin(Math.PI * s);
        p.y -= bow * len * slack; p.x += bow * len * wind;
        return p;
      });
      const nose = new THREE.Vector3(0, -2.6, 0).applyQuaternion(o.group.quaternion).add(o.pos);
      o.trail[0].copy(nose);
      for (let i = 1; i < o.trail.length; i++) {
        o.trail[i].y -= dt * 1.5; o.trail[i].z -= v.wind.s * dt * 2; o.trail[i].x += v.wind.x * dt * 2;
        const d = o.trail[i].distanceTo(o.trail[i - 1]);
        if (d > 0.28) o.trail[i].lerp(o.trail[i - 1], 1 - 0.28 / d);
      }
      setPoints(o.tail, (i) => o!.trail[i]);
    }
    for (const [id, o] of this.kites) if (!o.seen) { [o.group, o.line, o.tail].forEach((x) => this.drop(x)); this.kites.delete(id); }
    for (const [id, p] of this.people) if (!p.seen) { this.drop(p.group); this.people.delete(id); }

    const alive = new Set(v.loose.map((l) => l.id));
    for (const l of v.loose) {
      let m = this.loose.get(l.id);
      if (!m) { m = this.kiteMesh(l.design, 1.7); m.position.set(l.x, l.y, l.z); this.loose.set(l.id, m); this.scene.add(m); }
      m.position.lerp(new THREE.Vector3(l.x, l.y, l.z), k);
      m.rotation.set(Math.sin(l.t * 3) * 0.8, l.t * 1.7, Math.sin(l.t * 2) * 1.2);
    }
    for (const [id, m] of this.loose) if (!alive.has(id)) { this.drop(m); this.loose.delete(id); }

    const sp = this.sparks.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < sp.count; i++) {
      const c = v.contacts.length ? v.contacts[i % v.contacts.length] : undefined;
      const r = Math.random() ** 2 * 1.2, a = Math.random() * 7;
      sp.setXYZ(i, c ? c.x + Math.cos(a) * r : 0, c ? c.y + Math.sin(a) * r : -100, c ? c.z : 0);
    }
    sp.needsUpdate = true;

    // Camera stands on our roof and turns gently after our kite.
    this.camera.position.set(myX + 0.15, 2.15, 2.6);
    const ko = this.kites.get(me);
    const flying = ko && mine && !mine.down;
    const rise = flying ? Math.atan2(ko.pos.y - 2, Math.hypot(ko.pos.x - myX, ko.pos.z)) : 0.55;
    const pitch = Math.min(0.55, Math.max(0.24, (rise - 0.36) * 0.8));
    const yaw = flying ? Math.atan2(ko.pos.x - myX, -ko.pos.z) * 0.8 : 0;
    const want = new THREE.Vector3(myX + Math.sin(yaw) * 40, 2 + Math.tan(pitch) * 40, -Math.cos(yaw) * 40);
    this.look.lerp(want, 1 - Math.exp(-dt * 2.5));
    this.camera.lookAt(this.look);
    this.marker.visible = !!(ko && mine && !mine.down);
    if (ko) {
      this.marker.quaternion.copy(ko.group.quaternion);
      this.marker.position.set(0, 2.9, 0).applyQuaternion(ko.group.quaternion).add(ko.pos);
    }

    const forward = new THREE.Vector3(0, -0.66, -1.2).applyQuaternion(this.camera.quaternion);
    this.spool.position.copy(this.camera.position).add(forward);
    this.spool.quaternion.copy(this.camera.quaternion);
    this.spool.position.y -= (mine?.power ?? 0) * 0.07;
    this.spool.children.at(-1)!.rotation.x += dt * (mine?.dheel ? 14 : -(mine?.power ?? 0) * 8);

    // The flag shows the wind that is on its way.
    const fp = this.flag.geometry.getAttribute('position');
    const dir = Math.atan2(v.flag.s, v.flag.x * 2);
    for (let i = 0; i < fp.count; i++) {
      const s = (i % 11) / 10, top = i < 11 ? 0.35 : -0.35;
      const wave = Math.sin(this.time * (5 + v.flag.s * 5) - s * 6) * 0.14 * s;
      fp.setXYZ(i, 3.4 + Math.cos(dir) * s * 1.5, 3.85 + top - s * s * Math.max(0, 1.4 - v.flag.s) * 0.8, -1.8 - Math.sin(dir) * s * 1.5 + wave);
    }
    fp.needsUpdate = true;
    this.flag.geometry.computeVertexNormals();
    for (const b of this.birds) {
      const u = b.userData, a = this.time * u.s + u.p;
      b.position.set(Math.cos(a) * u.r, u.h + Math.sin(a * 3) * 2, -90 + Math.sin(a) * u.r * 0.5);
      b.rotation.y = -a;
      const flap = Math.sin(this.time * 7 + u.p) * 0.5;
      b.children[0].rotation.z = flap; b.children[1].rotation.z = -flap;
    }
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    for (const c of [...this.scene.children]) this.drop(c);
    this.textures.forEach((t) => t.dispose());
    this.renderer.dispose();
  }
}
