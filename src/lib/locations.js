// Browser-side query layer over /locations.db (separate sql.js instance from
// species.db so we don't double-load 2 MB of species data on the explore page).

import initSqlJs from 'sql.js';

let dbPromise = null;

async function init() {
  const SQL = await initSqlJs({ locateFile: () => '/sql-wasm.wasm' });
  const res = await fetch('/locations.db');
  if (!res.ok) throw new Error(`Cannot fetch locations.db: HTTP ${res.status}`);
  return new SQL.Database(new Uint8Array(await res.arrayBuffer()));
}

export function getLocationsDb() {
  if (!dbPromise) dbPromise = init();
  return dbPromise;
}

function rows(stmt) {
  const out = [];
  while (stmt.step()) out.push(stmt.getAsObject());
  stmt.free();
  return out;
}

function normalize(s) {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export async function searchMunicipality(query, limit = 12) {
  const q = (query || '').trim();
  if (q.length < 2) return [];
  const db = await getLocationsDb();

  // LIKE on normalized name — sql.js WASM build doesn't ship with FTS5.
  // 1.2k rows, no index needed for instant search.
  const norm = normalize(q).replace(/[^a-z0-9 ]+/g, ' ').trim();
  if (!norm) return [];
  const like = '%' + norm + '%';
  const prefix = norm + '%';

  const stmt = db.prepare(`
    SELECT id, nom, population, centre_lat, centre_lon,
           bbox_min_lat, bbox_max_lat, bbox_min_lon, bbox_max_lon
    FROM municipality
    WHERE nom_norm LIKE $like
    ORDER BY
      CASE WHEN nom_norm LIKE $prefix THEN 0 ELSE 1 END,
      population DESC
    LIMIT ${limit}
  `);
  stmt.bind({ $like: like, $prefix: prefix });
  return rows(stmt);
}

export async function getMunicipality(id) {
  const db = await getLocationsDb();
  const stmt = db.prepare(`SELECT * FROM municipality WHERE id = $id`);
  stmt.bind({ $id: id });
  const list = rows(stmt);
  return list[0] || null;
}
