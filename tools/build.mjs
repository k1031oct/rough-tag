// src を1つの HTML（dist/index.html）にまとめる。外部依存も通信もないので、直接開いても動く。
import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const at = (p) => new URL(`../${p}`, import.meta.url);
const out = await build({ entryPoints: [at('src/main.js').pathname], bundle: true, minify: true, format: 'iife', target: 'es2021', write: false, charset: 'utf8' });
const js = out.outputFiles[0].text.replaceAll('</script', '<\\/script');
const css = await readFile(at('src/style.css'), 'utf8');
const html = (await readFile(at('src/index.html'), 'utf8')).replace('/*CSS*/', () => css).replace('/*JS*/', () => js);
await mkdir(at('dist'), { recursive: true });
await writeFile(at('dist/index.html'), html);
console.log(`dist/index.html ${(Buffer.byteLength(html) / 1024).toFixed(1)} KB`);
