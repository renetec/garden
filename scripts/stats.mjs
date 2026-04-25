// Print stats about the SQLite DB
import Database from 'better-sqlite3';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DB_PATH = join(__dirname, '..', 'data', 'species.db');

if (!existsSync(DB_PATH)) {
  console.error(`DB not found: ${DB_PATH}`);
  process.exit(1);
}

const db = new Database(DB_PATH, { readonly: true });

const total = db.prepare('SELECT COUNT(*) AS n FROM species').get();
console.log(`Total species: ${total.n}`);

console.log('\nBy type:');
for (const row of db.prepare('SELECT type, COUNT(*) AS n FROM species GROUP BY type ORDER BY n DESC').all()) {
  console.log(`  ${row.type}: ${row.n}`);
}

console.log('\nTop habitats:');
for (const row of db.prepare('SELECT habitat, COUNT(*) AS n FROM habitats GROUP BY habitat ORDER BY n DESC LIMIT 10').all()) {
  console.log(`  ${row.habitat}: ${row.n}`);
}

console.log('\nUse categories:');
for (const row of db.prepare('SELECT category, COUNT(*) AS n FROM uses GROUP BY category ORDER BY n DESC').all()) {
  console.log(`  ${row.category}: ${row.n}`);
}

console.log('\nSpecies harvestable each month:');
for (const row of db.prepare('SELECT month, COUNT(DISTINCT species_id) AS n FROM seasons GROUP BY month ORDER BY month').all()) {
  console.log(`  ${row.month.toString().padStart(2)}: ${row.n}`);
}

const photoRow = db.prepare('SELECT COUNT(*) AS n, COUNT(DISTINCT species_id) AS s FROM photos').get();
console.log(`\nPhotos: ${photoRow.n} total across ${photoRow.s} species`);

db.close();
