import { execFileSync } from 'node:child_process';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import manifest from "./package.json" with { type: "json" };
import deployment from "./vercel.json" with { type: "json" };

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

export default defineConfig({
  plugins: [
    react(),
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
