import { execFileSync } from 'node:child_process';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import manifest from "./package.json" with { type: "json" };
import deployment from "./vercel.json" with { type: "json" };
import { portfolio } from "./src/content/portfolio.ts";

function buildRevision() {
  const hosted = process.env.VERCEL_GIT_COMMIT_SHA;
  if (hosted && /^[a-f\d]{7,64}$/i.test(hosted)) return hosted;
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return null;
  }
}

const headers = Object.fromEntries(
  deployment.headers.find(({ source }) => source === '/(.*)')?.headers.map(({ key, value }) => [key, value]) ?? [],
);

/** Link previews need whole addresses. Vercel names the site's own domain; elsewhere this is the published one. */
const site = `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL ?? 'srujan-os-beta.vercel.app'}`;

/** What a chat app or social site shows for a link to any page here. The picture is a capture of the first screen. */
function linkPreview() {
  const title = portfolio.role ? `${portfolio.name}, ${portfolio.role.toLowerCase()}` : portfolio.name;
  const description = portfolio.bio ?? title;
  const properties = {
    'og:type': 'website', 'og:site_name': 'SRUJAN OS', 'og:title': title, 'og:description': description,
    'og:image': `${site}/share.jpg`, 'og:image:type': 'image/jpeg', 'og:image:width': '1200', 'og:image:height': '630',
    'og:image:alt': `${portfolio.name} in large letters over a dusk plaza, with the 3D character standing in front.`,
  };
  const names = { description, 'twitter:card': 'summary_large_image' };
  return [
    ...Object.entries(names).map(([name, content]) => ({ tag: 'meta', attrs: { name, content }, injectTo: 'head' as const })),
    ...Object.entries(properties).map(([property, content]) => ({ tag: 'meta', attrs: { property, content }, injectTo: 'head' as const })),
  ];
}

export default defineConfig({
  plugins: [
    react(),
    { name: 'link-preview', transformIndexHtml: linkPreview },
    {
      name: 'release-build-metadata',
      apply: 'build',
      generateBundle() {
        this.emitFile({
          type: 'asset',
          fileName: 'version.json',
          source: JSON.stringify({ version: manifest.version, revision: buildRevision() }) + '\n',
        });
      },
    },
  ],
  preview: { headers },
});
