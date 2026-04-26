// Browser-side SQLite using sql.js (WASM)
// Loads /species.db once and exposes typed query helpers

import initSqlJs from 'sql.js';

let dbPromise = null;

async function init() {
  const SQL = await initSqlJs({
    locateFile: () => '/sql-wasm.wasm',
  });
  const res = await fetch('/species.db');
  if (!res.ok) throw new Error(`Cannot fetch species.db: HTTP ${res.status}`);
  const buf = new Uint8Array(await res.arrayBuffer());
  return new SQL.Database(buf);
}

export function getDb() {
  if (!dbPromise) dbPromise = init();
  return dbPromise;
}

function rows(stmt) {
  const out = [];
  while (stmt.step()) out.push(stmt.getAsObject());
  stmt.free();
  return out;
}

export async function listSpecies({ type = null, search = null } = {}) {
  const db = await getDb();
  let sql = `
    SELECT s.id, s.slug, s.nom_fr, s.name_en, s.scientific, s.family, s.type, s.toxicite, s.photo_main,
           (SELECT GROUP_CONCAT(name, ' · ') FROM indigenous_name WHERE species_slug = s.slug) AS indigenous_names
    FROM species s
  `;
  const params = {};
  const conds = [];

  if (type) {
    conds.push('s.type = $type');
    params.$type = type;
  }
  if (search && search.trim()) {
    sql += ` JOIN species_fts f ON f.rowid = s.id `;
    conds.push('species_fts MATCH $search');
    params.$search = search.trim() + '*';
  }
  if (conds.length) sql += ' WHERE ' + conds.join(' AND ');
  sql += ` ORDER BY COALESCE(NULLIF(s.nom_fr, ''), s.name_en, s.scientific) COLLATE NOCASE`;

  const stmt = db.prepare(sql);
  stmt.bind(params);
  return rows(stmt);
}

export async function getSpecies(slug) {
  const db = await getDb();
  const stmt = db.prepare('SELECT * FROM species WHERE slug = $slug');
  stmt.bind({ $slug: slug });
  const list = rows(stmt);
  if (!list.length) return null;

  const sp = list[0];
  sp.habitats = rows(prepareBind(db, 'SELECT habitat FROM habitats WHERE species_id = $id', { $id: sp.id })).map(r => r.habitat);
  sp.parties_utiles = rows(prepareBind(db, 'SELECT partie FROM parties_utiles WHERE species_id = $id', { $id: sp.id })).map(r => r.partie);
  sp.uses = rows(prepareBind(db, 'SELECT category, category_label, description_fr, description_en FROM uses WHERE species_id = $id', { $id: sp.id }));
  sp.seasons = rows(prepareBind(db, 'SELECT month, what_fr FROM seasons WHERE species_id = $id ORDER BY month', { $id: sp.id }));
  sp.photos = rows(prepareBind(db, 'SELECT local_path, attribution, license, is_main FROM photos WHERE species_id = $id ORDER BY is_main DESC, id ASC', { $id: sp.id }));
  return sp;
}

function prepareBind(db, sql, params) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  return stmt;
}

export async function harvestableThisMonth(month) {
  const db = await getDb();
  const stmt = db.prepare(`
    SELECT s.id, s.slug, s.nom_fr, s.name_en, s.type, s.photo_main,
           GROUP_CONCAT(DISTINCT sea.what_fr) AS what_fr
    FROM species s
    JOIN seasons sea ON sea.species_id = s.id
    WHERE sea.month = $month
    GROUP BY s.id
    ORDER BY s.nom_fr COLLATE NOCASE
  `);
  stmt.bind({ $month: month });
  return rows(stmt);
}

export async function listHabitats() {
  const db = await getDb();
  return rows(db.prepare(`
    SELECT habitat, COUNT(DISTINCT species_id) AS n
    FROM habitats GROUP BY habitat ORDER BY n DESC
  `));
}

export async function listUseCategories() {
  const db = await getDb();
  return rows(db.prepare(`
    SELECT category, COUNT(DISTINCT species_id) AS n
    FROM uses GROUP BY category ORDER BY n DESC
  `));
}

export async function speciesByHabitat(habitat) {
  const db = await getDb();
  const stmt = db.prepare(`
    SELECT s.id, s.slug, s.nom_fr, s.name_en, s.type, s.photo_main
    FROM species s JOIN habitats h ON h.species_id = s.id
    WHERE h.habitat = $habitat
    ORDER BY s.nom_fr COLLATE NOCASE
  `);
  stmt.bind({ $habitat: habitat });
  return rows(stmt);
}

export async function listRecipes({ type = null, month = null, speciesSlug = null } = {}) {
  const db = await getDb();
  let sql = `
    SELECT r.id, r.slug, r.nom_fr, r.name_en, r.type, r.difficulty, r.prep_minutes, r.photo,
           GROUP_CONCAT(DISTINCT rs.species_slug) AS species_slugs
    FROM recipe r
    LEFT JOIN recipe_species rs ON rs.recipe_id = r.id
  `;
  const conds = [];
  const params = {};
  if (month) {
    sql += ' JOIN recipe_season rsea ON rsea.recipe_id = r.id ';
    conds.push('rsea.month = $month');
    params.$month = month;
  }
  if (type) {
    conds.push('r.type = $type');
    params.$type = type;
  }
  if (speciesSlug) {
    conds.push('EXISTS (SELECT 1 FROM recipe_species rs2 WHERE rs2.recipe_id = r.id AND rs2.species_slug = $slug)');
    params.$slug = speciesSlug;
  }
  if (conds.length) sql += ' WHERE ' + conds.join(' AND ');
  sql += ' GROUP BY r.id ORDER BY r.nom_fr COLLATE NOCASE';

  const stmt = db.prepare(sql);
  stmt.bind(params);
  const out = [];
  while (stmt.step()) out.push(stmt.getAsObject());
  stmt.free();
  return out;
}

export async function getRecipe(slug) {
  const db = await getDb();
  const stmt = db.prepare('SELECT * FROM recipe WHERE slug = $slug');
  stmt.bind({ $slug: slug });
  const list = [];
  while (stmt.step()) list.push(stmt.getAsObject());
  stmt.free();
  if (!list.length) return null;
  const r = list[0];

  const seasonStmt = db.prepare('SELECT month FROM recipe_season WHERE recipe_id = $id ORDER BY month');
  seasonStmt.bind({ $id: r.id });
  r.months = [];
  while (seasonStmt.step()) r.months.push(seasonStmt.getAsObject().month);
  seasonStmt.free();

  const spStmt = db.prepare(`
    SELECT rs.species_slug, rs.role, s.nom_fr, s.name_en, s.scientific, s.photo_main
    FROM recipe_species rs
    LEFT JOIN species s ON s.slug = rs.species_slug
    WHERE rs.recipe_id = $id
  `);
  spStmt.bind({ $id: r.id });
  r.species = [];
  while (spStmt.step()) r.species.push(spStmt.getAsObject());
  spStmt.free();

  return r;
}

export async function traditionsForSpecies(slug) {
  const db = await getDb();
  const stmt = db.prepare(`
    SELECT nation, region, category, use_fr, use_en, source_citation, source_url, notes
    FROM indigenous_knowledge
    WHERE species_slug = $slug
    ORDER BY nation, category
  `);
  stmt.bind({ $slug: slug });
  const out = [];
  while (stmt.step()) out.push(stmt.getAsObject());
  stmt.free();
  return out;
}

export async function listGardenPlants({ type = null, action = null, month = null } = {}) {
  const db = await getDb();
  let sql = `
    SELECT g.id, g.slug, g.nom_fr, g.name_en, g.type, g.cycle,
           g.hardiness_zone_min, g.days_to_harvest, g.photo
    FROM garden_plant g
  `;
  const conds = [];
  const params = {};
  if (action && month) {
    sql += ' JOIN garden_calendar c ON c.garden_plant_id = g.id ';
    conds.push('c.action = $action');
    conds.push('c.month = $month');
    params.$action = action;
    params.$month = month;
  } else if (month) {
    sql += ' JOIN garden_calendar c ON c.garden_plant_id = g.id ';
    conds.push('c.month = $month');
    params.$month = month;
  }
  if (type) {
    conds.push('g.type = $type');
    params.$type = type;
  }
  if (conds.length) sql += ' WHERE ' + conds.join(' AND ');
  sql += ' GROUP BY g.id ORDER BY g.nom_fr COLLATE NOCASE';

  const stmt = db.prepare(sql);
  stmt.bind(params);
  const out = [];
  while (stmt.step()) out.push(stmt.getAsObject());
  stmt.free();
  return out;
}

export async function getGardenPlant(slug) {
  const db = await getDb();
  const stmt = db.prepare('SELECT * FROM garden_plant WHERE slug = $slug');
  stmt.bind({ $slug: slug });
  const list = [];
  while (stmt.step()) list.push(stmt.getAsObject());
  stmt.free();
  if (!list.length) return null;
  const g = list[0];

  const calStmt = db.prepare('SELECT action, month FROM garden_calendar WHERE garden_plant_id = $id ORDER BY month');
  calStmt.bind({ $id: g.id });
  g.calendar = [];
  while (calStmt.step()) g.calendar.push(calStmt.getAsObject());
  calStmt.free();

  const compStmt = db.prepare('SELECT other, relation FROM garden_companion WHERE garden_plant_id = $id');
  compStmt.bind({ $id: g.id });
  g.companions = [];
  g.enemies = [];
  while (compStmt.step()) {
    const r = compStmt.getAsObject();
    if (r.relation === 'companion') g.companions.push(r.other);
    else g.enemies.push(r.other);
  }
  compStmt.free();

  return g;
}

export async function gardenActionsByMonth(month) {
  const db = await getDb();
  const stmt = db.prepare(`
    SELECT g.id, g.slug, g.nom_fr, g.name_en, g.type, g.photo,
           GROUP_CONCAT(DISTINCT c.action) AS actions
    FROM garden_plant g
    JOIN garden_calendar c ON c.garden_plant_id = g.id
    WHERE c.month = $month
    GROUP BY g.id
    ORDER BY g.nom_fr COLLATE NOCASE
  `);
  stmt.bind({ $month: month });
  const out = [];
  while (stmt.step()) out.push(stmt.getAsObject());
  stmt.free();
  return out;
}

export async function getSlugsByScientific(scientifics) {
  // Returns map { scientificLower: slug } for the species we have curated/stub
  // entries for. Used by the explore page to deep-link to known species.
  if (!scientifics?.length) return {};
  const db = await getDb();
  const placeholders = scientifics.map(() => '?').join(',');
  const stmt = db.prepare(`
    SELECT slug, scientific FROM species
    WHERE LOWER(scientific) IN (${placeholders})
  `);
  stmt.bind(scientifics.map((s) => s.toLowerCase()));
  const out = {};
  while (stmt.step()) {
    const r = stmt.getAsObject();
    out[r.scientific.toLowerCase()] = r.slug;
  }
  stmt.free();
  return out;
}

export async function getNamesByScientific(scientifics) {
  // Returns map { scientificLower: { slug, nom_fr, name_en } } for known species.
  if (!scientifics?.length) return {};
  const db = await getDb();
  const placeholders = scientifics.map(() => '?').join(',');
  const stmt = db.prepare(`
    SELECT slug, scientific, nom_fr, name_en FROM species
    WHERE LOWER(scientific) IN (${placeholders})
  `);
  stmt.bind(scientifics.map((s) => s.toLowerCase()));
  const out = {};
  while (stmt.step()) {
    const r = stmt.getAsObject();
    out[r.scientific.toLowerCase()] = { slug: r.slug, nom_fr: r.nom_fr, name_en: r.name_en };
  }
  stmt.free();
  return out;
}

export async function pfafForSpecies(slug) {
  const db = await getDb();
  const stmt = db.prepare('SELECT * FROM pfaf_data WHERE species_slug = $slug');
  stmt.bind({ $slug: slug });
  const out = [];
  while (stmt.step()) out.push(stmt.getAsObject());
  stmt.free();
  return out[0] || null;
}

export async function indigenousNamesForSpecies(slug) {
  const db = await getDb();
  const stmt = db.prepare(`
    SELECT language, name, literal_meaning, audio_url, speaker, source_url, source_citation, english_gloss
    FROM indigenous_name WHERE species_slug = $slug
    ORDER BY language, name
  `);
  stmt.bind({ $slug: slug });
  const out = [];
  while (stmt.step()) out.push(stmt.getAsObject());
  stmt.free();
  return out;
}

export async function marieVictorinForSpecies(slug) {
  const db = await getDb();
  const stmt = db.prepare('SELECT * FROM marie_victorin WHERE species_slug = $slug');
  stmt.bind({ $slug: slug });
  const out = [];
  while (stmt.step()) out.push(stmt.getAsObject());
  stmt.free();
  return out[0] || null;
}

export async function wikipediaSectionsForSpecies(slug) {
  const db = await getDb();
  const stmt = db.prepare(`
    SELECT lang, section_key, content
    FROM wikipedia_section WHERE species_slug = $slug
    ORDER BY lang, section_key
  `);
  stmt.bind({ $slug: slug });
  const out = [];
  while (stmt.step()) out.push(stmt.getAsObject());
  stmt.free();
  return out;
}

export async function speciesByUse(category) {
  const db = await getDb();
  const stmt = db.prepare(`
    SELECT DISTINCT s.id, s.slug, s.nom_fr, s.name_en, s.type, s.photo_main
    FROM species s JOIN uses u ON u.species_id = s.id
    WHERE u.category = $category
    ORDER BY s.nom_fr COLLATE NOCASE
  `);
  stmt.bind({ $category: category });
  return rows(stmt);
}
