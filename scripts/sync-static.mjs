// Copy data/species.db and images/ into static/ so SvelteKit serves them
// Also copies sql.js WASM into static/

import { copyFile, mkdir, cp } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const STATIC = join(ROOT, 'static');

async function main() {
  await mkdir(STATIC, { recursive: true });

  // Copy DB
  const dbSrc = join(ROOT, 'data', 'species.db');
  const dbDst = join(STATIC, 'species.db');
  if (existsSync(dbSrc)) {
    await copyFile(dbSrc, dbDst);
    console.log(`✓ ${dbSrc} → ${dbDst}`);
  } else {
    console.warn(`⚠️  DB not found, run: npm run build-db`);
  }

  // Copy images directory
  const imgSrc = join(ROOT, 'images');
  const imgDst = join(STATIC, 'images');
  if (existsSync(imgSrc)) {
    await cp(imgSrc, imgDst, { recursive: true });
    console.log(`✓ ${imgSrc} → ${imgDst}`);
  }

  // Copy sql.js WASM file from node_modules
  const wasmSrc = join(ROOT, 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm');
  const wasmDst = join(STATIC, 'sql-wasm.wasm');
  if (existsSync(wasmSrc)) {
    await copyFile(wasmSrc, wasmDst);
    console.log(`✓ ${wasmSrc} → ${wasmDst}`);
  } else {
    console.warn(`⚠️  sql.js WASM not found, run: npm install`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
