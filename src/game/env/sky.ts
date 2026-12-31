// Sky, sun, haze and the light they give: the computed sky also lights the town (image-based lighting).
import * as THREE from 'three';
import type { Sky, Style } from '../data';
import { Heaven, SKY } from './heaven';
import { loadTexture, NOISE, type Tier } from './materials';

export type Mood = {
  haze: string; sun: string; dir: [number, number, number];
  /** strength of the sun, of the sky's light, of a soft fill from behind us, and camera exposure */
  light: number; ambient: number; fill: number; exposure: number;
  /** colour of photographed people, hands and skyline in this light */
  tint: string; fog: number;
};
export const MOODS: Record<Sky, Mood> = {
  dawn: { haze: '#e6c3b0', sun: '#ffc794', dir: [0.72, 0.3, -0.42], light: 3.6, ambient: 1.05, fill: 0.9, exposure: 1.12, tint: '#ffe3d2', fog: 0.0052 },
  noon: { haze: '#cddbe2', sun: '#fff3dc', dir: [0.42, 0.8, 0.3], light: 4.6, ambient: 1.1, fill: 0.5, exposure: 1.02, tint: '#ffffff', fog: 0.0038 },
  golden: { haze: '#efcf9f', sun: '#ffbd6e', dir: [-0.82, 0.34, -0.12], light: 5, ambient: 1.05, fill: 1.0, exposure: 1.12, tint: '#ffe6c2', fog: 0.0046 },
  dusk: { haze: '#c98a80', sun: '#ff9a62', dir: [0.66, 0.2, -0.62], light: 2.6, ambient: 1.0, fill: 0.8, exposure: 1.1, tint: '#e2b6ae', fog: 0.0052 },
  night: { haze: '#1f2747', sun: '#a9bfff', dir: [-0.45, 0.62, 0.25], light: 1.1, ambient: 1.3, fill: 0.3, exposure: 1.3, tint: '#7f8cc0', fog: 0.0046 },
};
const SKYLINE: Record<Style, string> = { pol: 'far-pol', rajasthan: 'far-rajasthan', mughal: 'far-mughal', himal: 'far-himal', coast: 'far-coast' };

export class SkyDome {
  readonly mood: Mood;
  readonly sunDir: THREE.Vector3;
  readonly sun: THREE.DirectionalLight;
  readonly heaven: Heaven;
  readonly dome: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  readonly skyline = new THREE.Group();
  private fill: THREE.PointLight;
  private env?: THREE.WebGLRenderTarget;

  constructor(private scene: THREE.Scene, private renderer: THREE.WebGLRenderer, sky: Sky, style: Style, seed: number, tier: Tier, private alive: () => boolean) {
    const m = (this.mood = MOODS[sky]), night = sky === 'night';
    this.sunDir = new THREE.Vector3(...m.dir).normalize();
    scene.fog = new THREE.FogExp2(m.haze, m.fog);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = m.exposure;

    this.heaven = new Heaven(renderer, sky, this.sunDir, new THREE.Color(m.sun), seed, tier);
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.heaven.uniforms,
      vertexShader: 'varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 v; ${SKY} void main(){ gl_FragColor = vec4(skyAt(v), 1.0); }`,
    }));
    this.dome.renderOrder = -10;
    scene.add(this.dome, this.skyline);

    this.sun = new THREE.DirectionalLight(m.sun, m.light);
    // A soft light from where we stand. It lies on whatever we look at, whichever way we turn.
    this.fill = new THREE.PointLight('#ffe9d2', m.fill, 0, 0);
    this.fill.position.set(0, 14, 0);
    for (const l of [this.sun, this.fill]) l.layers.enableAll();
    scene.add(this.sun, this.sun.target, this.fill);
    scene.environmentIntensity = m.ambient;

    // Two rings of real skyline behind the built town, each paler than the one before.
    const ring = (radius: number, height: number, lift: number, turn: number, fade: number) => {
      const mat = new THREE.ShaderMaterial({
        side: THREE.BackSide, transparent: true, depthWrite: false, fog: false,
        uniforms: { map: { value: null }, haze: { value: new THREE.Color(m.haze) }, tint: { value: new THREE.Color(m.tint) }, fade: { value: fade }, night: { value: night ? 1 : 0 } },
        vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform sampler2D map; uniform vec3 haze, tint; uniform float fade, night; varying vec2 u; ${NOISE}
          void main(){ vec4 c = texture2D(map, u * vec2(6.0, 1.0)); if (c.a < 0.02) discard;
            vec3 rgb = mix(c.rgb * tint * (night > 0.5 ? 0.3 : 1.0), haze, clamp(fade - u.y * 0.25 + smoothstep(0.35, 0.0, u.y) * 0.5, 0.0, 1.0));
            if (night > 0.5) { vec2 g = u * vec2(1500.0, 90.0), f = abs(fract(g) - 0.5); float on = step(0.93, hash2(floor(g))) * step(max(f.x, f.y), 0.3) * step(u.y, 0.42); rgb += vec3(1.0, 0.62, 0.25) * on * 0.7; }
            gl_FragColor = vec4(rgb, c.a);
            #include <colorspace_fragment>
          }`,
      });
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 64, 1, true), mat);
      mesh.position.y = lift + height / 2; mesh.rotation.y = turn; mesh.renderOrder = -8 + (900 - radius) / 100; mesh.visible = false;
      this.skyline.add(mesh);
      loadTexture(SKYLINE[style], (t) => {
        if (!alive()) return t.dispose();
        t.wrapS = THREE.MirroredRepeatWrapping;
        mat.uniforms.map.value = t; mesh.visible = true;
      });
    };
    ring(620, 170, -30, 0.9, 0.66);
    ring(400, 105, -24, 0, 0.3);
  }

  /** Bake the sky (and a warm town floor) into an environment map, so shadows are lit by the real sky colours. */
  lightFromSky() {
    const small = new THREE.Scene(), dome = new THREE.Mesh(this.dome.geometry, this.dome.material);
    const ground = new THREE.Mesh(new THREE.SphereGeometry(800, 24, 12, 0, Math.PI * 2, Math.PI / 2 + 0.02, Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(this.mood.haze).multiply(new THREE.Color('#8a7460')), side: THREE.BackSide }));
    small.add(dome, ground);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const disc = this.heaven.uniforms.skyDisc, was = disc.value;
    disc.value = 0; // the sun itself is the directional light
    const env = pmrem.fromScene(small, 0.03, 1, 2000);
    disc.value = was;
    this.env?.dispose();
    this.env = env;
    this.scene.environment = env.texture;
    pmrem.dispose(); ground.geometry.dispose(); ground.material.dispose();
  }

  update(dt: number) { this.heaven.update(dt); }

  dispose() { this.env?.dispose(); this.heaven.dispose(); }
}
