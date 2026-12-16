import console from 'node:console';
import { URL } from 'node:url';

import { readFileSync } from 'node:fs';
import { portfolio } from '../src/content/portfolio.ts';

if (portfolio.photo) {
  const file = new URL(`../public${portfolio.photo}`, import.meta.url);
  if (readFileSync(file).length === 0) throw new Error('The supplied profile photo is empty.');
}

if (portfolio.resumePdf) {
  const file = new URL(`../public${portfolio.resumePdf}`, import.meta.url);
  const header = readFileSync(file).subarray(0, 5).toString('ascii');
  if (header !== '%PDF-') throw new Error('The supplied resume is not a PDF.');
}

const pngSignature = '89504e470d0a1a0a';
for (const { slug, image } of portfolio.projects) {
  if (!image) continue;
  const file = new URL(`../public${image.src}`, import.meta.url);
  const bytes = readFileSync(file);
  if (bytes.length < 24 || bytes.subarray(0, 8).toString('hex') !== pngSignature
      || bytes.subarray(12, 16).toString('ascii') !== 'IHDR') {
    throw new Error(`Project image for ${slug} is not a PNG file.`);
  }
  if (bytes.readUInt32BE(16) !== image.width || bytes.readUInt32BE(20) !== image.height) {
    throw new Error(`Declared image dimensions for ${slug} do not match its PNG.`);
  }
}

console.log('Portfolio content passed validation.');
