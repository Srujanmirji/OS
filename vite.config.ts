import { execFileSync } from 'node:child_process';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import manifest from "./package.json" with { type: "json" };
import deployment from "./vercel.json" with { type: "json" };
import { pages } from "./src/content/pages.ts";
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
const site = `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL ?? 'www.srujanmirji.in'}`;

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** The title, description and link preview of one page. The picture is a capture of the first screen. */
function head({ path, title, description }: (typeof pages)[number]) {
  const properties = {
    'og:type': 'website', 'og:site_name': 'SRUJAN OS', 'og:title': title, 'og:description': description, 'og:url': site + path,
    'og:image': `${site}/share.jpg`, 'og:image:type': 'image/jpeg', 'og:image:width': '1200', 'og:image:height': '630',
    'og:image:alt': `${portfolio.name} in large letters over a dusk plaza, with the 3D character standing in front.`,
  };
  return [
    `<title>${escape(title)}</title>`,
    `<link rel="canonical" href="${site}${path}" />`,
    `<meta name="description" content="${escape(description)}" />`,
    '<meta name="twitter:card" content="summary_large_image" />',
    ...Object.entries(properties).map(([property, content]) => `<meta property="${property}" content="${escape(content)}" />`),
  ].join('\n    ');
}

const homeHead = head(pages[0]!);
const missingHead = `<title>Page unavailable | ${escape(portfolio.name)}</title>\n    <meta name="robots" content="noindex" />`;

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'page-heads',
      transformIndexHtml: (html) => html.replace('<!-- page head -->', () => homeHead),
      // The same app under every address, each with its own head. `cleanUrls` in vercel.json serves about.html at /about.
      generateBundle: {
        order: 'post',
        handler(_, bundle) {
          const home = bundle['index.html'];
          const html = home?.type === 'asset' ? String(home.source) : '';
          if (!html.includes(homeHead)) this.error('index.html has lost its page head.');
          const emit = (fileName: string, source: string) => { this.emitFile({ type: 'asset', fileName, source }); };
          for (const page of pages.slice(1)) emit(`${page.path.slice(1)}.html`, html.replace(homeHead, () => head(page)));
          emit('404.html', html.replace(homeHead, () => missingHead));
          emit('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map(({ path }) => `  <url><loc>${site}${path}</loc></url>`).join('\n')}\n</urlset>\n`);
          emit('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${site}/sitemap.xml\n`);
        },
      },
    },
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
