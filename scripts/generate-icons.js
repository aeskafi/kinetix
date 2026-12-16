#!/usr/bin/env node
/**
 * Kinetix — High-Fidelity Multi-Platform Desktop Icon Generator
 * Produces crisp, transparent-background desktop icons from resources/icon-master.png:
 *   - resources/icon.png (512x512 RGBA PNG for Electron BrowserWindow, Linux AppImage & macOS)
 *   - public/icon.png    (512x512 RGBA PNG for Web/Renderer/Toolbar)
 *   - public/icon.svg    (Synced vector SVG emblem)
 *   - resources/icon.ico (Multi-resolution 256/128/64/48/32/16 Windows ICO for NSIS/Portable)
 */

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync, execSync } = require('node:child_process');

const rootDir = path.resolve(__dirname, '..');
const masterPngPath = path.join(rootDir, 'resources', 'icon-master.png');
const svgPath = path.join(rootDir, 'resources', 'icon.svg');
const publicSvgPath = path.join(rootDir, 'public', 'icon.svg');
const png512Path = path.join(rootDir, 'resources', 'icon.png');
const publicPngPath = path.join(rootDir, 'public', 'icon.png');
const icoPath = path.join(rootDir, 'resources', 'icon.ico');

function buildMultiSizeIco(entries) {
  const count = entries.length;
  const headerSize = 6 + count * 16;
  const header = Buffer.alloc(headerSize);

  header.writeUInt16LE(0, 0); // Reserved
  header.writeUInt16LE(1, 2); // Type 1 = ICO
  header.writeUInt16LE(count, 4);

  let offset = headerSize;
  const buffers = [header];

  entries.forEach((entry, idx) => {
    const dirPos = 6 + idx * 16;
    const dimByte = entry.size >= 256 ? 0 : entry.size;
    header[dirPos + 0] = dimByte;
    header[dirPos + 1] = dimByte;
    header[dirPos + 2] = 0;
    header[dirPos + 3] = 0;
    header.writeUInt16LE(1, dirPos + 4);
    header.writeUInt16LE(32, dirPos + 6);
    header.writeUInt32LE(entry.png.length, dirPos + 8);
    header.writeUInt32LE(offset, dirPos + 12);

    buffers.push(entry.png);
    offset += entry.png.length;
  });

  return Buffer.concat(buffers);
}

function resizeViaPillow(srcPng, sizes, outDir) {
  const py = `
import sys, json, os
from PIL import Image
src, out_dir, sizes_json = sys.argv[1], sys.argv[2], sys.argv[3]
img = Image.open(src).convert("RGBA")
for sz in json.loads(sizes_json):
    resized = img.resize((sz, sz), Image.Resampling.LANCZOS)
    resized.save(os.path.join(out_dir, f"icon-{sz}.png"), format="PNG", optimize=True)
`;
  try {
    execFileSync('python3', ['-c', py, srcPng, outDir, JSON.stringify(sizes)], {
      stdio: 'pipe',
      timeout: 15000,
    });
    return sizes.every((sz) => fs.existsSync(path.join(outDir, `icon-${sz}.png`)));
  } catch {
    return false;
  }
}

function resizeViaImageMagick(srcPng, sizes, outDir) {
  try {
    for (const sz of sizes) {
      execSync(
        `convert "${srcPng}" -filter Lanczos -resize ${sz}x${sz} "${path.join(outDir, `icon-${sz}.png`)}"`,
        { stdio: 'ignore' }
      );
    }
    return sizes.every((sz) => fs.existsSync(path.join(outDir, `icon-${sz}.png`)));
  } catch {
    return false;
  }
}

function main() {
  if (!fs.existsSync(masterPngPath)) {
    throw new Error(`Master icon PNG not found at ${masterPngPath}`);
  }

  fs.mkdirSync(path.dirname(publicPngPath), { recursive: true });
  if (fs.existsSync(svgPath)) {
    fs.copyFileSync(svgPath, publicSvgPath);
  }

  const sizes = [512, 256, 128, 64, 48, 32, 16];
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kinetix-icons-'));

  try {
    let engine = 'Python Pillow (Lanczos)';
    let ok = resizeViaPillow(masterPngPath, sizes, tmpDir);

    if (!ok) {
      engine = 'ImageMagick (Lanczos)';
      ok = resizeViaImageMagick(masterPngPath, sizes, tmpDir);
    }

    if (!ok) {
      throw new Error('Could not resize resources/icon-master.png (Pillow and ImageMagick unavailable)');
    }

    fs.copyFileSync(path.join(tmpDir, 'icon-512.png'), png512Path);
    fs.copyFileSync(path.join(tmpDir, 'icon-512.png'), publicPngPath);

    const icoEntries = [256, 128, 64, 48, 32, 16].map((sz) => ({
      size: sz,
      png: fs.readFileSync(path.join(tmpDir, `icon-${sz}.png`)),
    }));
    fs.writeFileSync(icoPath, buildMultiSizeIco(icoEntries));

    console.log(`[generate-icons] Built Kinetix icon suite via ${engine}:
  - ${masterPngPath} (${fs.statSync(masterPngPath).size} bytes, 1024x1024 master)
  - ${png512Path} (${fs.statSync(png512Path).size} bytes, 512x512 RGBA)
  - ${publicPngPath} (${fs.statSync(publicPngPath).size} bytes, 512x512 RGBA)
  - ${icoPath} (${fs.statSync(icoPath).size} bytes, multi-size 256/128/64/48/32/16)`);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main();
