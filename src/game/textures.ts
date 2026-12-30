import type { Design } from './data';

/** Paint a kite face. The same canvas is used in 3D and in the shop and designer. */
export function paintKite(design: Design, size = 256, done?: () => void): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const s = size, h = s / 2;
  const diamond = () => { g.beginPath(); g.moveTo(h, 0); g.lineTo(s, h); g.lineTo(h, s); g.lineTo(0, h); g.closePath(); };
  const finish = () => {
    g.strokeStyle = 'rgba(60,35,15,.85)';
    g.lineWidth = s * 0.018;
    g.beginPath(); g.moveTo(h, 0); g.lineTo(h, s); g.moveTo(0, h); g.quadraticCurveTo(h, -s * 0.12, s, h); g.stroke(); // spine and bow
    if (design.text) {
      g.font = `bold ${s * 0.13}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = s * 0.03; g.strokeStyle = '#000a'; g.fillStyle = '#fff';
      g.strokeText(design.text, h, s * 0.62, s * 0.56); g.fillText(design.text, h, s * 0.62, s * 0.56);
    }
    diamond(); g.strokeStyle = '#0006'; g.lineWidth = s * 0.02; g.stroke();
  };
  g.save(); diamond(); g.clip();
  g.fillStyle = design.a; g.fillRect(0, 0, s, s);
  g.fillStyle = design.b;
  if (design.pattern === 'split') { g.fillRect(h, 0, h, s); }
  if (design.pattern === 'diamond') { g.beginPath(); g.moveTo(h, s * 0.22); g.lineTo(s * 0.78, h); g.lineTo(h, s * 0.78); g.lineTo(s * 0.22, h); g.fill(); }
  if (design.pattern === 'stripes') for (let y = s * 0.12; y < s; y += s * 0.24) g.fillRect(0, y, s, s * 0.11);
  if (design.pattern === 'checks') for (let x = 0; x < 6; x++) for (let y = 0; y < 6; y++) if ((x + y) % 2) g.fillRect((x * s) / 6, (y * s) / 6, s / 6, s / 6);
  if (design.pattern === 'moon') {
    g.beginPath(); g.arc(h, s * 0.4, s * 0.17, 0, 7); g.fill();
    g.fillStyle = design.a; g.beginPath(); g.arc(h + s * 0.07, s * 0.37, s * 0.15, 0, 7); g.fill();
    g.fillStyle = design.b; g.beginPath(); g.arc(h + s * 0.08, s * 0.4, s * 0.03, 0, 7); g.fill();
  }
  if (design.pattern === 'sun') {
    g.beginPath(); g.arc(h, h, s * 0.15, 0, 7); g.fill();
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; g.beginPath(); g.moveTo(h + Math.cos(a - 0.15) * s * 0.19, h + Math.sin(a - 0.15) * s * 0.19); g.lineTo(h + Math.cos(a) * s * 0.34, h + Math.sin(a) * s * 0.34); g.lineTo(h + Math.cos(a + 0.15) * s * 0.19, h + Math.sin(a + 0.15) * s * 0.19); g.fill(); }
  }
  finish();
  g.restore();
  if (design.photo) {
    const img = new Image();
    img.onload = () => {
      g.save(); g.beginPath(); g.arc(h, h * 0.9, s * 0.22, 0, 7); g.clip();
      const m = Math.min(img.width, img.height);
      g.drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, h - s * 0.22, h * 0.9 - s * 0.22, s * 0.44, s * 0.44);
      g.restore(); done?.();
    };
    img.src = design.photo;
  }
  return c;
}
