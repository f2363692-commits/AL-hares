// Builds the presentation into dist/ as a plain IIFE bundle (opens from file:// without a server).
import * as esbuild from 'esbuild';
import { copyFileSync, cpSync, mkdirSync } from 'node:fs';

const root = import.meta.dirname;
mkdirSync(`${root}/dist`, { recursive: true });
copyFileSync(`${root}/src/index.html`, `${root}/dist/index.html`);
// الأشكال الأصلية من التوثيق (tools/extract_doc.py) تُنسخ كما هي
cpSync(`${root}/public`, `${root}/dist`, { recursive: true, filter: (p) => !p.endsWith('.gitkeep') });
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
