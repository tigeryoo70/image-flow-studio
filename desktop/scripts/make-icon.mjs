// Draws the app icon (256x256 PNG): three connected nodes on a dark tile.
// No image libraries needed — pixels are computed and PNG-encoded by hand.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const S = 256;
const px = new Float32Array(S * S * 4);

const clamp = (v) => Math.max(0, Math.min(1, v));
function blend(i, [r, g, b], a) {
  const o = i * 4;
  const ia = px[o + 3] * (1 - a);
  const na = a + ia;
  if (na === 0) return;
  px[o] = (r * a + px[o] * ia) / na;
  px[o + 1] = (g * a + px[o + 1] * ia) / na;
  px[o + 2] = (b * a + px[o + 2] * ia) / na;
  px[o + 3] = na;
}
function roundRect(x, y, x0, y0, x1, y1, r) {
  const dx = Math.max(x0 + r - x, 0, x - (x1 - r));
  const dy = Math.max(y0 + r - y, 0, y - (y1 - r));
  return Math.hypot(dx, dy) - r;
}
function segDist(x, y, ax, ay, bx, by) {
  const t = clamp(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2));
  return Math.hypot(x - (ax + t * (bx - ax)), y - (ay + t * (by - ay)));
}

const bg = [0.09, 0.1, 0.13];
const green = [0.29, 0.87, 0.5];
const white = [0.93, 0.95, 0.97];
const nodes = [
  [78, 92, 26, green],
  [78, 172, 26, white],
  [182, 132, 32, green],
];

for (let y = 0; y < S; y++) {
  for (let x = 0; x < S; x++) {
    const i = y * S + x;
    const cx = x + 0.5, cy = y + 0.5;
    blend(i, bg, clamp(0.5 - roundRect(cx, cy, 8, 8, 248, 248, 56)));
    for (const [ax, ay] of nodes.slice(0, 2)) {
      const [bx, by] = nodes[2];
      blend(i, [0.55, 0.6, 0.68], clamp(0.5 - (segDist(cx, cy, ax, ay, bx, by) - 5)));
    }
    for (const [nx, ny, r, c] of nodes) {
      const d = Math.hypot(cx - nx, cy - ny);
      blend(i, c, clamp(0.5 - (d - r)));
      blend(i, bg, clamp(0.5 - (d - r * 0.42)) * (c === green ? 1 : 0.9));
    }
  }
}

// PNG encode (RGBA, 8-bit).
const raw = Buffer.alloc(S * (S * 4 + 1));
for (let y = 0; y < S; y++) {
  raw[y * (S * 4 + 1)] = 0;
  for (let x = 0; x < S * 4; x++) raw[y * (S * 4 + 1) + 1 + x] = Math.round(clamp(px[y * S * 4 + x]) * 255);
}
const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
  return Buffer.concat([len, td, c]);
};
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(S, 0); ihdr.writeUInt32BE(S, 4);
ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk("IHDR", ihdr),
  chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);

const out = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "build", "icon.png");
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, png);
console.log("icon written:", out);
