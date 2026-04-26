// Backfill photo_main for curated species missing photos.
// Uses inat_taxon_id when available, else fuzzy-matches by scientific name.

import Database from 'better-sqlite3';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DB_PATH = join(__dirname, '..', 'data', 'species.db');
const db = new Database(DB_PATH);

const INAT = 'https://api.inaturalist.org/v1';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function normSci(s) {
  if (!s) return '';
  return s.replace(/\s*\(.*?\)\s*/g, ' ')
    .replace(/\b(syn\.|anc\.|var\.|ssp\.|subsp\.|f\.|×)\s+\S+/gi, '')
    .trim().toLowerCase().split(/\s+/).filter(Boolean).slice(0, 2).join(' ');
}

async function fetchTaxonByName(sci) {
  const r = await fetch(`${INAT}/taxa?q=${encodeURIComponent(sci)}&rank=species&per_page=1`);
  if (!r.ok) return null;
  const j = await r.json();
  return j.results?.[0] || null;
}

async function fetchTaxonPhoto(taxonId) {
  const r = await fetch(`${INAT}/taxa/${taxonId}`);
  if (!r.ok) return null;
  const j = await r.json();
  const t = j.results?.[0];
  return t?.default_photo?.medium_url || t?.taxon_photos?.[0]?.photo?.medium_url || null;
}

const targets = db.prepare(`
  SELECT slug, scientific, inat_taxon_id FROM species
  WHERE photo_main IS NULL OR photo_main = ''
`).all();

const upd = db.prepare('UPDATE species SET photo_main = ?, inat_taxon_id = COALESCE(inat_taxon_id, ?) WHERE slug = ?');

let done = 0, fail = 0;
for (const sp of targets) {
  let taxonId = sp.inat_taxon_id;
  try {
    if (!taxonId) {
      const t = await fetchTaxonByName(normSci(sp.scientific));
      taxonId = t?.id;
      if (!taxonId) { console.log(`  ✗ ${sp.slug} — no iNat match`); fail++; continue; }
    }
    const url = await fetchTaxonPhoto(taxonId);
    if (!url) { console.log(`  ✗ ${sp.slug} — taxon ${taxonId} has no photo`); fail++; continue; }
    upd.run(url, taxonId, sp.slug);
    done++;
    console.log(`  ✓ ${sp.slug} → ${url.split('/').slice(-2).join('/')}`);
  } catch (err) {
    console.log(`  ✗ ${sp.slug} — ${err.message}`);
    fail++;
  }
  await sleep(800);
}
console.log(`\nDone: ${done} filled, ${fail} failed`);
db.close();
