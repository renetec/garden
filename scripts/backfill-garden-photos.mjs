// Backfill photo URL for garden_plant rows missing one (idempotent).
// Also writes back into the garden markdown source so future rebuilds keep it.

import Database from 'better-sqlite3';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const DB_PATH = join(ROOT, 'data', 'species.db');
const GARDEN_DIR = join(ROOT, 'data', 'garden');
const db = new Database(DB_PATH);
const INAT = 'https://api.inaturalist.org/v1';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function normSci(s) {
  if (!s) return '';
  return s.replace(/\s*\(.*?\)\s*/g, ' ')
    .replace(/\b(syn\.|anc\.|var\.|ssp\.|subsp\.|f\.|×)\s+\S+/gi, '')
    .trim().split(/\s+/).filter(Boolean).slice(0, 2).join(' ');
}

async function fetchPhoto(sci) {
  const sp = await fetch(`${INAT}/taxa?q=${encodeURIComponent(sci)}&rank=species&per_page=1`);
  if (!sp.ok) return null;
  const j = await sp.json();
  const t = j.results?.[0];
  return t?.default_photo?.medium_url || null;
}

const targets = db.prepare(`SELECT slug, scientific FROM garden_plant WHERE photo IS NULL OR photo = ''`).all();
const upd = db.prepare('UPDATE garden_plant SET photo = ? WHERE slug = ?');

const mdFiles = existsSync(GARDEN_DIR) ? (await readdir(GARDEN_DIR)).filter((f) => f.endsWith('.md')) : [];

let done = 0, fail = 0;
for (const g of targets) {
  try {
    const url = await fetchPhoto(normSci(g.scientific));
    if (!url) { console.log(`  ✗ ${g.slug} — no iNat photo`); fail++; continue; }
    upd.run(url, g.slug);
    done++;
    console.log(`  ✓ ${g.slug} → ${url.split('/').slice(-2).join('/')}`);

    // Persist into the source markdown so build-db keeps it.
    const md = mdFiles.find((f) => f.replace(/\.md$/, '') === g.slug);
    if (md) {
      const path = join(GARDEN_DIR, md);
      let text = await readFile(path, 'utf-8');
      if (/^photo:\s*$/m.test(text)) {
        text = text.replace(/^photo:\s*$/m, `photo: ${url}`);
      } else if (/^photo:.*$/m.test(text)) {
        text = text.replace(/^photo:.*$/m, `photo: ${url}`);
      } else if (/^---\n/.test(text)) {
        text = text.replace(/^---\n/, `---\nphoto: ${url}\n`);
      }
      await writeFile(path, text);
    }
  } catch (err) {
    console.log(`  ✗ ${g.slug} — ${err.message}`);
    fail++;
  }
  await sleep(800);
}
console.log(`\nDone: ${done} filled, ${fail} failed`);
db.close();
