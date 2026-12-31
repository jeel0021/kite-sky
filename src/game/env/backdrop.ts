// The town never moves and neither do our feet: only our head turns. So the town is drawn once, all the way round,
// into six pictures that also remember how far away everything is. In play the whole town and the sky then cost one
// simple layer, however rich they are, and people, kites and lines still pass behind walls correctly.
import * as THREE from 'three';
import { SKY } from './heaven';

/** Everything that stands still is on this layer; everything that moves is on layer 0. */
export const STILL = 1;
const FACES: [THREE.Euler, number][] = [
  [new THREE.Euler(0, 0, 0), 1], [new THREE.Euler(0, -Math.PI / 2, 0), 1], [new THREE.Euler(0, Math.PI, 0), 1], [new THREE.Euler(0, Math.PI / 2, 0), 1],
  [new THREE.Euler(Math.PI / 2, 0, 0), 0.5], [new THREE.Euler(-Math.PI / 2, 0, 0), 0.5],
];
const NEAR = 0.1, FAR = 1500;

type Face = { mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; turn: THREE.Euler; part: number; colour?: THREE.WebGLRenderTarget; depth?: THREE.WebGLRenderTarget };

export class Backdrop {
  private group = new THREE.Group();
  private faces: Face[];
  private camera = new THREE.PerspectiveCamera(90, 1, NEAR, FAR);
  private eye = new THREE.Vector3(NaN);
  private size = 0;
  private todo: number[] = [];
  private flat = new THREE.OrthographicCamera();
  private copy = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending, uniforms: { from: { value: null }, deep: { value: 0 }, near: { value: NEAR }, far: { value: FAR } },
    vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    // Distance is kept on a scale that is fine close by and coarse far away, in two bytes. Zero is open sky.
    fragmentShader: `uniform sampler2D from; uniform float deep, near, far; varying vec2 u;
      void main(){ vec4 c = texture2D(from, u); if (deep < 0.5) { gl_FragColor = c; return; }
        if (c.r >= 1.0) { gl_FragColor = vec4(0.0); return; }
        float z = near * far / (far - c.r * (far - near)), k = max(1.0, floor(log(z / near) / log(far / near) * 65535.0));
        gl_FragColor = vec4(floor(k / 256.0) / 255.0, mod(k, 256.0) / 255.0, 0.0, 1.0); }`,
  }));
  private lone = new THREE.Scene();
  ready = false;

  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene, sky: Record<string, THREE.IUniform>) {
    this.copy.frustumCulled = false; this.lone.add(this.copy);
    this.camera.layers.set(STILL);
    this.faces = FACES.map(([turn, part]) => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).translate(0, 0, -1), new THREE.ShaderMaterial({
        toneMapped: false, depthFunc: THREE.AlwaysDepth,
        uniforms: { ...sky, colour: { value: null }, depth: { value: null }, wide: { value: 1 } },
        vertexShader: `varying vec3 v; varying vec2 u; varying float ahead; uniform float wide;
          void main(){ vec3 p = position; u = p.xy / wide * 0.5 + 0.5; v = mat3(modelMatrix) * p; vec4 m = viewMatrix * vec4(v, 0.0); ahead = -m.z; gl_Position = projectionMatrix * vec4(m.xyz, 1.0); }`,
        fragmentShader: `varying vec3 v; varying vec2 u; varying float ahead; uniform sampler2D colour, depth; uniform mat4 projectionMatrix; ${SKY}
          void main(){
            vec4 c = texture2D(colour, u); vec2 k = texture2D(depth, u).rg;
            if (c.a < 0.995) c.rgb += (1.0 - c.a) * skyAt(v);
            float n = floor(k.r * 255.0 + 0.5) * 256.0 + floor(k.g * 255.0 + 0.5), z = ahead * ${NEAR.toFixed(2)} * pow(${(FAR / NEAR).toFixed(1)}, n / 65535.0);
            gl_FragDepth = n < 0.5 ? 1.0 : clamp(0.5 - 0.5 * projectionMatrix[2][2] + 0.5 * projectionMatrix[3][2] / z, 0.0, 1.0);
            gl_FragColor = vec4(c.rgb, 1.0);
          }`,
      }));
      mesh.rotation.copy(turn); mesh.renderOrder = -20;
      this.group.add(mesh);
      return { mesh, turn, part };
    });
    this.group.visible = false;
    scene.add(this.group);
  }

  /** The town changed (a late picture arrived), or the pictures were lost: draw it again, one side at a time. */
  refresh() { if (this.size) this.todo = this.faces.map((_, i) => i); }
  /** Ask for pictures for this place and sharpness, if the ones we have do not fit. */
  fit(eye: THREE.Vector3, size: number) {
    const moved = !(this.eye.distanceTo(eye) < 0.01);
    if (!moved && size <= this.size * 1.1) return;
    this.eye.copy(eye); this.size = Math.max(size, this.size); this.group.position.copy(eye);
    this.refresh();
  }
  /** Draw one side that is waiting. False when there is nothing left to do. */
  update() {
    const i = this.todo.shift();
    if (i === undefined) return false;
    this.draw(i);
    if (!this.todo.length) { this.forget(); this.ready = this.group.visible = true; }
    return true;
  }
  /** Nothing is waiting to be drawn. */
  get done() { return !this.todo.length; }
  private shot?: THREE.WebGLRenderTarget;
  private forget() { this.shot?.depthTexture?.dispose(); this.shot?.dispose(); this.shot = undefined; }

  private draw(i: number) {
    const f = this.faces[i], r = this.renderer, n = Math.round(this.size * f.part);
    // Drawn exactly as it would be on the screen: same light, same film, smooth edges.
    if (this.shot && this.shot.width !== n) this.forget();
    const shot = (this.shot ??= new THREE.WebGLRenderTarget(n, n, { samples: 4, colorSpace: THREE.SRGBColorSpace, internalFormat: 'RGBA8', generateMipmaps: false, depthTexture: new THREE.DepthTexture(n, n, THREE.UnsignedIntType) }));
    (shot as THREE.WebGLRenderTarget & { isXRRenderTarget?: boolean }).isXRRenderTarget = true; // this is how three.js is told to finish the picture as for a screen
    if (f.colour?.width !== n) {
      f.colour?.dispose(); f.depth?.dispose();
      f.colour = new THREE.WebGLRenderTarget(n, n, { depthBuffer: false });
      f.depth = new THREE.WebGLRenderTarget(n, n, { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, format: THREE.RGFormat });
    }
    const wide = 1 + 2 / n; // one dot of overlap, so no seam shows where two pictures meet
    this.camera.fov = THREE.MathUtils.radToDeg(Math.atan(wide)) * 2; this.camera.position.copy(this.eye); this.camera.rotation.copy(f.turn);
    this.camera.updateProjectionMatrix(); this.camera.updateMatrixWorld();
    const colour = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha();
    r.setClearColor(0x000000, 0); r.setRenderTarget(shot); r.clear(); r.render(this.scene, this.camera);
    const c = this.copy.material.uniforms;
    c.from.value = shot.texture; c.deep.value = 0; r.setRenderTarget(f.colour!); r.render(this.lone, this.flat);
    c.from.value = shot.depthTexture; c.deep.value = 1; r.setRenderTarget(f.depth!); r.render(this.lone, this.flat);
    r.setRenderTarget(null); r.setClearColor(colour, alpha);
    const u = f.mesh.material.uniforms;
    u.colour.value = f.colour!.texture; u.depth.value = f.depth!.texture; u.wide.value = wide;
  }

  dispose() { this.forget(); for (const f of this.faces) { f.colour?.dispose(); f.depth?.dispose(); } this.copy.geometry.dispose(); this.copy.material.dispose(); }
}
