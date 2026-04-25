// Download photos from iNaturalist API for each species
// Reads species.db, queries iNat by scientific name, downloads photo, updates DB

import Database from 'better-sqlite3';
import { writeFile, mkdir, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const DB_PATH = join(ROOT, 'data', 'species.db');
const IMAGES_DIR = join(ROOT, 'images');

const INAT_API = 'https://api.inaturalist.org/v1';
const RATE_LIMIT_MS = 1100; // iNat: max 1 req/sec, leave margin

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function fetchJson(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'PlantApp/0.1 (Bas-St-Laurent biodiversity)' },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
  return res.json();
}

async function fetchInatTaxon(scientific) {
  // Strip parenthetical qualifiers like "(sensu lato)" or "(syn. ...)"
  const cleaned = scientific.replace(/\s*\(.*?\)\s*/g, ' ').trim();

  const params = new URLSearchParams({
    q: cleaned,
    rank: 'species',
    per_page: '5',
  });
  const data = await fetchJson(`${INAT_API}/taxa?${params}`);

  for (const t of data.results || []) {
    if (t.name?.toLowerCase() === cleaned.toLowerCase()) return t;
  }
  return data.results?.[0] || null;
}

async function fetchInatPhotos(taxonId, max = 5) {
  const params = new URLSearchParams({
    taxon_id: String(taxonId),
    per_page: String(max),
    photos: 'true',
    quality_grade: 'research',
    license: 'cc-by,cc-by-sa,cc-by-nc,cc0',
  });
  const data = await fetchJson(`${INAT_API}/observations?${params}`);

  const photos = [];
  for (const obs of data.results || []) {
    for (const p of obs.photos || []) {
      photos.push({
        url: (p.url || '').replace('square', 'medium'),
        license: p.license_code || obs.license_code,
        attribution: p.attribution || obs.user?.login,
      });
      if (photos.length >= max) break;
    }
    if (photos.length >= max) break;
  }
  return photos;
}

async function downloadImage(url, destPath) {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'PlantApp/0.1' },
  });
  if (!res.ok) throw new Error(`Download HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  await writeFile(destPath, buf);
  return buf.length;
}

async function processSpecies(db, sp) {
  console.log(`\n[${sp.slug}] ${sp.scientific}`);

  if (!sp.scientific) {
    console.log('  ⚠️  No scientific name, skip');
    return { downloaded: 0, skipped: true };
  }

  // Skip stubs entirely — they reference iNat URLs directly via photo_main.
  // Localizing photos for hundreds of stubs would take ~10+ min and isn't needed
  // until the species is enriched into a curated entry.
  if (sp.photo_main && /^https?:\/\//i.test(sp.photo_main)) {
    console.log('  ⏭  Stub with remote photo URL, skip');
    return { downloaded: 0, skipped: true };
  }

  // Skip if already has photos in DB
  const existing = db.prepare('SELECT COUNT(*) AS n FROM photos WHERE species_id = ?').get(sp.id);
  if (existing.n > 0) {
    console.log(`  ⏭  Already has ${existing.n} photo(s) in DB, skip`);
    return { downloaded: 0, skipped: true };
  }

  // Re-link case: photos exist on disk but DB empty (after rebuild)
  const speciesDir = join(IMAGES_DIR, sp.slug);
  if (existsSync(speciesDir)) {
    const files = (await readdir(speciesDir)).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).sort();
    if (files.length > 0) {
      const insertPhoto = db.prepare(`
        INSERT INTO photos (species_id, url, local_path, license, attribution, is_main)
        VALUES (?, ?, ?, ?, ?, ?)
      `);
      const setMainPhoto = db.prepare('UPDATE species SET photo_main = ? WHERE id = ?');
      for (let i = 0; i < files.length; i++) {
        const relPath = join('images', sp.slug, files[i]);
        const isMain = i === 0 ? 1 : 0;
        insertPhoto.run(sp.id, '', relPath, '', '', isMain);
        if (isMain) setMainPhoto.run(relPath, sp.id);
      }
      console.log(`  🔗 Re-linked ${files.length} existing photo(s) on disk`);
      return { downloaded: 0, skipped: true };
    }
  }

  // Fetch taxon
  let taxon;
  try {
    taxon = await fetchInatTaxon(sp.scientific);
  } catch (err) {
    console.log(`  ✗ Taxon fetch error: ${err.message}`);
    return { downloaded: 0, error: err.message };
  }
  await sleep(RATE_LIMIT_MS);

  if (!taxon) {
    console.log('  ⚠️  Taxon not found on iNaturalist');
    return { downloaded: 0, skipped: true };
  }

  // Fetch photos via observations
  let photos = [];
  try {
    photos = await fetchInatPhotos(taxon.id, 3);
  } catch (err) {
    console.log(`  ✗ Photos fetch error: ${err.message}`);
    return { downloaded: 0, error: err.message };
  }
  await sleep(RATE_LIMIT_MS);

  // Fall back to taxon's default_photo
  if (photos.length === 0 && taxon.default_photo?.medium_url) {
    photos.push({
      url: taxon.default_photo.medium_url,
      license: taxon.default_photo.license_code,
      attribution: taxon.default_photo.attribution,
    });
  }

  if (photos.length === 0) {
    console.log('  ⚠️  No photos available');
    return { downloaded: 0, skipped: true };
  }

  // Download each
  await mkdir(speciesDir, { recursive: true });

  const insertPhoto = db.prepare(`
    INSERT INTO photos (species_id, url, local_path, license, attribution, is_main)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const setMainPhoto = db.prepare('UPDATE species SET photo_main = ? WHERE id = ?');

  let downloaded = 0;
  for (let i = 0; i < photos.length; i++) {
    const p = photos[i];
    const ext = p.url.match(/\.(jpe?g|png|webp)/i)?.[1] || 'jpg';
    const filename = `${i + 1}.${ext.toLowerCase()}`;
    const localPath = join(speciesDir, filename);
    const relPath = join('images', sp.slug, filename);

    try {
      const bytes = await downloadImage(p.url, localPath);
      const isMain = i === 0 ? 1 : 0;
      insertPhoto.run(sp.id, p.url, relPath, p.license || '', p.attribution || '', isMain);
      if (isMain) setMainPhoto.run(relPath, sp.id);
      console.log(`  ✓ ${filename} (${(bytes / 1024).toFixed(0)}KB) — ${p.license || 'unknown'}`);
      downloaded++;
    } catch (err) {
      console.log(`  ✗ Download ${filename}: ${err.message}`);
    }
    await sleep(500); // gentle on iNat CDN
  }

  return { downloaded, skipped: false };
}

async function main() {
  if (!existsSync(DB_PATH)) {
    console.error(`DB not found: ${DB_PATH}`);
    console.error('Run: npm run build-db');
    process.exit(1);
  }
  await mkdir(IMAGES_DIR, { recursive: true });

  const db = new Database(DB_PATH);
  const species = db.prepare('SELECT id, slug, scientific, photo_main FROM species ORDER BY slug').all();

  console.log(`Processing ${species.length} species...`);
  console.log(`Rate limit: ${RATE_LIMIT_MS}ms between API calls\n`);

  let totalDownloaded = 0;
  let totalSkipped = 0;
  let totalErrors = 0;

  for (const sp of species) {
    const result = await processSpecies(db, sp);
    totalDownloaded += result.downloaded;
    if (result.skipped) totalSkipped++;
    if (result.error) totalErrors++;
  }

  console.log(`\n=== Summary ===`);
  console.log(`Downloaded: ${totalDownloaded} photos`);
  console.log(`Skipped: ${totalSkipped} species`);
  console.log(`Errors: ${totalErrors} species`);
  db.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
