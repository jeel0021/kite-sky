import type { Design, Sticker } from './data';

type G = CanvasRenderingContext2D;
/** Paper cut-outs for the designer. Each is drawn in a box from -1 to 1. */
const STICKERS: Record<Exclude<Sticker, ''>, (g: G) => void> = {
  star: (g) => { for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 - Math.PI / 2, r = i % 2 ? 0.42 : 1; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } },
  heart: (g) => { g.moveTo(0, 0.9); g.bezierCurveTo(-1.5, -0.1, -0.7, -1.2, 0, -0.45); g.bezierCurveTo(0.7, -1.2, 1.5, -0.1, 0, 0.9); },
  lotus: (g) => { for (const a of [-1.1, -0.55, 0, 0.55, 1.1]) { g.moveTo(0, 0.7); g.quadraticCurveTo(Math.sin(a - 0.35) * 1.1, 0.7 - Math.cos(a - 0.35) * 1.1, Math.sin(a) * 1.5, 0.7 - Math.cos(a) * 1.5); g.quadraticCurveTo(Math.sin(a + 0.35) * 1.1, 0.7 - Math.cos(a + 0.35) * 1.1, 0, 0.7); } },
  bird: (g) => { g.moveTo(-1, -0.25); g.quadraticCurveTo(-0.45, -0.75, 0, 0); g.quadraticCurveTo(0.45, -0.75, 1, -0.25); g.quadraticCurveTo(0.5, -0.3, 0.1, 0.5); g.lineTo(-0.1, 0.5); g.quadraticCurveTo(-0.5, -0.3, -1, -0.25); },
  bolt: (g) => { for (const [x, y] of [[0.25, -1], [-0.6, 0.15], [-0.05, 0.15], [-0.3, 1], [0.6, -0.2], [0.05, -0.2]]) g.lineTo(x, y); },
  eye: (g) => { g.moveTo(-1, 0); g.quadraticCurveTo(0, -1, 1, 0); g.quadraticCurveTo(0, 1, -1, 0); g.moveTo(0.35, 0); g.arc(0, 0, 0.35, 0, 7); },
};

/** Paint a kite face. The same canvas is used in 3D and in the shop and designer. */
export function paintKite(design: Design, size = 256, done?: () => void): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const s = size, h = s / 2, wing = s * 0.459;
  const diamond = () => { g.beginPath(); g.moveTo(h, 0); g.lineTo(s, wing); g.lineTo(h, s); g.lineTo(0, wing); g.closePath(); };
  const finish = () => {
    if (design.sticker) {
      g.save(); g.translate(h, s * 0.36); g.scale(s * 0.13, s * 0.13);
      g.beginPath(); STICKERS[design.sticker](g); g.closePath();
      g.fillStyle = '#fff8e7'; g.lineWidth = 0.16; g.strokeStyle = 'rgba(70,30,20,.8)'; g.stroke(); g.fill('evenodd'); g.restore();
    }
    // creases and pasted seams of tissue paper
    g.lineWidth = s * 0.004;
    for (let i = 0; i < 16; i++) {
      const x = ((i * 73) % 100) / 100 * s, y = ((i * 41) % 100) / 100 * s, a = i * 1.7;
      g.strokeStyle = i % 2 ? 'rgba(255,255,255,.12)' : 'rgba(40,20,10,.08)';
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * s * 0.3, y + Math.sin(a) * s * 0.3); g.stroke();
    }
    for (const [w, colour] of [[0.022, 'rgba(50,28,12,.45)'], [0.011, '#b98d56']] as const) { // bamboo spine and bow, with its shadow
      g.strokeStyle = colour; g.lineWidth = s * w;
      g.beginPath(); g.moveTo(h, 0); g.lineTo(h, s); g.moveTo(0, wing); g.quadraticCurveTo(h, -s * 0.13, s, wing); g.stroke();
    }
    if (design.text) {
      g.font = `bold ${s * 0.12}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = s * 0.03; g.strokeStyle = '#000a'; g.fillStyle = '#fff';
      g.strokeText(design.text, h, h * 1.24, s * 0.52); g.fillText(design.text, h, h * 1.24, s * 0.52);
    }
    g.restore();
  };
  g.save(); diamond(); g.clip();
  g.fillStyle = design.a; g.fillRect(0, 0, s, s);
  g.fillStyle = design.b;
  if (design.pattern === 'split') g.fillRect(h, 0, h, s);
  if (design.pattern === 'diamond') { g.beginPath(); g.moveTo(h, s * 0.22); g.lineTo(s * 0.75, h * 0.92); g.lineTo(h, s * 0.75); g.lineTo(s * 0.25, h * 0.92); g.fill(); }
  if (design.pattern === 'stripes') for (let i = 0; i < 5; i++) g.fillRect(0, s * (0.1 + i * 0.2), s, s * 0.09);
  if (design.pattern === 'moon') { g.beginPath(); g.arc(h, h, s * 0.2, 0, 7); g.fill(); g.fillStyle = design.a; g.beginPath(); g.arc(h + s * 0.09, h - s * 0.04, s * 0.17, 0, 7); g.fill(); }
  if (design.pattern === 'checks') for (let i = 0; i < 8; i++) for (let j = i % 2; j < 8; j += 2) g.fillRect((i * s) / 8, (j * s) / 8, s / 8, s / 8);
  if (design.pattern === 'sun') { for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6; g.beginPath(); g.moveTo(h, h); g.arc(h, h, s * 0.36, a, a + 0.24); g.fill(); } g.beginPath(); g.arc(h, h, s * 0.13, 0, 7); g.fill(); }
  if (design.photo) {
    const img = new Image();
    img.onload = () => { g.drawImage(img, s * 0.1, s * 0.1, s * 0.8, s * 0.8); finish(); done?.(); };
    img.onerror = () => { finish(); done?.(); };
    img.src = design.photo;
  } else finish();
  return c;
}
