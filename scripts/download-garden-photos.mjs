// Download photos for garden plants from iNaturalist (same approach as
// download-photos.mjs but for the garden_plant table). Stores in
// images/garden/<slug>/N.jpg and updates garden_plant.photo column.

import Database from 'better-sqlite3';
import { writeFile, mkdir, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const DB_PATH = join(ROOT, 'data', 'species.db');
const IMAGES_DIR = join(ROOT, 'images', 'garden');

const INAT = 'https://api.inaturalist.org/v1';
const RATE_MS = 1100;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchJson(url) {
  const res = await fetch(url, { headers: { 'User-Agent': 'PlantApp/0.1' } });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
  return res.json();
}

async function fetchInatTaxon(scientific) {
  const cleaned = scientific.replace(/\s*\(.*?\)\s*/g, ' ').replace(/'.*?'/g, '').trim();
  // Try species first, then any rank
  for (const rank of ['species', '']) {
    const params = new URLSearchParams({ q: cleaned, per_page: '5' });
    if (rank) params.set('rank', rank);
    const data = await fetchJson(`${INAT}/taxa?${params}`);
    for (const t of data.results || []) {
      if (t.name?.toLowerCase().startsWith(cleaned.toLowerCase().split(' ').slice(0, 2).join(' '))) return t;
    }
    if (data.results?.[0]) return data.results[0];
  }
  return null;
}

async function downloadImage(url, dest) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`download HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  await writeFile(dest, buf);
  return buf.length;
}

async function processPlant(db, p) {
  console.log(`\n[${p.slug}] ${p.scientific}`);
  if (!p.scientific) { console.log('  no scientific'); return; }

  const dir = join(IMAGES_DIR, p.slug);
  if (existsSync(dir)) {
    const files = (await readdir(dir)).filter((f) => /\.(jpe?g|png|webp)$/i.test(f));
    if (files.length > 0) {
      const relPath = join('images/garden', p.slug, files[0]);
      db.prepare('UPDATE garden_plant SET photo = ? WHERE id = ?').run(relPath, p.id);
      console.log(`  🔗 already on disk, linked: ${relPath}`);
      return;
    }
  }

  let taxon;
  try { taxon = await fetchInatTaxon(p.scientific); }
  catch (e) { console.log(`  ✗ taxon error: ${e.message}`); return; }
  await sleep(RATE_MS);

  if (!taxon) { console.log('  not found on iNat'); return; }

  // Get a research-grade observation photo (typically better than default_photo)
  let photoUrl = taxon.default_photo?.medium_url || null;
  try {
    const params = new URLSearchParams({
      taxon_id: String(taxon.id),
      per_page: '3',
      photos: 'true',
      quality_grade: 'research',
      license: 'cc-by,cc-by-sa,cc-by-nc,cc0',
    });
    const data = await fetchJson(`${INAT}/observations?${params}`);
    for (const obs of data.results || []) {
      const p0 = obs.photos?.[0];
      if (p0?.url) { photoUrl = p0.url.replace('square', 'medium'); break; }
    }
  } catch {}
  await sleep(RATE_MS);

  if (!photoUrl) { console.log('  no photo available'); return; }

  await mkdir(dir, { recursive: true });
  const filename = '1.jpg';
  const localPath = join(dir, filename);
  const relPath = join('images/garden', p.slug, filename);
  try {
    const bytes = await downloadImage(photoUrl, localPath);
    db.prepare('UPDATE garden_plant SET photo = ? WHERE id = ?').run(relPath, p.id);
    console.log(`  ✓ ${filename} (${(bytes / 1024).toFixed(0)}KB)`);
  } catch (e) {
    console.log(`  ✗ download: ${e.message}`);
  }
  await sleep(500);
}

async function main() {
  if (!existsSync(DB_PATH)) { console.error(`DB not found: ${DB_PATH}`); process.exit(1); }
  await mkdir(IMAGES_DIR, { recursive: true });

  const db = new Database(DB_PATH);
  const plants = db.prepare('SELECT id, slug, scientific FROM garden_plant ORDER BY slug').all();
  console.log(`Processing ${plants.length} garden plants...`);

  for (const p of plants) await processPlant(db, p);

  db.close();
  console.log('\nDone.');
}

main().catch((err) => { console.error(err); process.exit(1); });
