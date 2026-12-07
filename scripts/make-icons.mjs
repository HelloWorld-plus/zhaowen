#!/usr/bin/env node
// 朝闻 · 生成应用图标（零依赖，手写 PNG 编码）
// 设计：暖色日出渐变 + 白色旭日 + 下方三条新闻条目
import { deflateSync } from "node:zlib";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = resolve(ROOT, "web/icons");

const SUN = { x: 0.5, y: 0.52, r: 0.19 };
const PANEL_Y = 0.62;
const BARS = [
  { x0: 0.2, x1: 0.8, y0: 0.685, y1: 0.735, a: 0.95 },
  { x0: 0.2, x1: 0.68, y0: 0.785, y1: 0.835, a: 0.75 },
  { x0: 0.2, x1: 0.52, y0: 0.885, y1: 0.935, a: 0.55 }
];
const TOP = [255, 180, 92];
const BOTTOM = [255, 90, 60];
const ACCENT = [255, 106, 61];
const WHITE = [255, 255, 255];

function mix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function shade(u, v) {
  let c = mix(TOP, BOTTOM, v);
  const dx = u - SUN.x;
  const dy = v - SUN.y;
  const d = Math.sqrt(dx * dx + dy * dy);
  const glow = Math.max(0, 1 - d / 0.46);
  c = mix(c, [255, 240, 210], glow * 0.38);
  if (d <= SUN.r) c = WHITE;
  if (v >= PANEL_Y) {
    c = mix(c, WHITE, 0.97);
    for (const b of BARS) {
      if (u >= b.x0 && u <= b.x1 && v >= b.y0 && v <= b.y1) c = mix(c, ACCENT, b.a);
    }
  }
  return c;
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

function encodePng(w, h, rgba) {
  const stride = w * 4 + 1;
  const raw = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) {
    raw[y * stride] = 0;
    rgba.copy(raw, y * stride + 1, y * w * 4, (y + 1) * w * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0))
  ]);
}

// 3x3 超采样抗锯齿；maskable 版本把内容缩到中心 80% 的安全区
function render(size, maskable) {
  const SS = 3;
  const rgba = Buffer.alloc(size * size * 4);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0, g = 0, b = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          let u = (px + (sx + 0.5) / SS) / size;
          let v = (py + (sy + 0.5) / SS) / size;
          if (maskable) {
            u = (u - 0.5) / 0.8 + 0.5;
            v = (v - 0.5) / 0.8 + 0.5;
          }
          const inside = u >= 0 && u <= 1 && v >= 0 && v <= 1;
          const c = inside ? shade(u, v) : mix(TOP, BOTTOM, (py + 0.5) / size);
          r += c[0]; g += c[1]; b += c[2];
        }
      }
      const n = SS * SS;
      const o = (py * size + px) * 4;
      rgba[o] = Math.round(r / n);
      rgba[o + 1] = Math.round(g / n);
      rgba[o + 2] = Math.round(b / n);
      rgba[o + 3] = 255;
    }
  }
  return encodePng(size, size, rgba);
}

await mkdir(OUT, { recursive: true });
const targets = [
  ["icon-180.png", 180, false],
  ["icon-192.png", 192, false],
  ["icon-512.png", 512, false],
  ["maskable-512.png", 512, true]
];
for (const [name, size, maskable] of targets) {
  await writeFile(resolve(OUT, name), render(size, maskable));
  console.log("生成 " + name + " (" + size + "x" + size + ")");
}
