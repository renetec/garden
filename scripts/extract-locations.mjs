// Extract Quebec municipalities (id, name, bbox, centroid) from the electoqc DB
// into a slim SQLite that the app can ship as a static asset and query in the
// browser via sql.js. Drops the heavy GeoJSON polygon strings.

import Database from 'better-sqlite3';
import { existsSync, unlinkSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SRC = '/home/rene/election/data/electoqc.db';
const OUT_DIR = join(ROOT, 'static');
const OUT = join(OUT_DIR, 'locations.db');

if (!existsSync(SRC)) {
  console.error(`Source DB not found: ${SRC}`);
  process.exit(1);
}
mkdirSync(OUT_DIR, { recursive: true });

if (existsSync(OUT)) unlinkSync(OUT);

const src = new Database(SRC, { readonly: true });
const dst = new Database(OUT);

dst.exec(`
  CREATE TABLE municipality (
    id INTEGER PRIMARY KEY,
    nom TEXT NOT NULL,
    nom_norm TEXT NOT NULL,
    population INTEGER,
    centre_lat REAL,
    centre_lon REAL,
    bbox_min_lat REAL,
    bbox_max_lat REAL,
    bbox_min_lon REAL,
    bbox_max_lon REAL
  );
  CREATE INDEX idx_muni_nom ON municipality(nom);
  CREATE INDEX idx_muni_norm ON municipality(nom_norm);
`);

function norm(s) {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function bboxFromGeoJSON(raw) {
  if (!raw) return null;
  let g;
  try { g = JSON.parse(raw); } catch { return null; }
  let minLat = Infinity, maxLat = -Infinity, minLon = Infinity, maxLon = -Infinity;

  function walk(coords) {
    if (typeof coords[0] === 'number') {
      // Single point [lon, lat]
      const [lon, lat] = coords;
      if (lon < minLon) minLon = lon;
      if (lon > maxLon) maxLon = lon;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
      return;
    }
    for (const c of coords) walk(c);
  }
  if (g.coordinates) walk(g.coordinates);
  if (!isFinite(minLat)) return null;
  return {
    minLat, maxLat, minLon, maxLon,
    centreLat: (minLat + maxLat) / 2,
    centreLon: (minLon + maxLon) / 2,
  };
}

const rows = src.prepare(`SELECT id, nom, population, geo_boundary FROM municipality`).all();
console.log(`Source municipalities: ${rows.length}`);

const insert = dst.prepare(`
  INSERT INTO municipality (id, nom, nom_norm, population, centre_lat, centre_lon,
                            bbox_min_lat, bbox_max_lat, bbox_min_lon, bbox_max_lon)
  VALUES (@id, @nom, @nom_norm, @population, @centre_lat, @centre_lon,
          @bbox_min_lat, @bbox_max_lat, @bbox_min_lon, @bbox_max_lon)
`);

let inserted = 0;
let skipped = 0;
const tx = dst.transaction(() => {
  for (const r of rows) {
    const bb = bboxFromGeoJSON(r.geo_boundary);
    if (!bb) { skipped++; continue; }
    insert.run({
      id: r.id,
      nom: r.nom,
      nom_norm: norm(r.nom),
      population: r.population,
      centre_lat: bb.centreLat,
      centre_lon: bb.centreLon,
      bbox_min_lat: bb.minLat,
      bbox_max_lat: bb.maxLat,
      bbox_min_lon: bb.minLon,
      bbox_max_lon: bb.maxLon,
    });
    inserted++;
  }
});
tx();

console.log(`Inserted: ${inserted}, skipped (no boundary): ${skipped}`);

dst.close();
src.close();

const { statSync } = await import('node:fs');
console.log(`Wrote ${OUT} (${(statSync(OUT).size / 1024).toFixed(0)} KB)`);
