#!/usr/bin/env node
/**
 * Kinetix — Multi-Platform Desktop Icon Generator
 * Produces:
 *   - resources/icon.png (512x512 RGBA PNG for Electron BrowserWindow, Linux AppImage & macOS DMG)
 *   - public/icon.png    (512x512 RGBA PNG for Web/Renderer assets)
 *   - resources/icon.ico (256x256 PNG-encoded Windows ICO for NSIS installer)
 */

const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { execSync } = require('node:child_process');

const rootDir = path.resolve(__dirname, '..');
const svgPath = path.join(rootDir, 'resources', 'icon.svg');
const png512Path = path.join(rootDir, 'resources', 'icon.png');
const publicPngPath = path.join(rootDir, 'public', 'icon.png');
const ico256Path = path.join(rootDir, 'resources', 'icon.ico');

// CRC32 Lookup Table for PNG chunk encoding
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type, data) {
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function lerp(a, b, t) {
  return a + (b - a) * clamp(t, 0, 1);
}

function lerpColor(c1, c2, t) {
  return [
    Math.round(lerp(c1[0], c2[0], t)),
    Math.round(lerp(c1[1], c2[1], t)),
    Math.round(lerp(c1[2], c2[2], t)),
  ];
}

// Signed Distance Functions (in 512x512 coordinate space)
function sdRoundedBox(px, py, cx, cy, hw, hh, r) {
  const qx = Math.abs(px - cx) - hw + r;
  const qy = Math.abs(py - cy) - hh + r;
  const outDist = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  const inDist = Math.min(Math.max(qx, qy), 0);
  return outDist + inDist - r;
}

function sdSegment(px, py, ax, ay, bx, by, r) {
  const pax = px - ax;
  const pay = py - ay;
  const bax = bx - ax;
  const bay = by - ay;
  const h = clamp((pax * bax + pay * bay) / (bax * bax + bay * bay), 0, 1);
  return Math.hypot(pax - bax * h, pay - bay * h) - r;
}

function renderKinetixIconPng(size) {
  const scale = 512 / size;
  const rawScanlines = Buffer.alloc(size * (size * 4 + 1));

  const bgStart = [11, 17, 32];
  const bgMid = [17, 28, 56];
  const bgEnd = [30, 27, 75];

  const cyanStart = [56, 189, 248];
  const cyanEnd = [79, 70, 229];

  const purpleStart = [192, 132, 252];
  const purpleEnd = [99, 102, 241];

  const emeraldStart = [52, 211, 153];
  const emeraldEnd = [6, 182, 212];

  for (let y = 0; y < size; y++) {
    const rowOffset = y * (size * 4 + 1);
    rawScanlines[rowOffset] = 0; // Filter type 0 (None)

    for (let x = 0; x < size; x++) {
      const px = (x + 0.5) * scale;
      const py = (y + 0.5) * scale;
      const diagT = (px + py) / 1024;

      // 1. Squircle Base
      const dBase = sdRoundedBox(px, py, 256, 256, 236, 236, 112);
      if (dBase > 1.5) {
        const idx = rowOffset + 1 + x * 4;
        rawScanlines[idx] = 0;
        rawScanlines[idx + 1] = 0;
        rawScanlines[idx + 2] = 0;
        rawScanlines[idx + 3] = 0;
        continue;
      }

      const baseAlpha = clamp(1.0 - dBase, 0, 1);
      let rgb =
        diagT < 0.5
          ? lerpColor(bgStart, bgMid, diagT * 2)
          : lerpColor(bgMid, bgEnd, (diagT - 0.5) * 2);

      // Subtle rim glow near squircle border
      if (dBase > -10) {
        const rimFactor = clamp((dBase + 10) / 10, 0, 1) * 0.65;
        const rimCol = lerpColor(cyanStart, emeraldStart, diagT);
        rgb = lerpColor(rgb, rimCol, rimFactor);
      }

      // Subtle radial glow in center
      const centerDist = Math.hypot(px - 256, py - 256);
      if (centerDist < 200) {
        const glowT = Math.pow(1 - centerDist / 200, 2) * 0.18;
        rgb = lerpColor(rgb, [56, 189, 248], glowT);
      }

      // 2. Kinetix "K" + High-Speed Chevron + Subtitle Bars
      const dPillar = sdSegment(px, py, 152, 136, 152, 284, 24);
      const dUpperWing = sdSegment(px, py, 210, 224, 336, 134, 21);
      const dLowerWing = sdSegment(px, py, 206, 226, 336, 326, 21);
      const dChevronL = sdSegment(px, py, 172, 328, 256, 404, 18);
      const dChevronR = sdSegment(px, py, 256, 404, 340, 328, 18);
      const dChevron = Math.min(dChevronL, dChevronR);

      const dSubFa = sdRoundedBox(px, py, 222, 443, 46, 7, 7);
      const dSubEn = sdRoundedBox(px, py, 310, 443, 26, 7, 7);

      // Upper Wing (Purple gradient)
      if (dUpperWing < 1.2) {
        const cov = clamp(1.0 - dUpperWing, 0, 1);
        const col = lerpColor(purpleStart, purpleEnd, (py - 110) / 150);
        rgb = lerpColor(rgb, col, cov);
      }

      // Lower Wing & Left Pillar (Electric Cyan-to-Blue gradient)
      const dMainK = Math.min(dPillar, dLowerWing);
      if (dMainK < 1.2) {
        const cov = clamp(1.0 - dMainK, 0, 1);
        const col = lerpColor(cyanStart, cyanEnd, (py - 110) / 240);
        rgb = lerpColor(rgb, col, cov);
      }

      // High-Speed Download Chevron (Emerald-to-Cyan gradient)
      if (dChevron < 1.2) {
        const cov = clamp(1.0 - dChevron, 0, 1);
        const col = lerpColor(emeraldStart, emeraldEnd, (px - 170) / 170);
        rgb = lerpColor(rgb, col, cov);
      }

      // Auto-Subtitle Track Indicator Bars (FA + EN)
      if (dSubFa < 1.2) {
        const cov = clamp(1.0 - dSubFa, 0, 1);
        const col = lerpColor(emeraldStart, emeraldEnd, (px - 176) / 92);
        rgb = lerpColor(rgb, col, cov);
      }
      if (dSubEn < 1.2) {
        const cov = clamp(1.0 - dSubEn, 0, 1);
        const col = lerpColor(purpleStart, purpleEnd, (px - 284) / 52);
        rgb = lerpColor(rgb, col, cov);
      }

      const idx = rowOffset + 1 + x * 4;
      rawScanlines[idx] = rgb[0];
      rawScanlines[idx + 1] = rgb[1];
      rawScanlines[idx + 2] = rgb[2];
      rawScanlines[idx + 3] = Math.round(baseAlpha * 255);
    }
  }

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // 8-bit depth
  ihdr[9] = 6; // RGBA color type
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressedData = zlib.deflateSync(rawScanlines, { level: 9 });
  return Buffer.concat([
    signature,
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', compressedData),
    makePngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function wrapPngInIco(png256Buffer) {
  // Standard Windows ICO header (6 bytes) + 1 Directory Entry (16 bytes) + PNG payload
  const header = Buffer.alloc(22);
  header.writeUInt16LE(0, 0); // Reserved
  header.writeUInt16LE(1, 2); // Type 1 = ICO
  header.writeUInt16LE(1, 4); // 1 image entry

  header[6] = 0; // Width 256 (encoded as 0)
  header[7] = 0; // Height 256 (encoded as 0)
  header[8] = 0; // Color palette
  header[9] = 0; // Reserved
  header.writeUInt16LE(1, 10); // Color planes
  header.writeUInt16LE(32, 12); // 32 bits per pixel
  header.writeUInt32LE(png256Buffer.length, 14); // Size of PNG data
  header.writeUInt32LE(22, 18); // Offset of PNG data

  return Buffer.concat([header, png256Buffer]);
}

function main() {
  fs.mkdirSync(path.dirname(png512Path), { recursive: true });
  fs.mkdirSync(path.dirname(publicPngPath), { recursive: true });

  // Try system rsvg-convert first if installed; otherwise use built-in SDF rasterizer
  let usedSystemSvg = false;
  try {
    execSync(`rsvg-convert -w 512 -h 512 "${svgPath}" -o "${png512Path}"`, {
      stdio: 'ignore',
    });
    usedSystemSvg = fs.existsSync(png512Path) && fs.statSync(png512Path).size > 1000;
  } catch {
    usedSystemSvg = false;
  }

  if (!usedSystemSvg) {
    const png512 = renderKinetixIconPng(512);
    fs.writeFileSync(png512Path, png512);
  }

  fs.copyFileSync(png512Path, publicPngPath);

  const png256 = renderKinetixIconPng(256);
  const icoBuf = wrapPngInIco(png256);
  fs.writeFileSync(ico256Path, icoBuf);

  console.log(`[generate-icons] Generated Kinetix icons:
  - ${png512Path} (${fs.statSync(png512Path).size} bytes)
  - ${publicPngPath} (${fs.statSync(publicPngPath).size} bytes)
  - ${ico256Path} (${fs.statSync(ico256Path).size} bytes)`);
}

main();
