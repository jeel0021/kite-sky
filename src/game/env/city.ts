// The whole neighbourhood, grown from the terrace's seed: streets, houses with windows, doors and balconies,
// roofs with tanks, domes and washing, our own terrace, hills and trees. Same seed, same town.
import * as THREE from 'three';
import type { Terrace } from '../data';
import { mulberry } from '../sim';
import { Batch } from './batch';
import type { Place, PropName } from './props';

export const GROUND = -16;
const FLOOR = 3.1;
const CLOTHS = ['#e63946', '#ffb703', '#219ebc', '#8338ec', '#06d6a0', '#ff70a6', '#f77f00', '#f1faee'];
const WOODS = ['#3f7d8c', '#2f6f4f', '#8a5a3b', '#3a5a9a', '#9c4a3c', '#c9a227'];

export function buildCity(t: Terrace) {
  const rand = mulberry(t.id * 977 + 5);
  const batch = new Batch();
  const near = new Batch(); // our terrace and the first houses: these cast shadows
  const props = new Map<PropName, Place[]>();
  const night = t.sky === 'night';
  const prop = (name: PropName, p: Place) => { const l = props.get(name); if (l) l.push(p); else props.set(name, [p]); };
  const pick = <T>(list: T[]) => list[Math.floor(rand() * list.length)];
  const range = (a: number, b: number) => a + rand() * (b - a);
  const light = (c: string, f: number) => `#${new THREE.Color(c).lerp(new THREE.Color('#ffffff'), f).getHexString()}`;
  const shade = (c: string, f: number) => `#${new THREE.Color(c).multiplyScalar(f).getHexString()}`;

  function window_(b: Batch, x: number, y: number, z: number, turn: number, wood: string, fine: boolean) {
    // (x, y, z) is the middle of the window on the wall; `turn` faces it out of that wall.
    const nx = Math.sin(turn), nz = Math.cos(turn);
    const part = (kind: 'wood' | 'concrete' | 'glow' | 'flat', tint: string, w: number, h: number, d: number, side: number, dy: number, out: number) =>
      b.box(kind, tint, w, h, d, x + nz * side + nx * out, y + dy, z - nx * side + nz * out, turn);
    const lit = night && rand() < 0.4;
    part(lit ? 'glow' : 'flat', lit ? pick(['#ffd27a', '#ffb45c', '#ffe9b0']) : pick(['#1d2b38', '#22303a', '#2a2320']), 1, 1.35, 0.06, 0, 0, 0.02);
    if (!fine) return;
    part('wood', wood, 1.16, 0.09, 0.14, 0, 0.72, 0.06);
    for (const s of [-0.54, 0, 0.54]) part('wood', wood, 0.08, 1.4, 0.1, s, 0, 0.05);
    part('concrete', '#d9cdb8', 1.3, 0.1, 0.26, 0, -0.76, 0.1); // sill
    if (rand() < 0.45) part('concrete', '#c7b299', 1.45, 0.08, 0.55, 0, 0.92, 0.25); // sun shade
    if (rand() < 0.3) for (const s of [-0.82, 0.82]) part('wood', wood, 0.46, 1.36, 0.05, s, 0, 0.07); // open shutters
  }

  function balcony(b: Batch, x: number, y: number, z: number, wood: string, stone: string) {
    b.box('concrete', stone, 2.4, 0.16, 1, x, y, z + 0.5);
    b.box('wood', wood, 2.4, 0.08, 0.08, x, y + 1, z + 0.96);
    for (let i = 0; i <= 8; i++) b.box('wood', wood, 0.05, 1, 0.05, x - 1.17 + i * 0.29, y + 0.5, z + 0.96);
    for (const s of [-0.9, 0.9]) b.box('concrete', stone, 0.14, 0.4, 0.5, x + s, y - 0.28, z + 0.25);
    if (rand() < 0.5) b.box('cloth', pick(CLOTHS), range(0.5, 1.1), 0.7, 0.03, x + range(-0.5, 0.5), y + 0.68, z + 1.02);
  }

  function dome(b: Batch, x: number, y: number, z: number, r: number) {
    for (const [dx, dz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) b.shape('plaster', '#f3e9d2', new THREE.CylinderGeometry(0.11, 0.14, 1.9, 8), x + dx * r * 0.75, y + 0.95, z + dz * r * 0.75);
    b.box('concrete', '#e7d8ba', r * 2.2, 0.18, r * 2.2, x, y + 1.98, z);
    b.shape('plaster', pick(['#f3e9d2', '#e8c39e', '#d98c73']), new THREE.SphereGeometry(r, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.15, 1), x, y + 2.07, z);
    b.shape('metal', '#e0b44c', new THREE.CylinderGeometry(0.02, 0.09, 0.7, 6), x, y + 2.07 + r * 1.15 + 0.3, z);
  }

  function roofThings(b: Batch, x: number, top: number, z: number, w: number, d: number, wall: string) {
    const corner = () => [x + range(-w, w) * 0.28, z + range(-d, d) * 0.28] as const;
    if (rand() < 0.4) { // room over the stairs
      const [cx, cz] = corner();
      b.box('plaster', light(wall, 0.2), 2.6, 2.3, 2.4, cx, top + 1.15, cz);
      b.box('concrete', '#b9aa93', 2.9, 0.16, 2.7, cx, top + 2.38, cz);
      b.box('wood', pick(WOODS), 0.95, 1.8, 0.08, cx, top + 0.9, cz + 1.23);
    }
    if (t.water && rand() < 0.45) {
      const [cx, cz] = corner();
      for (const dx of [-0.55, 0.55]) for (const dz of [-0.55, 0.55]) b.box('concrete', '#9a8f80', 0.14, 0.7, 0.14, cx + dx, top + 0.35, cz + dz);
      const tint = pick(['#2a2d33', '#2a2d33', '#d9d4c8', '#3b6ea5']);
      b.shape('metal', tint, new THREE.CylinderGeometry(0.85, 0.85, 1.5, 14), cx, top + 1.45, cz);
      b.shape('metal', tint, new THREE.CylinderGeometry(0.3, 0.86, 0.3, 14), cx, top + 2.35, cz);
    }
    if (t.domes && rand() < 0.2) { const [cx, cz] = corner(); dome(b, cx, top, cz, range(0.9, 1.7)); }
    if (rand() < 0.3) { // washing line
      const [cx, cz] = corner();
      for (const s of [-1.8, 1.8]) b.box('wood', '#6b4a2f', 0.09, 1.9, 0.09, cx + s, top + 0.95, cz);
      b.box('flat', '#3a3a3a', 3.6, 0.02, 0.02, cx, top + 1.85, cz);
      for (let i = -1.3; i <= 1.3; i += 0.85) if (rand() < 0.8) { const h = range(0.6, 1.1); b.box('cloth', pick(CLOTHS), range(0.45, 0.75), h, 0.02, cx + i, top + 1.83 - h / 2, cz); }
    }
    if (rand() < 0.2) { // cloth awning
      const [cx, cz] = corner(), tint = pick(CLOTHS);
      for (const dx of [-1.3, 1.3]) for (const dz of [-1, 1]) b.box('wood', '#6b4a2f', 0.08, 2, 0.08, cx + dx, top + 1, cz + dz);
      b.box('cloth', tint, 2.8, 0.05, 2.3, cx, top + 2.05, cz, 0, 0.06);
    }
    if (rand() < 0.25) { const [cx, cz] = corner(); b.box('metal', '#8f959c', 0.05, 2.2, 0.05, cx, top + 1.1, cz); for (const h of [1.7, 1.95, 2.15]) b.box('metal', '#8f959c', 1 - h * 0.25, 0.04, 0.04, cx, top + h, cz); }
    for (let i = 0; i < 3; i++) if (rand() < 0.12) { const [cx, cz] = corner(); prop(pick<PropName>(['matka', 'matka', 'tulsi_pot', 'marigold_pot']), { x: cx, y: top, z: cz, turn: rand() * 7, size: 1.2 }); }
  }

  function house(x: number, z: number, w: number, d: number, floors: number) {
    const close = z > -75, far = z < -150, b = close ? near : batch;
    const h = floors * FLOOR, top = GROUND + h, front = z + d / 2;
    const wall = light(pick(t.walls), range(0, 0.35)), wood = pick(WOODS);
    const skin = rand() < 0.12 ? 'brick' : rand() < 0.45 ? 'oldPlaster' : 'plaster';
    b.box(skin, skin === 'brick' ? light(wall, 0.5) : wall, w, h, d, x, GROUND + h / 2, z);
    // roof floor and the low wall around it
    b.box(rand() < 0.5 ? 'roof' : 'concrete', '#d8c2ae', w - 0.4, 0.12, d - 0.4, x, top + 0.06, z);
    const cap = rand() < 0.5 ? shade(wall, 0.75) : '#efe6d4';
    for (const [pw, pd, px, pz] of [[w, 0.22, 0, d / 2 - 0.11], [w, 0.22, 0, -d / 2 + 0.11], [0.22, d, w / 2 - 0.11, 0], [0.22, d, -w / 2 + 0.11, 0]]) {
      b.box(skin, wall, pw, 0.8, pd, x + px, top + 0.4, z + pz);
      b.box('concrete', cap, pw + 0.1, 0.1, pd + 0.1, x + px, top + 0.85, z + pz);
    }
    if (close) for (let f = 1; f < floors; f++) b.box('concrete', cap, w + 0.14, 0.14, d + 0.14, x, GROUND + f * FLOOR, z);

    // Only the walls we can see from our roof get windows: the front, and the side towards the middle.
    const firstSeen = Math.max(0, floors - (far ? 2 : 3));
    const across = Math.max(1, Math.floor((w - 0.8) / 2.3)), deep = Math.max(1, Math.floor((d - 0.8) / 2.8));
    for (let f = firstSeen; f < floors; f++) {
      const y = GROUND + f * FLOOR + 1.55;
      for (let i = 0; i < across; i++) {
        const wx = x + (i - (across - 1) / 2) * 2.3;
        window_(b, wx, y, front, 0, wood, !far);
        if (close && rand() < 0.14) balcony(b, wx, GROUND + f * FLOOR + 0.12, front, wood, '#d5c6ab');
      }
      if (!far && Math.abs(x) > 8) {
        const side = x > 0 ? -1 : 1;
        for (let i = 0; i < deep; i++) window_(b, x + side * w / 2, y, z + (i - (deep - 1) / 2) * 2.8, (side * Math.PI) / 2, wood, close);
      }
    }
    if (close) {
      b.box('wood', wood, 1.2, 2.2, 0.1, x + range(-w, w) * 0.3, GROUND + 1.1, front + 0.03);
      if (rand() < 0.5) b.box('cloth', pick(CLOTHS), w * 0.7, 0.05, 1.2, x, GROUND + 2.75, front + 0.6, 0, range(-0.03, 0.03)); // shop awning
    }
    roofThings(b, x, top, z, w, d, wall);
  }

  // Lots on a loose grid, with lanes between the rows of houses.
  const lanes = [-105, -52, 0, 52, 105];
  for (let row = 0, z = -19; z > -265; row++) {
    const d = range(8, 12.5);
    for (let x = -150 + range(0, 6); x < 150;) {
      const w = range(7, 14);
      const cx = x + w / 2;
      x += w + range(0.2, 0.9);
      if (lanes.some((l) => l !== 0 && Math.abs(cx - l) < w / 2 + 2.5)) continue;
      if (rand() < 0.07) { // a little square with a tree
        if (z < -30) prop(pick<PropName>(['neem_tree', 'gulmohar_tree', 'banyan_tree']), { x: cx, y: GROUND, z: z - d / 2, turn: rand() * 7, size: range(0.9, 1.3) });
        continue;
      }
      const floors = 2 + Math.floor(rand() * (row < 2 ? 3 : 4));
      house(cx, z - d / 2, w, d, Math.min(floors, row < 2 ? 4 : 5));
    }
    const gap = row % 3 === 2 ? 7 : range(1.6, 3);
    if (gap > 5) {
      batch.box('street', '#b9ab98', 320, 0.1, gap - 1, 0, GROUND + 0.05, z - d - gap / 2);
      for (let i = 0; i < 4; i++) {
        const x = range(-120, 120), kind = rand();
        if (kind < 0.4) prop('auto_rickshaw', { x, y: GROUND + 0.1, z: z - d - gap / 2, turn: rand() < 0.5 ? 0 : Math.PI, size: 1.1 });
        else if (kind < 0.65) prop('chai_stall', { x, y: GROUND + 0.1, z: z - d - gap / 2 - 1.5, size: 1.1 });
        else prop(pick<PropName>(['palm_tree', 'neem_tree']), { x, y: GROUND, z: z - d - gap / 2, turn: rand() * 7 });
      }
    }
    z -= d + gap;
  }
  batch.box('soil', '#c2a88a', 900, 1, 900, 0, GROUND - 0.5, -250);
  for (let i = 0; i < 46; i++) prop(pick<PropName>(['neem_tree', 'palm_tree', 'gulmohar_tree', 'banyan_tree']), { x: (rand() < 0.5 ? -1 : 1) * range(20, 170), y: GROUND + range(0, 4), z: range(-40, -270), turn: rand() * 7, size: range(0.9, 1.5) });

  // Strings of festival flags between the nearer roofs.
  for (let s = 0; s < 9; s++) {
    const x = range(-55, 55), z = range(-24, -65), span = range(8, 18), y = range(-2.5, 0.5);
    for (let i = 0; i <= span / 0.45; i++) {
      const k = (i * 0.45) / span;
      near.box('cloth', CLOTHS[i % CLOTHS.length], 0.22, 0.3, 0.02, x + k * span, y - Math.sin(k * Math.PI) * 1.2, z, 0, Math.PI / 4);
    }
  }

  if (t.hills) for (let i = 0; i < 7; i++) {
    const r = range(80, 140), tall = range(45, 90);
    const hill = new THREE.ConeGeometry(r, tall, 28, 8);
    const p = hill.getAttribute('position');
    for (let v = 0; v < p.count; v++) {
      const px = p.getX(v), py = p.getY(v), pz = p.getZ(v), bump = Math.sin(px * 0.11) * Math.cos(pz * 0.13) + Math.sin((px + pz) * 0.05 + py * 0.2);
      if (py > -tall / 2 + 1 && py < tall / 2 - 1) p.setXYZ(v, px * (1 + bump * 0.09), py + bump * 4, pz * (1 + bump * 0.09));
    }
    hill.computeVertexNormals();
    batch.shape('soil', pick(['#6f8466', '#7d8a70', '#8a8270']), hill, (i - 3) * 130 + range(-30, 30), GROUND + tall / 2 - 4, -400 - range(0, 50));
  }

  // ---- Our own terrace ----
  const floor = t.id % 3 === 0 ? 'mosaic' : t.id % 3 === 1 ? 'tiles' : 'roof';
  const wall = light(t.walls[t.id % t.walls.length], 0.45), coping = pick(['#b4553d', '#8c4a3a', '#3f6f6a', '#c9a066']);
  near.box('plaster', wall, 84, 16, 9, 0, -8.15, 2.5);
  near.box(floor, floor === 'roof' ? '#d9a58a' : '#ddc9b4', 84, 0.14, 9, 0, -0.07, 2.5);
  // parapet: a plinth, a screen of small arches, and a coping stone
  near.box('plaster', wall, 84, 0.22, 0.34, 0, 0.11, -2);
  for (let x = -41.8; x < 42; x += 0.42) near.box('plaster', wall, 0.14, 0.52, 0.2, x, 0.48, -2);
  near.box('plaster', wall, 84, 0.16, 0.34, 0, 0.82, -2);
  near.box('concrete', coping, 84, 0.1, 0.52, 0, 0.95, -2);
  for (let x = -40; x <= 40; x += 4) {
    near.box('plaster', wall, 0.46, 1.16, 0.46, x, 0.58, -2);
    near.box('concrete', coping, 0.6, 0.1, 0.6, x, 1.2, -2);
    near.shape('concrete', coping, new THREE.SphereGeometry(0.15, 10, 8), x, 1.38, -2);
  }
  for (let x = -38; x <= 38; x += 4) {
    const r = rand(), z = -2;
    if (r < 0.2) prop('matka', { x: x + range(-0.8, 0.8), y: 1, z, turn: rand() * 7 });
    else if (r < 0.32) prop('lota', { x: x + range(-0.8, 0.8), y: 1, z });
    else if (r < 0.42) prop('marigold_pot', { x: x + range(-1, 1), y: 0, z: -1.4, size: 1.1 });
    else if (r < 0.5) prop('tulsi_pot', { x: x + range(-1, 1), y: 0, z: -1.4 });
    else if (r < 0.58) prop('stool', { x: x + range(-1, 1), y: 0, z: range(-0.6, 1.5), turn: rand() * 7 });
    if (night || rand() < 0.15) for (let i = 0; i < 3; i++) prop('diya_unlit', { x: x + 1.2 + i * 0.5, y: 1, z, turn: rand() * 7, size: 1.3 });
    if (night) for (let i = 0; i < 3; i++) near.shape('glow', '#ffb648', new THREE.SphereGeometry(0.035, 6, 4), x + 1.25 + i * 0.5, 1.07, z);
  }

  return { far: batch, near, props };
}
