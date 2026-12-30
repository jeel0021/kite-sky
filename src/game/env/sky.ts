// Sky, sun, haze and the light they give: a photographic sky dome that also lights the town (image-based lighting).
import * as THREE from 'three';
import type { Sky, Style } from '../data';
import { mulberry } from '../sim';
import { loadTexture, NOISE, type Tier } from './materials';

export type Mood = {
  top: string; low: string; haze: string; sun: string; dir: [number, number, number];
  /** strength of the sun, of the sky's light, of a soft fill from behind us, and camera exposure */
  light: number; ambient: number; fill: number; exposure: number;
  /** colour of photographed people, hands and skyline in this light */
  tint: string; fog: number;
};
export const MOODS: Record<Sky, Mood> = {
  dawn: { top: '#7f9ccb', low: '#f3c9ae', haze: '#e6c3b0', sun: '#ffc794', dir: [0.72, 0.3, -0.42], light: 3.6, ambient: 1.05, fill: 0.9, exposure: 1.12, tint: '#ffe3d2', fog: 0.0052 },
  noon: { top: '#4b86c9', low: '#d5e3ea', haze: '#cddbe2', sun: '#fff3dc', dir: [0.42, 0.8, 0.3], light: 4.6, ambient: 1.1, fill: 0.5, exposure: 1.02, tint: '#ffffff', fog: 0.0038 },
  golden: { top: '#6f97bd', low: '#f4d39a', haze: '#efcf9f', sun: '#ffbd6e', dir: [-0.82, 0.34, -0.12], light: 5, ambient: 1.05, fill: 1.0, exposure: 1.12, tint: '#ffe6c2', fog: 0.0046 },
  dusk: { top: '#3f4a86', low: '#f29a72', haze: '#c98a80', sun: '#ff9a62', dir: [0.66, 0.2, -0.62], light: 2.6, ambient: 1.0, fill: 0.8, exposure: 1.1, tint: '#e2b6ae', fog: 0.0052 },
  night: { top: '#0a1230', low: '#2c3157', haze: '#1f2747', sun: '#a9bfff', dir: [-0.45, 0.62, 0.25], light: 1.1, ambient: 1.3, fill: 0.3, exposure: 1.3, tint: '#7f8cc0', fog: 0.0046 },
};
const SKYLINE: Record<Style, string> = { pol: 'far-pol', rajasthan: 'far-rajasthan', mughal: 'far-mughal', himal: 'far-himal', coast: 'far-coast' };

export class SkyDome {
  readonly mood: Mood;
  readonly sunDir: THREE.Vector3;
  readonly sun: THREE.DirectionalLight;
  private dome: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private clouds: { sprite: THREE.Sprite; far: number; way: number; speed: number }[] = [];
  private fill: THREE.DirectionalLight;
  private env?: THREE.WebGLRenderTarget;

  constructor(private scene: THREE.Scene, private renderer: THREE.WebGLRenderer, sky: Sky, style: Style, seed: number, tier: Tier, private alive: () => boolean) {
    const m = (this.mood = MOODS[sky]), night = sky === 'night', rand = mulberry(seed);
    this.sunDir = new THREE.Vector3(...m.dir).normalize();
    scene.fog = new THREE.FogExp2(m.haze, m.fog);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = m.exposure;

    this.dome = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {
        top: { value: new THREE.Color(m.top) }, low: { value: new THREE.Color(m.low) }, haze: { value: new THREE.Color(m.haze) }, sun: { value: new THREE.Color(m.sun) },
        dir: { value: this.sunDir }, map: { value: null }, has: { value: 0 }, shift: { value: 0.25 }, gain: { value: ({ golden: 1.55, dawn: 1.12, dusk: 1.2, noon: 1, night: 1 } as Record<Sky, number>)[sky] }, disc: { value: night ? 0.35 : 1 },
      },
      vertexShader: 'varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 top, low, haze, sun, dir; uniform sampler2D map; uniform float has, shift, disc, gain; varying vec3 v;
        void main(){
          vec3 n = normalize(v); float h = clamp(n.y, 0.0, 1.0);
          vec3 c = mix(low, top, pow(h, 0.55));
          if (has > 0.5) {
            float u = (atan(n.x, -n.z) / 6.2831853 + 0.5 + shift) * 2.0; // twice round; where the picture's two ends meet, its middle is laid over them
            float up = min(asin(h) / 1.45, 0.995), f = fract(u), ends = smoothstep(0.16, 0.02, min(f, 1.0 - f));
            c = mix(texture2D(map, vec2(f, up)).rgb, texture2D(map, vec2(fract(u + 0.5), up)).rgb, ends) * mix(gain, 1.0 + (gain - 1.0) * 0.4, h);
          }
          c = mix(haze, c, smoothstep(-0.02, 0.1, n.y)); // the horizon melts into the town's haze
          float d = max(dot(n, dir), 0.0);
          c += sun * disc * (smoothstep(0.99955, 0.99985, d) * 1.2 + pow(d, 350.0) * 0.45 + pow(d, 18.0) * 0.16);
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    }));
    this.dome.renderOrder = -10;
    scene.add(this.dome);
    loadTexture(`sky-${sky}`, (t) => {
      if (!alive()) return t.dispose();
      t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; // smaller copies would draw a thin line where the turn starts again
      this.dome.material.uniforms.map.value = t; this.dome.material.uniforms.has.value = 1;
    });

    this.sun = new THREE.DirectionalLight(m.sun, m.light);
    this.fill = new THREE.DirectionalLight('#ffe9d2', m.fill); this.face(0);
    scene.add(this.sun, this.sun.target, this.fill);
    scene.environmentIntensity = m.ambient;

    // Two rings of real skyline behind the built town, each paler than the one before.
    const ring = (radius: number, height: number, lift: number, turn: number, fade: number) => {
      const mat = new THREE.ShaderMaterial({
        side: THREE.BackSide, transparent: true, depthWrite: false, fog: false,
        uniforms: { map: { value: null }, haze: { value: new THREE.Color(m.haze) }, tint: { value: new THREE.Color(m.tint) }, fade: { value: fade }, night: { value: night ? 1 : 0 } },
        vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform sampler2D map; uniform vec3 haze, tint; uniform float fade, night; varying vec2 u; ${NOISE}
          void main(){ vec4 c = texture2D(map, u * vec2(5.0, 1.0)); if (c.a < 0.02) discard;
            vec3 rgb = mix(c.rgb * tint * (night > 0.5 ? 0.3 : 1.0), haze, clamp(fade - u.y * 0.25 + smoothstep(0.35, 0.0, u.y) * 0.5, 0.0, 1.0));
            if (night > 0.5) { vec2 g = u * vec2(1500.0, 90.0), f = abs(fract(g) - 0.5); float on = step(0.93, hash2(floor(g))) * step(max(f.x, f.y), 0.3) * step(u.y, 0.42); rgb += vec3(1.0, 0.62, 0.25) * on * 0.7; }
            gl_FragColor = vec4(rgb, c.a);
            #include <colorspace_fragment>
          }`,
      });
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 64, 1, true), mat);
      mesh.position.y = lift + height / 2; mesh.rotation.y = turn; mesh.renderOrder = -8 + (900 - radius) / 100; mesh.visible = false;
      scene.add(mesh);
      loadTexture(SKYLINE[style], (t) => {
        if (!alive()) return t.dispose();
        t.wrapS = THREE.MirroredRepeatWrapping;
        mat.uniforms.map.value = t; mesh.visible = true;
      });
    };
    ring(620, 170, -30, 0.9, 0.66);
    ring(400, 105, -24, 0, 0.3);

    if (night) {
      const n = 500, pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { const a = rand() * 7, e = 0.12 + rand() ** 1.3 * 1.3; pos.set([Math.cos(e) * Math.sin(a) * 850, Math.sin(e) * 850, Math.cos(e) * Math.cos(a) * 850], i * 3); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const stars = new THREE.Points(g, new THREE.PointsMaterial({ color: '#dfe6ff', size: 1.5, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.75, toneMapped: false, depthWrite: false }));
      stars.renderOrder = -9;
      scene.add(stars);
    }
    const cloudy = sky === 'golden' || sky === 'dusk', shapes = [1, 3], each = 5; // these two skies bring their own clouds
    if (!cloudy) for (const s of shapes) loadTexture(`clouds-${s}`, (t) => {
      if (!alive()) return t.dispose();
      for (let i = 0; i < each; i++) {
        const near = i < 2, sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false, toneMapped: false, color: new THREE.Color(m.haze).lerp(new THREE.Color(m.tint), night ? 0.1 : 0.75), opacity: night ? 0.22 : near ? 0.5 : 0.36 }));
        const w = (near ? 260 : 170) * (0.8 + rand() * 0.7);
        sprite.position.y = near ? 230 + rand() * 170 : 130 + rand() * 90;
        sprite.scale.set(w, w * 0.5, 1);
        sprite.renderOrder = near ? -6 : -7;
        scene.add(sprite);
        this.clouds.push({ sprite, far: near ? 540 : 740, way: ((i + (s === 1 ? 0 : 0.5) + rand() * 0.4) / each) * Math.PI * 2, speed: near ? 0.009 : 0.0035 });
      }
    });
  }

  /** Bake the sky (and a warm town floor) into an environment map, so shadows are lit by the real sky colours. */
  lightFromSky() {
    const small = new THREE.Scene(), dome = new THREE.Mesh(this.dome.geometry, this.dome.material);
    const ground = new THREE.Mesh(new THREE.SphereGeometry(800, 24, 12, 0, Math.PI * 2, Math.PI / 2 + 0.02, Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(this.mood.haze).multiply(new THREE.Color('#8a7460')), side: THREE.BackSide }));
    small.add(dome, ground);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const disc = this.dome.material.uniforms.disc, was = disc.value;
    disc.value = 0; // the sun itself is the directional light
    const env = pmrem.fromScene(small, 0.03, 1, 2000);
    disc.value = was;
    this.env?.dispose();
    this.env = env;
    this.scene.environment = env.texture;
    pmrem.dispose(); ground.geometry.dispose(); ground.material.dispose();
  }

  /** The soft light always comes from behind whoever looks. */
  face(yaw: number) { this.fill.position.set(0.2 * Math.cos(yaw) - Math.sin(yaw), 0.6, 0.2 * Math.sin(yaw) + Math.cos(yaw)); }

  update(dt: number, wind: number) {
    this.dome.material.uniforms.shift.value += dt * 0.00018;
    for (const c of this.clouds) {
      c.way += c.speed * dt * (wind >= 0 ? 1 : -1);
      c.sprite.position.x = Math.sin(c.way) * c.far; c.sprite.position.z = -Math.cos(c.way) * c.far;
    }
  }

  dispose() {
    this.env?.dispose();
    this.dome.material.uniforms.map.value?.dispose();
  }
}
