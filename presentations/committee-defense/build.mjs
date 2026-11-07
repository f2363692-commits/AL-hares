// Builds the presentation into dist/ as a plain IIFE bundle (opens from file:// without a server).
import * as esbuild from 'esbuild';
import { copyFileSync, mkdirSync } from 'node:fs';

const root = import.meta.dirname;
mkdirSync(`${root}/dist`, { recursive: true });
copyFileSync(`${root}/src/index.html`, `${root}/dist/index.html`);
await esbuild.build({
  absWorkingDir: root,
  entryPoints: { app: 'src/main.js' },
  bundle: true,
  format: 'iife',
  target: ['chrome110', 'firefox115', 'safari16'],
  outdir: 'dist',
  minify: true,
  legalComments: 'eof',
  loader: { '.woff2': 'file', '.woff': 'file', '.json': 'json' },
  assetNames: 'fonts/[name]-[hash]',
  logLevel: 'info',
});
