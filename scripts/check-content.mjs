import console from 'node:console';
import { URL } from 'node:url';

import { readFileSync } from 'node:fs';
import { portfolio } from '../src/content/portfolio.ts';
import { smallImage } from '../src/content/schema.ts';

if (portfolio.photo) {
  const file = new URL(`../public${portfolio.photo}`, import.meta.url);
  if (readFileSync(file).length === 0) throw new Error('The supplied profile photo is empty.');
}

if (portfolio.resumePdf) {
  const file = new URL(`../public${portfolio.resumePdf}`, import.meta.url);
  const header = readFileSync(file).subarray(0, 5).toString('ascii');
  if (header !== '%PDF-') throw new Error('The supplied resume is not a PDF.');
}

/** Width and height from a PNG or lossy WebP header. */
function imageSize(bytes) {
  if (bytes.length >= 30) {
    const at = (start, end) => bytes.subarray(start, end).toString('latin1');
    if (bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' && at(12, 16) === 'IHDR') return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
    if (at(0, 4) === 'RIFF' && at(8, 16) === 'WEBPVP8 ') return [bytes.readUInt16LE(26) & 0x3fff, bytes.readUInt16LE(28) & 0x3fff];
  }
  return null;
}

const maxImageBytes = 180 * 1024;
for (const { slug, image, gallery } of portfolio.projects) {
  for (const item of [image, ...gallery]) {
    if (!item) continue;
    const small = smallImage(item);
    const files = [[item.src, item.width, item.height], ...(small ? [[small, item.width / 2, item.height / 2]] : [])];
    for (const [src, width, height] of files) {
      const bytes = readFileSync(new URL(`../public${src}`, import.meta.url));
      const size = imageSize(bytes);
      if (!size) throw new Error(`${src} for ${slug} is not a PNG or lossy WebP file.`);
      if (size[0] !== width || size[1] !== height) throw new Error(`Declared image dimensions for ${slug} do not match ${src}.`);
      if (bytes.length > maxImageBytes) throw new Error(`${src} is over 180 KB.`);
    }
  }
}

console.log('Portfolio content passed validation.');
