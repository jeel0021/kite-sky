// Cut the dark slivers left between a kite's paper edge and its diamond outline. Safe to run again.
import { readdirSync } from 'node:fs';
import sharp from 'sharp';
const dir = new URL('../public/art/', import.meta.url).pathname, DEPTH = 18;
for (const f of readdirSync(dir).filter((x) => /^kite-.*\.webp$/.test(x))) {
  const { data, info } = await sharp(dir + f).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info, depth = new Int16Array(w * h).fill(-1), queue = [];
  for (let i = 0; i < w * h; i++) if (data[i * 4 + 3] < 128) { depth[i] = 0; queue.push(i); }
  let cut = 0;
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q];
    if (depth[i] >= DEPTH) continue;
    for (const j of [i - 1, i + 1, i - w, i + w]) {
      if (j < 0 || j >= w * h || depth[j] >= 0) continue;
      if (Math.max(data[j * 4], data[j * 4 + 1], data[j * 4 + 2]) > 42) continue;
      depth[j] = depth[i] + 1; data[j * 4 + 3] = 0; cut++; queue.push(j);
    }
  }
  await sharp(data, { raw: { width: w, height: h, channels: 4 } }).webp({ quality: 84 }).toFile(`${dir}${f}`);
  console.log(f, cut, 'pixels cut');
}
