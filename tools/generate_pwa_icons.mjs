#!/usr/bin/env node
// 生成 PWA 图标（零第三方依赖，纯 Node）。
//
// 用法：node tools/generate_pwa_icons.mjs
//
// 原理：
//   1. 手写一个最小 PNG 编码器（zlib deflate + CRC32，8 位 RGBA）。
//   2. 图标画面与 public/branding/53-logo-icon.svg 同源：钴蓝渐变圆角方块 + 白色 “5” + 薄荷绿 “3”。
//      路径用三次贝塞尔展开成折线，再用“点到折线的距离”（有向距离场 SDF）算每个像素的覆盖率，
//      所以边缘是解析抗锯齿的（再做 2×2 超采样），小尺寸下也干净。
//   3. 输出：
//        public/icons/icon-192.png             192×192   any（圆角、透明角）
//        public/icons/icon-512.png             512×512   any（圆角、透明角）
//        public/icons/icon-maskable-512.png    512×512   maskable（满版、内容缩到安全区）
//        public/icons/apple-touch-icon-180.png 180×180   iOS 主屏幕（满版不透明，iOS 自己切圆角）
//        public/icons/badge-96.png              96×96    通知 badge（纯白剪影、透明底，安卓会自己着色）
//   脚本可重复运行，结果逐字节一致（没有随机数、没有时间戳）。

import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const OUT_DIR = join(ROOT, 'public', 'icons');

// ---------- 画布与品牌色（与 branding/53-logo-icon.svg 一致） ----------
const VIEW = 160; // 品牌 SVG 的 viewBox 是 160×160，这里沿用同一套坐标
const STROKE = 13; // 品牌 SVG 的 stroke-width
const BG_FROM = [0x3d, 0x70, 0xff]; // #3D70FF 钴蓝（渐变起点，左上）
const BG_TO = [0x15, 0x2e, 0xa6]; // #152EA6 深钴蓝（渐变终点，右下）
const COLOR_FIVE = [0xff, 0xff, 0xff]; // 白色 “5”
const COLOR_THREE = [0x86, 0xea, 0xd7]; // #86EAD7 薄荷绿 “3”
const ROUNDED_RADIUS = 42; // 圆角方块的圆角半径
const SUBSAMPLES = 2; // 每个像素 2×2 超采样

// ---------- 1. 最小 PNG 编码器 ----------

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) crc = CRC_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeAndData = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(typeAndData), 0);
  return Buffer.concat([length, typeAndData, crc]);
}

/**
 * 把 RGBA 像素（Uint8Array，长度 width*height*4）编码成 PNG。
 * color type 6（RGBA）、位深 8、每行 filter 0（None）。
 */
export function encodePng(width, height, rgba) {
  if (rgba.length !== width * height * 4) throw new Error('像素数据长度和宽高对不上');
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // 位深
  ihdr[9] = 6; // 颜色类型：RGBA
  ihdr[10] = 0; // 压缩方式
  ihdr[11] = 0; // 滤波方式
  ihdr[12] = 0; // 非隔行
  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * stride] = 0; // filter type 0
    Buffer.from(rgba.buffer, rgba.byteOffset + y * width * 4, width * 4).copy(raw, y * stride + 1);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

/** 读回 PNG，返回 { width, height }（给自检用）。 */
export function readPngSize(buffer) {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (buffer.length < 24 || !buffer.subarray(0, 8).equals(signature)) throw new Error('不是有效的 PNG（签名不对）');
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

// ---------- 2. “53” 的笔画：把品牌 SVG 的 path 展平成点列 ----------

/** 三次贝塞尔曲线展平（含起点，不含重复的起点）。 */
function flattenCubic(p0, p1, p2, p3, steps) {
  const points = [];
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    const u = 1 - t;
    const x = u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0];
    const y = u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1];
    points.push([x, y]);
  }
  return points;
}

/** 把 SVG 的 M / L / C 命令（绝对坐标）转成一条折线。 */
function flattenPath(commands) {
  const points = [];
  let current = [0, 0];
  for (const command of commands) {
    const [type, ...args] = command;
    if (type === 'M' || type === 'L') {
      current = [args[0], args[1]];
      points.push(current);
    } else if (type === 'C') {
      const p1 = [args[0], args[1]];
      const p2 = [args[2], args[3]];
      const p3 = [args[4], args[5]];
      points.push(...flattenCubic(current, p1, p2, p3, 28));
      current = p3;
    } else {
      throw new Error(`不认识的路径命令：${type}`);
    }
  }
  return points;
}

// 下面两条路径逐字取自 public/branding/53-logo-icon.svg（白色 5、薄荷绿 3）。
const FIVE_POINTS = flattenPath([
  ['M', 64, 42],
  ['L', 34, 42],
  ['L', 34, 72],
  ['C', 40, 70, 46, 68, 52, 68],
  ['C', 66, 68, 74, 78, 74, 92],
  ['C', 74, 106, 66, 117, 52, 117],
  ['C', 44, 117, 37, 113, 33, 107],
]);

const THREE_POINTS = flattenPath([
  ['M', 96, 43],
  ['L', 110, 43],
  ['C', 119, 43, 125, 49, 125, 58],
  ['C', 125, 67, 119, 73, 109, 74],
  ['L', 100, 74],
  ['C', 120, 75, 131, 84, 131, 97],
  ['C', 131, 108, 122, 116, 109, 116],
  ['L', 92, 116],
]);

const HALF_STROKE = STROKE / 2;

function strokeBoundingBox(points, pad) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of points) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return { minX: minX - pad, minY: minY - pad, maxX: maxX + pad, maxY: maxY + pad };
}

const FIVE_BOX = strokeBoundingBox(FIVE_POINTS, HALF_STROKE + 1);
const THREE_BOX = strokeBoundingBox(THREE_POINTS, HALF_STROKE + 1);

// 两笔合起来的几何中心：缩放时以此为中心，保证 “53” 在图标里居中。
const MARK_CENTER = (() => {
  const box = strokeBoundingBox([...FIVE_POINTS, ...THREE_POINTS], HALF_STROKE);
  return [(box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2];
})();

/** 点到线段的距离。 */
function distanceToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSquared = dx * dx + dy * dy;
  let t = lengthSquared > 0 ? ((px - ax) * dx + (py - ay) * dy) / lengthSquared : 0;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** 点到整条折线的最短距离（带包围盒剪枝）。 */
function distanceToPolyline(px, py, points, box) {
  if (px < box.minX || px > box.maxX || py < box.minY || py > box.maxY) return Infinity;
  let best = Infinity;
  for (let i = 1; i < points.length; i += 1) {
    const d = distanceToSegment(px, py, points[i - 1][0], points[i - 1][1], points[i][0], points[i][1]);
    if (d < best) best = d;
  }
  return best;
}

/** 圆角矩形的有向距离（负值在内部）。 */
function distanceToRoundedBox(px, py, x, y, width, height, radius) {
  const halfW = width / 2;
  const halfH = height / 2;
  const dx = Math.abs(px - (x + halfW)) - (halfW - radius);
  const dy = Math.abs(py - (y + halfH)) - (halfH - radius);
  const outside = Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
  const inside = Math.min(Math.max(dx, dy), 0);
  return outside + inside - radius;
}

const clamp01 = (value) => (value < 0 ? 0 : value > 1 ? 1 : value);

// ---------- 3. 画面合成 ----------

/** 某个采样点（160 坐标系）的底色：钴蓝斜向渐变 + 左上角一点柔光。 */
function backgroundColor(vx, vy) {
  const t = clamp01((vx + vy) / (2 * VIEW));
  let r = BG_FROM[0] + (BG_TO[0] - BG_FROM[0]) * t;
  let g = BG_FROM[1] + (BG_TO[1] - BG_FROM[1]) * t;
  let b = BG_FROM[2] + (BG_TO[2] - BG_FROM[2]) * t;
  // 左上柔光：让大图标不那么“平”，且不影响右下角的深色。
  const hx = vx - 44;
  const hy = vy - 32;
  const hd = Math.hypot(hx, hy) / 122;
  if (hd < 1) {
    const k = (1 - hd) * (1 - hd) * 0.22;
    r += (255 - r) * k;
    g += (255 - g) * k;
    b += (255 - b) * k;
  }
  return [r, g, b];
}

/**
 * 渲染一张图标。
 * @param {object} options
 * @param {number} options.size            输出边长（像素）
 * @param {'rounded'|'maskable'|'apple'|'badge'} options.kind  图标用途
 * @returns {Buffer} PNG 文件内容
 */
export function renderIcon({ size, kind }) {
  const isBadge = kind === 'badge';
  const isRounded = kind === 'rounded';
  const scale = kind === 'maskable' ? 0.8 : isRounded ? 1 : isBadge ? 0.96 : 0.94;
  const colorFive = isBadge ? [255, 255, 255] : COLOR_FIVE;
  const colorThree = isBadge ? [255, 255, 255] : COLOR_THREE;
  const pixelInView = VIEW / size; // 一个像素在 160 坐标系里有多大

  const rgba = new Uint8Array(size * size * 4);
  const samples = SUBSAMPLES * SUBSAMPLES;
  const subStep = 1 / SUBSAMPLES;

  for (let py = 0; py < size; py += 1) {
    for (let px = 0; px < size; px += 1) {
      // 预乘 alpha 累加器
      let accR = 0;
      let accG = 0;
      let accB = 0;
      let accA = 0;

      for (let sy = 0; sy < SUBSAMPLES; sy += 1) {
        for (let sx = 0; sx < SUBSAMPLES; sx += 1) {
          const vx = (px + (sx + 0.5) * subStep) * pixelInView;
          const vy = (py + (sy + 0.5) * subStep) * pixelInView;

          let r = 0;
          let g = 0;
          let b = 0;
          let a = 0;

          const over = (sr, sg, sb, sa) => {
            if (sa <= 0) return;
            r = sr * sa + r * (1 - sa);
            g = sg * sa + g * (1 - sa);
            b = sb * sa + b * (1 - sa);
            a = sa + a * (1 - sa);
          };

          // 3.1 底色
          if (!isBadge) {
            let cover = 1;
            if (isRounded) {
              const sd = distanceToRoundedBox(vx, vy, 0, 0, VIEW, VIEW, ROUNDED_RADIUS);
              cover = clamp01(0.5 - sd / pixelInView);
            }
            if (cover > 0) {
              const [cr, cg, cb] = backgroundColor(vx, vy);
              over(cr, cg, cb, cover);
            }
          }

          // 3.2 “53” 笔画：把采样点搬回品牌坐标系（以 MARK_CENTER 为中心缩放）
          const mx = MARK_CENTER[0] + (vx - VIEW / 2) / scale;
          const my = MARK_CENTER[1] + (vy - VIEW / 2) / scale;

          const d5 = distanceToPolyline(mx, my, FIVE_POINTS, FIVE_BOX);
          if (d5 < HALF_STROKE + pixelInView * 2) {
            const cover = clamp01(0.5 - ((d5 - HALF_STROKE) * scale) / pixelInView);
            if (cover > 0) over(colorFive[0], colorFive[1], colorFive[2], cover);
          }
          const d3 = distanceToPolyline(mx, my, THREE_POINTS, THREE_BOX);
          if (d3 < HALF_STROKE + pixelInView * 2) {
            const cover = clamp01(0.5 - ((d3 - HALF_STROKE) * scale) / pixelInView);
            if (cover > 0) over(colorThree[0], colorThree[1], colorThree[2], cover);
          }

          accR += r;
          accG += g;
          accB += b;
          accA += a;
        }
      }

      const alpha = accA / samples;
      const offset = (py * size + px) * 4;
      if (alpha > 0.0001) {
        // 累加器里是“预乘 alpha 的颜色”，这里先除回去，再转成 0–255 的直通 alpha。
        const toByte = (value) => Math.max(0, Math.min(255, Math.round(value / samples / alpha)));
        rgba[offset] = toByte(accR);
        rgba[offset + 1] = toByte(accG);
        rgba[offset + 2] = toByte(accB);
        rgba[offset + 3] = Math.round(clamp01(alpha) * 255);
      }
    }
  }

  return encodePng(size, size, rgba);
}

// ---------- 4. 要生成的文件清单 ----------

export const ICON_TARGETS = [
  { file: 'icon-192.png', size: 192, kind: 'rounded' },
  { file: 'icon-512.png', size: 512, kind: 'rounded' },
  { file: 'icon-maskable-512.png', size: 512, kind: 'maskable' },
  { file: 'apple-touch-icon-180.png', size: 180, kind: 'apple' },
  { file: 'badge-96.png', size: 96, kind: 'badge' },
];

export function generateAll() {
  mkdirSync(OUT_DIR, { recursive: true });
  const results = [];
  for (const target of ICON_TARGETS) {
    const png = renderIcon({ size: target.size, kind: target.kind });
    const outPath = join(OUT_DIR, target.file);
    writeFileSync(outPath, png);
    const check = readPngSize(png);
    if (check.width !== target.size || check.height !== target.size) {
      throw new Error(`${target.file} 生成结果尺寸不对：${check.width}×${check.height}`);
    }
    results.push({ ...target, bytes: png.length, path: outPath });
  }
  return results;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const started = Date.now();
  const results = generateAll();
  for (const item of results) {
    console.log(`  ✓ public/icons/${item.file}  ${item.size}×${item.size}  ${(item.bytes / 1024).toFixed(1)} KB  (${item.kind})`);
  }
  console.log(`已生成 ${results.length} 个 PWA 图标，用时 ${((Date.now() - started) / 1000).toFixed(1)} 秒。`);
}
