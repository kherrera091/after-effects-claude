/**
 * Generates a simple cursor PNG for the add_cursor tool.
 * Run: node scripts/generate-cursor.js
 *
 * Creates a minimal macOS-style arrow cursor as a 32x32 PNG.
 * Uses raw PNG encoding (no dependencies needed).
 */

const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

function createPNG(width, height, pixels) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  function crc32(buf) {
    let c = 0xffffffff;
    const table = [];
    for (let n = 0; n < 256; n++) {
      let cc = n;
      for (let k = 0; k < 8; k++) cc = cc & 1 ? 0xedb88320 ^ (cc >>> 1) : cc >>> 1;
      table[n] = cc;
    }
    for (let i = 0; i < buf.length; i++) c = table[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  function chunk(type, data) {
    const typeBuffer = Buffer.from(type);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const combined = Buffer.concat([typeBuffer, data]);
    const crcVal = Buffer.alloc(4);
    crcVal.writeUInt32BE(crc32(combined));
    return Buffer.concat([length, combined, crcVal]);
  }

  // IHDR
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  // IDAT - raw pixel data with filter byte per row
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    raw[y * (1 + width * 4)] = 0; // no filter
    for (let x = 0; x < width; x++) {
      const srcIdx = (y * width + x) * 4;
      const dstIdx = y * (1 + width * 4) + 1 + x * 4;
      raw[dstIdx] = pixels[srcIdx];
      raw[dstIdx + 1] = pixels[srcIdx + 1];
      raw[dstIdx + 2] = pixels[srcIdx + 2];
      raw[dstIdx + 3] = pixels[srcIdx + 3];
    }
  }
  const compressed = zlib.deflateSync(raw);

  // IEND
  const iend = Buffer.alloc(0);

  return Buffer.concat([
    signature,
    chunk("IHDR", ihdr),
    chunk("IDAT", compressed),
    chunk("IEND", iend),
  ]);
}

// Draw a simple arrow cursor (32x32)
const W = 32, H = 32;
const pixels = new Uint8Array(W * H * 4); // RGBA, initialized to transparent

// Arrow shape defined as pixel coordinates
// Classic macOS pointer cursor shape
const cursorShape = [
  [0],
  [0, 1],
  [0, 1, 2],
  [0, 1, 2, 3],
  [0, 1, 2, 3, 4],
  [0, 1, 2, 3, 4, 5],
  [0, 1, 2, 3, 4, 5, 6],
  [0, 1, 2, 3, 4, 5, 6, 7],
  [0, 1, 2, 3, 4, 5, 6, 7, 8],
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  [0, 1, 2, 3, 4, 5, 6],
  [0, 1, 2, 3, 4, 5],
  [0, 1, 2, 5, 6, 7],
  [0, 1, 6, 7, 8],
  [0, 7, 8, 9],
  [8, 9, 10],
  [9, 10],
];

// Fill (white interior)
const fillShape = [
  [],
  [],
  [1],
  [1, 2],
  [1, 2, 3],
  [1, 2, 3, 4],
  [1, 2, 3, 4, 5],
  [1, 2, 3, 4, 5, 6],
  [1, 2, 3, 4, 5, 6, 7],
  [1, 2, 3, 4, 5, 6, 7, 8],
  [1, 2, 3, 4, 5],
  [1, 2, 3, 4, 5],
  [1, 2, 3, 4],
  [1, 2, 6],
  [1, 7],
  [8],
  [9],
];

function setPixel(x, y, r, g, b, a) {
  if (x < 0 || x >= W || y < 0 || y >= H) return;
  const idx = (y * W + x) * 4;
  pixels[idx] = r;
  pixels[idx + 1] = g;
  pixels[idx + 2] = b;
  pixels[idx + 3] = a;
}

// Draw outline (black)
for (let y = 0; y < cursorShape.length; y++) {
  for (const x of cursorShape[y]) {
    setPixel(x + 1, y + 1, 0, 0, 0, 255);
  }
}

// Draw fill (white)
for (let y = 0; y < fillShape.length; y++) {
  for (const x of fillShape[y]) {
    setPixel(x + 1, y + 1, 255, 255, 255, 255);
  }
}

const assetsDir = path.join(__dirname, "..", "assets");
if (!fs.existsSync(assetsDir)) fs.mkdirSync(assetsDir, { recursive: true });

const defaultCursor = createPNG(W, H, pixels);
fs.writeFileSync(path.join(assetsDir, "cursor-default.png"), defaultCursor);
console.log("Created assets/cursor-default.png");

// Create pointer cursor (hand)
const pixels2 = new Uint8Array(W * H * 4);
const pointerShape = [
  // Pointing hand cursor - simplified
  { y: 0, xs: [9, 10] },
  { y: 1, xs: [8, 9, 10, 11] },
  { y: 2, xs: [8, 9, 10, 11] },
  { y: 3, xs: [8, 9, 10, 11] },
  { y: 4, xs: [8, 9, 10, 11] },
  { y: 5, xs: [8, 9, 10, 11, 13, 14] },
  { y: 6, xs: [5, 6, 8, 9, 10, 11, 13, 14, 16, 17] },
  { y: 7, xs: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17] },
  { y: 8, xs: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17] },
  { y: 9, xs: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17] },
  { y: 10, xs: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17] },
  { y: 11, xs: [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17] },
  { y: 12, xs: [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16] },
  { y: 13, xs: [6, 7, 8, 9, 10, 11, 12, 13, 14, 15] },
  { y: 14, xs: [6, 7, 8, 9, 10, 11, 12, 13, 14, 15] },
  { y: 15, xs: [7, 8, 9, 10, 11, 12, 13, 14] },
  { y: 16, xs: [7, 8, 9, 10, 11, 12, 13, 14] },
];

for (const row of pointerShape) {
  for (const x of row.xs) {
    const idx = (row.y * W + x) * 4;
    pixels2[idx] = 255; pixels2[idx+1] = 255; pixels2[idx+2] = 255; pixels2[idx+3] = 255;
  }
}

const pointerCursor = createPNG(W, H, pixels2);
fs.writeFileSync(path.join(assetsDir, "cursor-pointer.png"), pointerCursor);
console.log("Created assets/cursor-pointer.png");
