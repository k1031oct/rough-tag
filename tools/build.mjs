// src を1つの HTML にまとめる。外部依存も通信もないので、直接開いても動く。
// 通常版は dist/index.html、体験版（--trial）は dist/trial/index.html、
// CrazyGames 版（--crazygames。体験版から独自の全画面を外した物）は dist/crazygames/index.html
import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const at = (p) => new URL(`../${p}`, import.meta.url);
// 体験版では、版の定義（src/edition.js）だけを差し替える
const edition = { name: 'trial', setup: (b) => { b.onResolve({ filter: /\/edition\.js$/ }, () => ({ path: fileURLToPath(at('src/edition.trial.js')) })); } };
// CrazyGames 版では、さらに platform.js を差し替える（差し替えた側からは、元の platform.js を読む）
const crazy = { name: 'crazygames', setup: (b) => { b.onResolve({ filter: /\/platform\.js$/ }, (a) => (a.importer.endsWith('platform.crazygames.js') ? undefined : { path: fileURLToPath(at('src/view/platform.crazygames.js')) })); } };

export async function bundle(entry, { trial = false, crazygames = false, ...options } = {}) {
  const out = await build({ entryPoints: [fileURLToPath(at(entry))], bundle: true, minify: true, format: 'iife', target: 'es2021', write: false, charset: 'utf8', plugins: [...(trial || crazygames ? [edition] : []), ...(crazygames ? [crazy] : [])], ...options });
  return out.outputFiles[0].text;
}

export async function page({ trial = false, crazygames = false } = {}) {
  const js = (await bundle('src/main.js', { trial, crazygames })).replaceAll('</script', '<\\/script');
  const css = await readFile(at('src/style.css'), 'utf8') + (trial || crazygames ? await readFile(at('src/trial.css'), 'utf8') : '')
    + (crazygames ? await readFile(at('src/crazygames.css'), 'utf8') : '');
  return (await readFile(at('src/index.html'), 'utf8')).replace('/*CSS*/', () => css).replace('/*JS*/', () => js);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const trial = process.argv.includes('--trial');
  const crazygames = process.argv.includes('--crazygames');
  const html = await page({ trial, crazygames });
  const dir = crazygames ? 'dist/crazygames' : trial ? 'dist/trial' : 'dist';
  await mkdir(at(dir), { recursive: true });
  await writeFile(at(`${dir}/index.html`), html);
  console.log(`${dir}/index.html ${(Buffer.byteLength(html) / 1024).toFixed(1)} KB`);
}
