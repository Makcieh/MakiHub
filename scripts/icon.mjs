import { PNG } from "pngjs";
import { mkdirSync, writeFileSync } from "node:fs";
mkdirSync("src-tauri/icons", { recursive: true });
function draw(size) {
  const png = new PNG({ width: size, height: size });
  const path = [
    [16, 43],
    [16, 21],
    [32, 37],
    [48, 21],
    [48, 43],
  ];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const color = [0, 0, 0, 0];
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 4; j++) {
          const X = ((x + i / 4) * 64) / size,
            Y = ((y + j / 4) * 64) / size;
          if (
            Math.hypot(
              Math.max(0, Math.abs(X - 32) - 16),
              Math.max(0, Math.abs(Y - 32) - 16),
            ) > 16
          )
            continue;
          const m = path.slice(1).some(([a, b], k) => {
            const [c, d] = path[k],
              dx = a - c,
              dy = b - d,
              t = Math.min(
                1,
                Math.max(
                  0,
                  ((X - c) * dx + (Y - d) * dy) / (dx ** 2 + dy ** 2),
                ),
              );
            return Math.hypot(X - c - t * dx, Y - d - t * dy) < 4;
          });
          const rgb = m
            ? [255, 255, 255]
            : [163 - Y * 0.94, 136 - Y * 1.3, 255];
          rgb.forEach((v, k) => (color[k] += v));
          color[3]++;
        }
      const n = color[3];
      png.data.set(
        [
          ...color.slice(0, 3).map((v) => Math.round(v / (n || 1))),
          Math.round((n * 255) / 16),
        ],
        4 * (x + y * size),
      );
    }
  return PNG.sync.write(png);
}
const sizes = [16, 32, 48, 64, 128, 256],
  header = Buffer.alloc(6 + 16 * sizes.length);
header[2] = 1;
header[4] = sizes.length;
let offset = header.length;
const imgs = sizes.map((size, i) => {
  const img = draw(size),
    p = 6 + i * 16;
  header[p] = header[p + 1] = size % 256;
  header[p + 4] = 1;
  header[p + 6] = 32;
  header.writeUInt32LE(img.length, p + 8);
  header.writeUInt32LE(offset, p + 12);
  offset += img.length;
  return img;
});
writeFileSync("src-tauri/icons/icon.ico", Buffer.concat([header, ...imgs]));
writeFileSync("src-tauri/icons/icon.png", imgs.at(-1));
