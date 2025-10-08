#!/usr/bin/env node
// Small utility to convert PNG/JPG images in public/assets to WebP
// Usage: node scripts/convert-images.js
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const assetsDir = path.join(__dirname, '..', 'public', 'assets');

async function convertFile(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (!['.png', '.jpg', '.jpeg'].includes(ext)) return;
  const outPath = filePath.replace(ext, '.webp');
  try {
    await sharp(filePath)
      .webp({ quality: 80 })
      .toFile(outPath);
    console.log(`Converted: ${path.basename(filePath)} -> ${path.basename(outPath)}`);
  } catch (err) {
    console.error(`Failed to convert ${filePath}:`, err.message);
  }
}

async function walkDir(dir) {
  const items = fs.readdirSync(dir);
  for (const item of items) {
    const full = path.join(dir, item);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) await walkDir(full);
    else await convertFile(full);
  }
}

(async () => {
  if (!fs.existsSync(assetsDir)) {
    console.error('Assets directory not found:', assetsDir);
    process.exit(1);
  }
  await walkDir(assetsDir);
  console.log('Image conversion complete.');
})();
