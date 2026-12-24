// Bundles src/ into one self-contained page: wickfall.html (open it by double-clicking).
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';

export async function bundle() {
  const js = await build({ entryPoints: ['src/main.js'], bundle: true, format: 'iife', target: 'es2021', write: false, charset: 'utf8', legalComments: 'none' });
  const css = await build({ entryPoints: ['src/ui/style.css'], bundle: true, write: false, loader: { '.woff2': 'dataurl' } });
  const html = readFileSync('src/page.html', 'utf8');
  return html
    .replace('/*STYLE*/', () => css.outputFiles[0].text)
    .replace('/*SCRIPT*/', () => js.outputFiles[0].text.replace(/<\/script/g, '<\\/script'));
}
if (process.argv[1].endsWith('build.mjs')) {
  const out = await bundle();
  writeFileSync('wickfall.html', out);
  console.log('wickfall.html', (out.length / 1024).toFixed(0) + ' KB');
}
