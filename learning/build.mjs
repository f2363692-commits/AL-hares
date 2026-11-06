// بناء المرجع إلى dist/ كملفات عادية (IIFE)، فيُفتح index.html بنقرة مزدوجة دون خادم.
import * as esbuild from 'esbuild';
import { copyFileSync, mkdirSync } from 'node:fs';

process.chdir(import.meta.dirname); // يعمل من أي مجلد
const watch = process.argv.includes('--watch');
mkdirSync('dist', { recursive: true });
copyFileSync('src/index.html', 'dist/index.html');

const options = {
  absWorkingDir: import.meta.dirname,
  entryPoints: { app: 'src/main.js' },
  bundle: true,
  format: 'iife',
  target: ['chrome110', 'firefox115', 'safari16'],
  outdir: 'dist',
  minify: !watch,
  sourcemap: watch,
  legalComments: 'eof',
  loader: { '.woff2': 'file', '.woff': 'file', '.ttf': 'file' },
  assetNames: 'fonts/[name]-[hash]',
  logLevel: 'info',
};

if (watch) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
} else {
  await esbuild.build(options);
}
