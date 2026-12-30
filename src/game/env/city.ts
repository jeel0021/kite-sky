// The whole neighbourhood, grown from the terrace's seed: roofs for every flyer, houses in the style of the town,
// streets, wires, washing and our own terrace in full detail. Same seed, same town, for every player.
import * as THREE from 'three';
import type { Style, Terrace } from '../data';
import { SPOTS, mulberry } from '../sim';
import { Batch } from './batch';
import type { MaterialName, Tier } from './materials';
import type { Place, PropName } from './props';
import type { Spot } from '../people';

export const GROUND = -16;
const FLOOR = 3.1;
const CLOTHS = ['#b8323c', '#d99a1e', '#2d7f9d', '#6b3f94', '#2f8f6b', '#c9587f', '#cf6a1c', '#e8e0cf', '#39506f'];
const WOODS = ['#6a7f7c', '#5b7258', '#8a6a4b', '#5a6e8f', '#8b5a48', '#a58a55'];

/** What makes one town look different from the next. Numbers are chances. Cells are pictures of the window atlas. */
type Look = { skins: [MaterialName, number][]; panes: number[]; pitched: number; dome: number; jharokha: number; tin: number; unfinished: number; cap: string[] };
const LOOKS: Record<Style, Look> = {
  pol: { skins: [['oldPlaster', 0.6], ['plaster', 0.25], ['brick', 0.15]], panes: [0, 1, 2, 3, 6, 7], pitched: 0.16, dome: 0.02, jharokha: 0.12, tin: 0.3, unfinished: 0.2, cap: ['#c9b48f', '#a8634a', '#d8ccb4'] },
  rajasthan: { skins: [['sandstone', 0.45], ['oldPlaster', 0.4], ['plaster', 0.15]], panes: [4, 4, 0, 1, 3], pitched: 0, dome: 0.22, jharokha: 0.4, tin: 0.1, unfinished: 0.1, cap: ['#e3d3b4', '#c99f74', '#f0e6d2'] },
  mughal: { skins: [['brick', 0.5], ['oldPlaster', 0.35], ['plaster', 0.15]], panes: [4, 2, 6, 5, 7], pitched: 0, dome: 0.14, jharokha: 0.16, tin: 0.2, unfinished: 0.3, cap: ['#c7b290', '#a56a4f', '#ddd0b6'] },
  himal: { skins: [['brick', 0.8], ['oldPlaster', 0.2]], panes: [3, 3, 6, 0], pitched: 0.55, dome: 0, jharokha: 0.1, tin: 0.15, unfinished: 0.2, cap: ['#8a5a42', '#b08a68', '#cdb898'] },
  coast: { skins: [['oldPlaster', 0.55], ['plaster', 0.4], ['brick', 0.05]], panes: [1, 0, 5, 2, 6], pitched: 0.42, dome: 0.03, jharokha: 0.05, tin: 0.35, unfinished: 0.15, cap: ['#d8cbb0', '#9fb0ac', '#b7694c'] },
};

export function buildCity(t: Terrace, tier: Tier) {
  const rand = mulberry(t.id * 977 + 5), look = LOOKS[t.style];
  // The town is grown in front of us and used twice: once more behind us, turned round. Our own row stands between the two.
  const batch = new Batch(), ours = new Batch(), street = new Batch(); // `ours` and `street` cast shadows
  let near = ours;
  const props = new Map<PropName, Place[]>(), people: Spot[] = [], wires: [THREE.Vector3, THREE.Vector3][] = [], lamps: THREE.Vector3[] = [];
  const night = t.sky === 'night', dim = night || t.sky === 'dusk';
  const prop = (name: PropName, p: Place) => { const l = props.get(name); if (l) l.push(p); else props.set(name, [p]); };
  const pick = <T>(list: readonly T[]) => list[Math.floor(rand() * list.length)];
  const range = (a: number, b: number) => a + rand() * (b - a);
  const col = new THREE.Color();
  const mix = (c: string, to: string, f: number) => `#${col.set(c).lerp(new THREE.Color(to), f).getHexString()}`;
  const vary = (c: string) => { col.set(c); const o = { h: 0, s: 0, l: 0 }; col.getHSL(o); return `#${col.setHSL(o.h + range(-0.025, 0.025), Math.min(1, o.s * range(0.6, 1.15)), Math.min(0.9, o.l * range(0.92, 1.2))).getHexString()}`; };
  const person = (x: number, y: number, z: number) => people.push({ x, y, z, who: Math.floor(rand() * 8), tall: range(1.55, 1.82), flip: rand() < 0.5, phase: rand() });

  function opening(b: Batch, x: number, y: number, z: number, turn: number, fine: boolean) {
    const nx = Math.sin(turn), nz = Math.cos(turn), lit = dim && rand() < (night ? 0.42 : 0.16);
    const w = range(1.05, 1.3), h = range(1.35, 1.6);
    b.pane(lit ? 'lit' : 'facade', lit ? 12 + Math.floor(rand() * 4) : pick(look.panes), lit ? '#ffffff' : pick(['#ffffff', '#e8e0d4', '#d3cabd']), w, h, x + nx * 0.03, y, z + nz * 0.03, turn, rand() < 0.5);
    if (!fine) return;
    const part = (kind: 'wood' | 'concrete' | 'rust', tint: string, bw: number, bh: number, bd: number, side: number, dy: number, out: number, tip = 0) =>
      b.box(kind, tint, bw, bh, bd, x + nz * side + nx * out, y + dy, z - nx * side + nz * out, turn, 0, tip);
    const stone = pick(look.cap);
    part('concrete', stone, w + 0.3, 0.09, 0.24, 0, -h / 2 - 0.04, 0.09);
    for (const s of [-1, 1]) part('concrete', stone, 0.1, h + 0.08, 0.1, s * (w / 2 + 0.05), 0, 0.03);
    if (rand() < 0.55) part(rand() < look.tin ? 'rust' : 'concrete', stone, w + 0.5, 0.06, 0.6, 0, h / 2 + 0.2, 0.28, turn === 0 ? 0.22 : 0);
    else part('concrete', stone, w + 0.3, 0.12, 0.14, 0, h / 2 + 0.06, 0.05);
    if (rand() < 0.1) { part('concrete', '#c9c6bd', 0.85, 0.55, 0.34, w * 0.2, -h / 2 - 0.45, 0.22); } // cooler
  }

  function balcony(b: Batch, x: number, y: number, z: number, wood: string, stone: string) {
    b.box('concrete', stone, 2.6, 0.14, 1, x, y, z + 0.5);
    b.box('wood', wood, 2.6, 0.08, 0.08, x, y + 1, z + 0.96);
    for (let i = 0; i <= 10; i++) b.box('wood', wood, 0.045, 1, 0.045, x - 1.27 + i * 0.254, y + 0.5, z + 0.96);
    for (const s of [-1, 1]) { b.box('concrete', stone, 0.14, 0.5, 0.5, x + s, y - 0.3, z + 0.25); b.box('wood', wood, 0.09, 2.3, 0.09, x + s * 1.25, y + 1.15, z + 0.95); }
    b.box(rand() < 0.5 ? 'rust' : 'roof', '#b08d78', 2.9, 0.06, 1.3, x, y + 2.4, z + 0.6, 0, 0, 0.2);
    if (rand() < 0.7) b.box('cloth', pick(CLOTHS), range(0.6, 1.3), 0.85, 0.03, x + range(-0.5, 0.5), y + 0.62, z + 1.02);
  }

  function dome(b: Batch, x: number, y: number, z: number, r: number, stone: string) { // a chhatri: pillars, eave, dome, finial
    for (const [dx, dz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) b.shape('sandstone', stone, new THREE.CylinderGeometry(0.09, 0.13, 1.8, 8), x + dx * r * 0.8, y + 0.9, z + dz * r * 0.8);
    b.box('sandstone', stone, r * 2.7, 0.1, r * 2.7, x, y + 1.86, z);
    b.box('sandstone', stone, r * 2, 0.22, r * 2, x, y + 2.0, z);
    const curve = Array.from({ length: 11 }, (_, i) => { const a = (i / 10) * Math.PI / 2; return new THREE.Vector2(Math.max(0.01, r * Math.cos(a) * (1 + 0.13 * Math.sin(a * 2))), r * 1.12 * Math.sin(a)); });
    b.shape('plaster', mix(stone, '#efe6d6', 0.4), new THREE.LatheGeometry(curve, 18), x, y + 2.1, z);
    b.shape('metal', '#c39a4a', new THREE.ConeGeometry(0.06, 0.6, 6), x, y + 2.1 + r * 1.12 + 0.25, z);
    b.shade(r * 2.4, r * 2.4, x, y + 0.02, z);
  }

  /** A tiled roof with two slopes and a deep eave. */
  function pitched(b: Batch, x: number, y: number, z: number, w: number, d: number, tint: string) {
    const rise = d * 0.27, over = 0.7, slope = Math.atan2(rise, d / 2), long = Math.hypot(rise, d / 2) + over;
    for (const s of [-1, 1]) b.box('roof', tint, w + over * 1.6, 0.13, long, x, y + rise / 2 - 0.06, z + s * (d / 4 + 0.22), 0, 0, s * slope);
    b.box('roof', mix(tint, '#5a4034', 0.4), w + over * 1.6, 0.2, 0.3, x, y + rise + 0.1, z);
    const gable = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, rise)]);
    for (const s of [-1, 1]) b.shape('oldPlaster', '#c9b697', new THREE.ShapeGeometry(gable).rotateY((s * Math.PI) / 2), x + s * (w / 2 - 0.05), y, z);
  }

  function pagoda(b: Batch, x: number, y: number, z: number, r: number) {
    for (let i = 0; i < 3; i++) {
      const s = r * (1 - i * 0.27), top = y + i * 2.3;
      b.box('brick', '#b0765c', s * 1.25, 2.3, s * 1.25, x, top + 1.1, z);
      for (const dx of [-0.35, 0, 0.35]) b.pane(dim ? 'lit' : 'facade', dim ? 14 : 3, '#ffffff', s * 0.3, 1.1, x + dx * s, top + 1.1, z + s * 0.63 + 0.02, 0);
      b.shape('roof', '#8f5a42', new THREE.CylinderGeometry(s * 0.72, s * 1.5, 0.95, 4, 1).rotateY(Math.PI / 4), x, top + 2.45, z);
    }
    b.shape('metal', '#d3a544', new THREE.ConeGeometry(0.16, 1.1, 8), x, y + 7.9, z);
  }

  function shikhara(b: Batch, x: number, y: number, z: number, r: number, stone: string) { // temple spire
    b.box('sandstone', stone, r * 2.1, 2.6, r * 2.1, x, y + 1.3, z);
    const c = Array.from({ length: 12 }, (_, i) => new THREE.Vector2(r * (1 - (i / 11) ** 2.1 * 0.8), i * 0.62));
    b.shape('sandstone', stone, new THREE.LatheGeometry(c, 8), x, y + 2.6, z);
    b.shape('sandstone', stone, new THREE.SphereGeometry(r * 0.32, 12, 8).scale(1, 0.5, 1), x, y + 9.6, z);
    b.box('metal', '#a08a5c', 0.05, 2.4, 0.05, x, y + 10.8, z);
    b.box('cloth', '#d9671c', 0.9, 0.5, 0.03, x + 0.45, y + 11.7, z);
  }

  function tank(b: Batch, x: number, y: number, z: number) {
    const tint = pick(['#1c1e22', '#1c1e22', '#24262b', '#c8c2b4', '#3a5f86']), r = range(0.6, 0.8);
    for (const dx of [-0.45, 0.45]) b.box('brick', '#b59a86', 0.22, 0.6, 1.2, x + dx, y + 0.3, z);
    b.box('concrete', '#a59a8a', 1.6, 0.1, 1.5, x, y + 0.64, z);
    b.shape('flat', tint, new THREE.CylinderGeometry(r, r, 1.25, 18), x, y + 1.32, z);
    for (const h of [0.3, 0.6, 0.9]) b.shape('flat', tint, new THREE.CylinderGeometry(r * 1.035, r * 1.035, 0.07, 18), x, y + 0.72 + h, z);
    b.shape('flat', tint, new THREE.CylinderGeometry(r * 0.32, r, 0.28, 18), x, y + 2.08, z);
    b.shape('flat', tint, new THREE.CylinderGeometry(r * 0.3, r * 0.3, 0.12, 12), x, y + 2.26, z);
    b.box('metal', '#9aa0a2', 0.05, y + 0.7 - (y - 2), 0.05, x + r + 0.08, y - 0.65, z);
    b.shade(1.9, 1.8, x, y + 0.02, z);
  }

  function washing(b: Batch, x: number, y: number, z: number, span: number) {
    for (const s of [-span / 2, span / 2]) b.box('rust', '#8a7a68', 0.06, 1.95, 0.06, x + s, y + 0.97, z);
    wires.push([new THREE.Vector3(x - span / 2, y + 1.9, z), new THREE.Vector3(x + span / 2, y + 1.9, z)]);
    for (let i = -span / 2 + 0.35; i < span / 2 - 0.3;) {
      const w = range(0.4, 1.1), h = w > 0.8 ? range(1, 1.5) : range(0.55, 0.9);
      if (rand() < 0.85) b.box('cloth', vary(pick(CLOTHS)), w, h, 0.02, x + i + w / 2, y + 1.84 - h / 2 - Math.sin(((i + span / 2) / span) * Math.PI) * 0.12, z, range(-0.12, 0.12), range(-0.04, 0.04), range(-0.1, 0.1));
      i += w + 0.08;
    }
  }

  function roofThings(b: Batch, x: number, top: number, z: number, w: number, d: number, wall: string, skin: MaterialName, busy: number, fine: boolean) {
    // Things stand in the back and side quarters, never on top of each other.
    const free = [[-1, -1], [1, -1], [-1, 1], [1, 1]].sort(() => rand() - 0.5);
    const corner = () => { const q = free.pop(); return q && ([x + q[0] * w * 0.26 + range(-0.3, 0.3), z + q[1] * d * 0.26 + range(-0.3, 0.3)] as const); };
    const maybe = (chance: number, fn: (cx: number, cz: number) => void) => { if (rand() < chance * busy) { const c = corner(); if (c) fn(...c); } };
    maybe(0.6, (cx, cz) => { // room over the stairs
      const h = range(2.2, 2.6), rw = Math.min(3.2, w * 0.42), rd = Math.min(3, d * 0.36);
      b.box(skin, vary(wall), rw, h, rd, cx, top + h / 2, cz);
      if (rand() < look.tin) b.box('rust', '#a8988a', rw + 0.6, 0.06, rd + 0.7, cx, top + h + 0.12, cz, 0, 0, 0.09); else b.box('concrete', pick(look.cap), rw + 0.35, 0.14, rd + 0.35, cx, top + h + 0.06, cz);
      b.pane('facade', 8 + Math.floor(rand() * 2), '#ffffff', 0.95, 1.95, cx - rw * 0.2, top + 1, cz + rd / 2 + 0.02, 0);
      if (rw > 2.6) opening(b, cx + rw * 0.26, top + 1.35, cz + rd / 2, 0, fine);
      b.shade(rw + 0.5, rd + 0.5, cx, top + 0.02, cz);
      if (rand() < 0.4) tank(b, cx, top + h + 0.12, cz);
    });
    maybe(0.5, (cx, cz) => tank(b, cx, top, cz));
    maybe(look.dome * 1.6, (cx, cz) => dome(b, cx, top, cz, range(0.9, 1.35), pick(look.cap)));
    maybe(0.4, (cx, cz) => washing(b, cx, top, cz, Math.min(3.8, w * 0.42)));
    maybe(0.22, (cx, cz) => { // tarpaulin shade on bamboo
      const tint = vary(pick(['#3f6f9c', '#c98a2e', '#a83e3a', '#4c8064', '#d9d0bd']));
      for (const dx of [-1.25, 1.25]) for (const dz of [-0.95, 0.95]) b.box('wood', '#a58a5e', 0.06, 2.1, 0.06, cx + dx, top + 1.05, cz + dz);
      const sheet = new THREE.PlaneGeometry(2.9, 2.3, 8, 6).rotateX(-Math.PI / 2), p = sheet.getAttribute('position');
      for (let i = 0; i < p.count; i++) p.setY(i, -0.3 * Math.cos((p.getX(i) / 2.9) * Math.PI) * Math.cos((p.getZ(i) / 2.3) * Math.PI));
      sheet.computeVertexNormals();
      b.shape('cloth', tint, sheet, cx, top + 2.12, cz);
      b.shade(2.6, 2.1, cx, top + 0.02, cz);
      person(cx, top + 0.06, cz);
    });
    maybe(0.3, (cx, cz) => { // antenna or dish
      if (rand() < 0.5) { b.box('metal', '#8b8f92', 0.045, 2.8, 0.045, cx, top + 1.4, cz); for (const h of [2.1, 2.35, 2.55, 2.72]) b.box('metal', '#8b8f92', 1.5 - h * 0.35, 0.03, 0.03, cx, top + h, cz); }
      else { b.box('metal', '#8b8f92', 0.06, 0.9, 0.06, cx, top + 0.45, cz); b.shape('flat', '#cfcdc6', new THREE.SphereGeometry(0.62, 14, 6, 0, Math.PI * 2, 0, 0.75).rotateX(1.1), cx, top + 0.75, cz - 0.3); }
    });
    if (rand() < look.unfinished * busy) for (const sx of [-1, 1]) for (const sz of [-1, 1]) { // columns left for the next floor
      const px = x + sx * (w / 2 - 0.2), pz = z + sz * (d / 2 - 0.2), h = range(0.9, 1.5);
      b.box('concrete', '#a79f92', 0.3, h, 0.3, px, top + h / 2, pz);
      if (fine) for (const rx of [-0.09, 0.09]) for (const rz of [-0.09, 0.09]) b.box('rust', '#8a5a40', 0.02, 0.8, 0.02, px + rx, top + h + 0.35, pz + rz, 0, range(-0.1, 0.1));
    }
    if (fine) for (let i = 0; i < 4; i++) if (rand() < 0.45) {
      const px = x + range(-0.42, 0.42) * w, pz = z + (rand() < 0.5 ? -1 : 1) * (d / 2 - 0.45);
      prop(pick<PropName>(['matka', 'tulsi_pot', 'marigold_pot', 'tulsi_pot']), { x: px, y: top + 0.06, z: pz, turn: rand() * 7, size: range(0.9, 1.25) });
    }
    const n = rand() < 0.55 ? Math.floor(range(1, 4)) : 0;
    for (let i = 0; i < n; i++) person(x + range(-0.36, 0.36) * w, top + 0.06, z + d * range(0.12, 0.38));
  }

  function parapet(b: Batch, x: number, top: number, z: number, w: number, d: number, wall: string, skin: MaterialName, cap: string, fine: boolean) {
    const h = range(0.7, 1), jali = fine && rand() < 0.4;
    for (const [pw, pd, px, pz] of [[w, 0.2, 0, d / 2 - 0.1], [w, 0.2, 0, -d / 2 + 0.1], [0.2, d, w / 2 - 0.1, 0], [0.2, d, -w / 2 + 0.1, 0]]) {
      if (jali && pw > pd) { // pierced screen
        b.box(skin, wall, pw, 0.2, pd, x + px, top + 0.1, z + pz);
        const n = Math.floor(pw / 0.34);
        for (let i = 0; i <= n; i++) b.box(skin, wall, i % 6 ? 0.09 : 0.24, h - 0.3, 0.14, x + px - pw / 2 + (i / n) * pw, top + 0.2 + (h - 0.3) / 2, z + pz);
        b.box(skin, wall, pw, 0.12, pd, x + px, top + h - 0.05, z + pz);
      } else b.box(skin, wall, pw, h, pd, x + px, top + h / 2, z + pz);
      b.box('concrete', cap, pw + 0.1, 0.08, pd + 0.12, x + px, top + h + 0.04, z + pz);
      if (fine) b.shade(pw > pd ? pw : 0.9, pw > pd ? 0.9 : pd, x + px, top + 0.075, z + pz);
    }
  }

  type Detail = 'near' | 'mid' | 'far';
  function house(x: number, z: number, w: number, d: number, top: number, detail: Detail, flat = false, empty = false) {
    const b = detail === 'near' ? near : batch, fine = detail === 'near', h = top - GROUND, front = z + d / 2;
    let roll = rand();
    const skin = look.skins.find(([, p]) => (roll -= p) <= 0)?.[0] ?? 'plaster';
    const wall = skin === 'brick' ? vary('#e3cdbb') : vary(pick(t.walls)), wood = pick(WOODS), cap = pick(look.cap);
    b.box(skin, wall, w, h, d, x, GROUND + h / 2, z);
    if (rand() < 0.35 && !empty) { // the top floor was built later, by somebody with other paint
      const s2 = pick(look.skins)[0];
      b.box(s2, vary(pick(t.walls)), w + 0.06, FLOOR, d + 0.06, x, top - FLOOR / 2, z);
    }
    if (detail !== 'far') for (let f = 1; f * FLOOR < h - 1; f++) b.box('concrete', cap, w + 0.16, 0.13, d + 0.16, x, top - f * FLOOR, z);

    const tiled = !flat && rand() < look.pitched;
    if (tiled) pitched(b, x, top, z, w, d, vary('#b98a72'));
    else {
      b.box(pick<MaterialName>(['concrete', 'concrete', 'roof', 'tiles']), vary('#c4b29c'), w - 0.3, 0.1, d - 0.3, x, top + 0.02, z);
      if (!empty) {
        parapet(b, x, top, z, w, d, wall, skin, cap, detail !== 'far');
        roofThings(b, x, top + 0.07, z, w, d, wall, skin, detail === 'far' ? 0.7 : 1, fine);
      }
    }

    // Openings only where we can see them: the front, and the side that looks at the middle of town.
    const floors = Math.min(detail === 'far' ? 2 : 3, Math.floor(h / FLOOR));
    const across = Math.max(1, Math.floor((w - 0.6) / 2.2)), deep = Math.max(1, Math.floor((d - 0.8) / 2.7));
    for (let f = 1; f <= floors; f++) {
      const y = top - f * FLOOR + 1.6;
      for (let i = 0; i < across; i++) {
        if (rand() < 0.1) continue;
        const wx = x + (i - (across - 1) / 2) * 2.2;
        if (detail !== 'far' && rand() < 0.1) balcony(b, wx, y - 1.35, front, wood, cap);
        opening(b, wx, y, front, 0, fine);
      }
      if (detail !== 'far' && Math.abs(x) > 6) {
        const side = x > 0 ? -1 : 1;
        for (let i = 0; i < deep; i++) if (rand() < 0.75) opening(b, x + side * w / 2, y, z + (i - (deep - 1) / 2) * 2.7, (side * Math.PI) / 2, fine);
      }
    }
    if (detail !== 'far' && rand() < look.jharokha) { // a carved bay that hangs from the wall
      const jx = x + range(-0.25, 0.25) * w, jy = top - FLOOR * 0.55, stone = mix(cap, wall, 0.3);
      b.box('sandstone', stone, 2, 1.9, 0.9, jx, jy, front + 0.45);
      b.pane(dim ? 'lit' : 'facade', dim ? 14 : 4, '#ffffff', 1.5, 1.5, jx, jy, front + 0.92, 0);
      b.box('sandstone', stone, 2.5, 0.1, 1.4, jx, jy + 1.02, front + 0.6, 0, 0, 0.12);
      b.shape('sandstone', stone, new THREE.CylinderGeometry(0.95, 0.12, 0.9, 8), jx, jy - 1.4, front + 0.25);
      b.shape('sandstone', stone, new THREE.SphereGeometry(0.85, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.05, 0.75, 0.55), jx, jy + 1.05, front + 0.45);
    }
    if (detail !== 'far' && !tiled && rand() < 0.35) { // a drain pipe and its stain
      b.box('rust', '#8d8a80', 0.09, Math.min(h, 9), 0.09, x + w / 2 - 0.35, top - Math.min(h, 9) / 2, front + 0.08);
    }
    return { wall, skin, cap };
  }

  // ---- A roof for every flyer, with ordinary houses between them ----
  // A flyer's roof stands under the flyer, not on the grid.
  const spotAt = (x: number, z: number) => SPOTS.find((s) => Math.abs(s.x - x) < 4.5 && Math.abs(s.z - z) < 1);
  for (let row = 0; row < 3; row++) for (let i = -5; i <= 5; i++) {
    near = row ? street : ours;
    const z = -15 * row, spot = spotAt(i * 10.5, z), x = spot?.x ?? i * 10.5;
    if (i === 0 && row === 0) continue; // ours, below
    const mine = !!spot, w = mine ? 9.4 : range(8.4, 10), d = mine ? 10.8 : range(9.5, 12);
    const top = mine ? -1.3 * row : range(-6.4, -3.1) - row * 0.6;
    if (mine) {
      const s = house(x, z, w, d, top, 'near', true, true);
      parapet(near, x, top, z, w, d, s.wall, s.skin, s.cap, true);
      prop(pick<PropName>(['matka', 'marigold_pot', 'tulsi_pot']), { x: x + 3.6, y: top + 0.07, z: z + range(-3, 3), size: 1.2 });
      if (rand() < 0.6) tank(near, x + (rand() < 0.5 ? -3.2 : 3.2), top + 0.07, z - 3.4);
      for (let k = 0; k < 2; k++) person(x + (k ? -1 : 1) * range(1.4, 3.2), top + 0.07, z + range(-1, 3));
    } else {
      // Ordinary houses give way to a flyer's roof beside them.
      let left = x - w / 2, right = x + w / 2;
      for (const s of SPOTS) if (Math.abs(s.z - z) < 1) { if (s.x < x) left = Math.max(left, s.x + 4.85); else right = Math.min(right, s.x - 4.85); }
      house((left + right) / 2, z, right - left, d, top, 'near');
    }
  }

  // ---- The rest of the town ----
  near = street;
  const reach = tier === 'low' ? -150 : tier === 'medium' ? -215 : -260;
  let landmark = 0;
  for (let row = 0, z = -39; z > reach; row++) {
    const d = range(8.5, 12.5), wide = 70 + -z * 0.62, detail: Detail = z > -62 ? 'near' : z > -120 ? 'mid' : 'far';
    for (let x = -wide + range(0, 6); x < wide;) {
      const w = range(6.5, 13), cx = x + w / 2, cz = z - d / 2 + range(-0.6, 0.6);
      x += w + range(0.1, 0.7);
      if (rand() < 0.05) { prop(pick<PropName>(['neem_tree', 'gulmohar_tree', 'banyan_tree']), { x: cx, y: GROUND + 2, z: cz, turn: rand() * 7, size: range(0.95, 1.35) }); continue; }
      const tall = rand() < 0.12 ? range(-1, 2.5) : range(-9, -2.4);
      if (row % 3 === 1 && landmark < 5 && rand() < 0.07) {
        landmark++;
        house(cx, cz, w, d, -6, detail, true, true);
        if (t.style === 'himal') pagoda(batch, cx, -6, cz, 2.6);
        else if (t.style === 'mughal') { dome(batch, cx, -6, cz, 2.6, '#d8c4a2'); for (const s of [-1, 1]) { batch.shape('plaster', '#d9ccb2', new THREE.CylinderGeometry(0.55, 0.75, 9, 12), cx + s * 4.2, -1.5, cz); dome(batch, cx + s * 4.2, 3, cz, 0.55, '#d8c4a2'); } }
        else shikhara(batch, cx, -6, cz, 2.1, t.style === 'rajasthan' ? '#d3a27a' : '#d8c8a8');
        continue;
      }
      house(cx, cz, w, d, tall, detail);
    }
    const gap = row % 3 === 2 ? 7 : range(1.2, 2.6);
    if (gap > 5) {
      batch.box('street', '#a4988a', wide * 2, 0.1, gap - 1, 0, GROUND + 0.05, z - d - gap / 2);
      for (let i = 0; i < 5; i++) {
        const x = range(-wide, wide) * 0.8, k = rand(), at = { x, y: GROUND + 0.1, z: z - d - gap / 2 };
        if (k < 0.45) prop('auto_rickshaw', { ...at, turn: rand() < 0.5 ? 0 : Math.PI, size: 1.1 });
        else if (k < 0.65) prop('chai_stall', { ...at, z: at.z - 1.5, size: 1.1 });
        else prop(pick<PropName>(['palm_tree', 'neem_tree']), { ...at, turn: rand() * 7 });
      }
    }
    z -= d + gap;
  }
  batch.box('soil', '#a08a72', 1400, 1, 1000, 0, GROUND - 0.5, 0.5 - 500);
  for (let i = 0; i < (tier === 'low' ? 20 : 48); i++) prop(pick<PropName>(t.style === 'himal' ? ['neem_tree', 'banyan_tree'] : ['neem_tree', 'palm_tree', 'gulmohar_tree', 'banyan_tree']), { x: (rand() < 0.5 ? -1 : 1) * range(26, 170), y: GROUND + range(0, 4), z: range(-50, reach), turn: rand() * 7, size: range(0.9, 1.6) });

  // Poles and power lines, and strings of paper flags.
  for (let i = 0; i < 4; i++) {
    const z = -8 - i * 15 + range(-0.5, 0.5), y = range(-1.6, 0.4) - i * 0.9;
    let last: THREE.Vector3 | null = null;
    for (let x = -58 + range(0, 8); x < 60; x += range(21, 26)) {
      if (Math.abs(x) < 7) x = 7.5;
      near.box('concrete', '#8e8a82', 0.2, y - GROUND, 0.2, x, (y + GROUND) / 2, z);
      near.box('rust', '#7d776d', 1.5, 0.08, 0.08, x, y - 0.35, z);
      for (const s of [-0.6, 0, 0.6]) if (last) wires.push([new THREE.Vector3(last.x + s, last.y - 0.3, last.z), new THREE.Vector3(x + s, y - 0.3, z)]);
      last = new THREE.Vector3(x, y, z);
    }
  }
  for (let s = 0; s < 7; s++) {
    const x = range(-40, 34), z = range(-24, -58), span = range(9, 16), y = range(-3.5, -1.2);
    wires.push([new THREE.Vector3(x, y + 0.12, z), new THREE.Vector3(x + span, y + 0.12, z)]);
    for (let i = 1; i < span / 0.42; i++) { const k = (i * 0.42) / span; near.box('cloth', CLOTHS[i % CLOTHS.length], 0.24, 0.3, 0.015, x + k * span, y - Math.sin(k * Math.PI) * span * 0.045, z, range(-0.4, 0.4), Math.PI / 4); }
  }

  // ---- Our own terrace: everything here is seen from a few steps away ----
  near = ours;
  const floor: MaterialName = t.style === 'rajasthan' ? 'sandstone' : t.id % 3 === 0 ? 'tiles' : t.id % 3 === 1 ? 'mosaic' : 'tiles';
  const skin = look.skins[0][0], wall = mix(t.walls[0], '#e9dfcb', 0.25), cap = look.cap[0], X = 4.7, F = -4.6, B = 5.6;
  near.box(skin, wall, X * 2, 16, B - F, 0, -8.08, (B + F) / 2);
  near.box(floor, floor === 'tiles' ? '#cbb098' : '#c9b096', X * 2 - 0.2, 0.12, B - F - 0.2, 0, 0, (B + F) / 2);
  const rail = (x0: number, z0: number, x1: number, z1: number) => { // worn parapet: plinth, pierced screen, coping
    const long = Math.hypot(x1 - x0, z1 - z0), along = Math.abs(x1 - x0) > 0.1, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    const piece = (kind: MaterialName, tint: string, l: number, h: number, thick: number, at: number, y: number) => near.box(kind, tint, along ? l : thick, h, along ? thick : l, along ? mx + at : mx, y, along ? mz : mz + at);
    piece(skin, wall, long, 0.3, 0.26, 0, 0.21);
    for (let i = 0; i <= Math.floor(long / 0.3); i++) { const at = -long / 2 + i * 0.3; piece(skin, wall, i % 7 ? 0.1 : 0.34, 0.42, 0.18, at, 0.56); if (i % 7) piece(skin, wall, 0.2, 0.07, 0.14, at + 0.15, 0.56 + (i % 2 ? 0.08 : -0.08)); }
    piece(skin, wall, long, 0.12, 0.26, 0, 0.8);
    piece('concrete', cap, long + 0.1, 0.09, 0.44, 0, 0.9);
    near.shade(along ? long : 1, along ? 1 : long, mx, 0.075, mz);
  };
  rail(-X, F, X, F); rail(-X, F, -X, B); rail(X, F, X, B); rail(-X, B, X, B);
  for (const [px, pz] of [[-X, F], [X, F], [0, F], [-X, B], [X, B], [0, B]]) {
    near.box(skin, wall, 0.5, 1.15, 0.5, px, 0.6, pz);
    near.box('concrete', cap, 0.62, 0.1, 0.62, px, 1.2, pz);
    near.shape('sandstone', cap, new THREE.LatheGeometry([[0.01, 0], [0.16, 0.02], [0.1, 0.08], [0.19, 0.2], [0.13, 0.33], [0.02, 0.42]].map(([a, b]) => new THREE.Vector2(a, b)), 14), px, 1.25, pz);
  }
  const speaker = (x: number, z: number, turn: number) => { // rented for the day, still playing
    near.box('flat', '#17181b', 0.62, 1.15, 0.5, x, 0.64, z, turn);
    for (const [y, r] of [[0.42, 0.24], [0.9, 0.15]]) {
      const front = new THREE.CylinderGeometry(r, r * 0.9, 0.05, 22).rotateX(Math.PI / 2).translate(0, 0, 0.26).rotateY(turn);
      near.shape('metal', '#4a4d52', front, x, y, z);
      near.shape('flat', '#0b0b0d', new THREE.ConeGeometry(r * 0.8, 0.06, 20).rotateX(-Math.PI / 2).translate(0, 0, 0.285).rotateY(turn), x, y, z);
    }
    near.shade(0.9, 0.8, x, 0.075, z);
  };
  speaker(-4.1, -0.9, 1.1);
  tank(ours, 3.5, 0.06, 4.4);
  near.box('wood', '#8f6b47', 1.5, 0.05, 0.6, 3.1, 0.62, -3.75); // low table with snacks
  for (const dx of [-0.65, 0.65]) for (const dz of [-0.22, 0.22]) near.box('wood', '#7a5a3c', 0.05, 0.56, 0.05, 3.1 + dx, 0.34, -3.75 + dz);
  near.shade(1.6, 0.8, 3.1, 0.075, -3.75);
  for (const [dx, tint] of [[-0.42, '#d08a2c'], [0.1, '#7a4a24']] as const) { // laddu, and til chikki, on steel plates
    near.shape('metal', '#c9ccce', new THREE.CylinderGeometry(0.19, 0.16, 0.03, 20), 3.1 + dx, 0.66, -3.75);
    for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.035 * Math.sqrt(i) + 0.01; if (dx < 0) near.shape('soil', tint, new THREE.SphereGeometry(0.042, 10, 8), 3.1 + dx + Math.cos(a) * r, 0.71 + (i < 3 ? 0.05 : 0), -3.75 + Math.sin(a) * r); else near.box('soil', tint, 0.08, 0.025, 0.08, 3.1 + dx + Math.cos(a) * r, 0.69 + (i % 3) * 0.026, -3.75 + Math.sin(a) * r, a); }
  }
  for (let i = 0; i < 3; i++) near.shape('metal', '#cfd2d4', new THREE.CylinderGeometry(0.045, 0.035, 0.11, 14), 3.55 + (i % 2) * 0.13, 0.7, -3.85 + i * 0.1);
  const firki = (x: number, y: number, z: number, turn: number, thread: string) => { // spare reels
    const lay = (g: THREE.BufferGeometry) => g.rotateZ(Math.PI / 2).rotateY(turn);
    near.shape('cloth', thread, lay(new THREE.CylinderGeometry(0.1, 0.1, 0.24, 18)), x, y + 0.16, z);
    for (const s of [-1, 1]) { const o = new THREE.Vector3(s * 0.14, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), turn); near.shape('wood', '#a87b4c', lay(new THREE.CylinderGeometry(0.16, 0.16, 0.025, 20)), x + o.x, y + 0.16, z + o.z); near.shape('wood', '#8a6238', lay(new THREE.CylinderGeometry(0.02, 0.026, 0.2, 8)), x + o.x * 1.75, y + 0.16, z + o.z * 1.75); }
  };
  firki(-1.6, 0.06, -3.9, 0.4, '#e0357c'); firki(-1.05, 0.06, -4.05, -0.5, '#3f8fd0'); firki(2.75, 0.64, -3.65, 0.9, '#e8a020');
  prop('matka', { x: -2.7, y: 0.06, z: -4.05, size: 1.25 }); prop('matka', { x: -2.25, y: 0.06, z: -4.15, turn: 2, size: 1 }); prop('stool', { x: 1.5, y: 0.06, z: -3.6, turn: 0.4 });
  prop('marigold_pot', { x: 4.2, y: 0.06, z: -4.1, size: 1.15 }); prop('tulsi_pot', { x: -4.2, y: 0.06, z: -3.9, size: 1.2 }); prop('marigold_pot', { x: 4.2, y: 0.06, z: -1.6 }); prop('lota', { x: 1.2, y: 0.95, z: F, size: 1 });
  prop('tulsi_pot', { x: 0.9, y: 0.06, z: 5, size: 1.2 }); prop('marigold_pot', { x: 1.7, y: 0.06, z: 5.05, size: 1.1 }); prop('matka', { x: -4.1, y: 0.06, z: 3.2, size: 1.2 });
  if (dim) for (let x = -4; x <= 4; x += 0.8) { prop('diya_unlit', { x, y: 0.95, z: F, turn: rand() * 7, size: 1.2 }); near.shape('glow', '#ffc25c', new THREE.SphereGeometry(0.028, 6, 5).scale(0.8, 1.6, 0.8), x, 1.03, F); lamps.push(new THREE.Vector3(x, 1.05, F)); }
  // Friends on our own roof stand at the sides, never in front of a rival.
  people.unshift({ x: -4.05, y: 0.06, z: -1.75, who: t.id % 8, tall: 1.7, phase: 0.2 }, { x: 4.0, y: 0.06, z: -1.7, who: (t.id + 3) % 8, tall: 1.66, flip: true, phase: 0.5 });
  if (night) for (let i = 0; i < 40; i++) lamps.push(new THREE.Vector3(range(-60, 60), range(-7, -2), range(-20, -110)));

  /** Spare kites leaning on the wall: painted by the kite factory, not part of the merged town. */
  const spare = [{ x: -0.7, y: 0.62, z: F + 0.3, lean: -0.35, turn: 0.1 }, { x: 0.55, y: 0.58, z: F + 0.34, lean: -0.42, turn: -0.2 }, { x: 2, y: 0.6, z: F + 0.28, lean: -0.3, turn: 0.25 }];
  // Everything loose in the street is there a second time too, behind us.
  const behind = <P extends { x: number; z: number }>(list: P[], turn: (p: P) => P) => list.push(...list.filter((p) => p.z < -7).map(turn));
  const round = (p: THREE.Vector3) => new THREE.Vector3(-p.x, p.y, 1 - p.z);
  for (const list of props.values()) behind(list, (p) => ({ ...p, x: -p.x, z: 1 - p.z, turn: (p.turn ?? 0) + Math.PI }));
  behind(people, (p) => ({ ...p, x: -p.x, z: 1 - p.z, who: (p.who + 3) % 8 }));
  behind(lamps, round);
  wires.push(...wires.filter(([p]) => p.z < -7).map(([p, q]) => [round(p), round(q)] as [THREE.Vector3, THREE.Vector3]));
  return { far: batch, ours, street, props, people, wires, lamps, spare };
}
