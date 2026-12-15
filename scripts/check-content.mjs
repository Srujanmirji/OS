import console from 'node:console';
import { URL } from 'node:url';

import { readFileSync } from 'node:fs';
import { portfolio } from '../src/content/portfolio.ts';

if (portfolio.resumePdf) {
  const file = new URL(`../public${portfolio.resumePdf}`, import.meta.url);
  const header = readFileSync(file).subarray(0, 5).toString('ascii');
  if (header !== '%PDF-') throw new Error('The supplied resume is not a PDF.');
}

console.log('Portfolio content passed validation.');
