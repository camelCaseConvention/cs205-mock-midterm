import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const files = {
  '/index.html': ['index.html', 'text/html; charset=utf-8'],
  '/style.css': ['style.css', 'text/css; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/exam-data.js': ['exam-data.js', 'text/javascript; charset=utf-8'],
  '/favicon.svg': ['favicon.svg', 'image/svg+xml'],
};
const assets = Object.fromEntries(await Promise.all(Object.entries(files).map(async ([route, [file, type]]) =>
  [route, { body: await readFile(path.join(root, 'assets', file), 'utf8'), type }])));
const { WRITTEN } = await import(pathToFileURL(path.join(root, 'assets/exam-data.js')).href);
const template = await readFile(path.join(root, 'worker/template.js'), 'utf8');
await writeFile(path.join(root, 'worker/index.js'), template
  .replace('__ASSET_MAP__', JSON.stringify(assets))
  .replace('__WRITTEN_DATA__', JSON.stringify(WRITTEN)));
