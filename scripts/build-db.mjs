// Build SQLite database from parsed species JSON
// Reads data/species.json → writes data/species.db

import Database from 'better-sqlite3';
import { readFile } from 'node:fs/promises';
import { existsSync, unlinkSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const INPUT = join(ROOT, 'data', 'species.json');
const DB_PATH = join(ROOT, 'data', 'species.db');

// Month label → number map (FR + EN)
const MONTH_MAP = {
  janvier: 1, january: 1, jan: 1,
  février: 2, fevrier: 2, february: 2, feb: 2,
  mars: 3, march: 3, mar: 3,
  avril: 4, april: 4, apr: 4,
  mai: 5, may: 5,
  juin: 6, june: 6, jun: 6,
  juillet: 7, july: 7, jul: 7,
  août: 8, aout: 8, august: 8, aug: 8,
  septembre: 9, september: 9, sep: 9, sept: 9,
  octobre: 10, october: 10, oct: 10,
  novembre: 11, november: 11, nov: 11,
  décembre: 12, decembre: 12, december: 12, dec: 12,
};

function parseMonths(label) {
  // "Avril-mai" → [4, 5]; "⭐ Août" → [8]; "Toute année" → 1..12
  const lower = label.toLowerCase().replace(/[⭐*]/g, '').trim();

  if (lower.includes('toute') || lower.includes('all year')) {
    return Array.from({ length: 12 }, (_, i) => i + 1);
  }

  const months = new Set();
  // Match individual month words
  for (const [name, num] of Object.entries(MONTH_MAP)) {
    if (lower.includes(name)) months.add(num);
  }

  // Handle ranges "avril-mai" → fill in
  const rangeMatch = lower.match(/(\w+)\s*[-à]\s*(\w+)/);
  if (rangeMatch) {
    const start = MONTH_MAP[rangeMatch[1]];
    const end = MONTH_MAP[rangeMatch[2]];
    if (start && end) {
      const [s, e] = start <= end ? [start, end] : [end, start];
      for (let m = s; m <= e; m++) months.add(m);
    }
  }

  return Array.from(months).sort((a, b) => a - b);
}

function createSchema(db) {
  db.exec(`
    CREATE TABLE species (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT UNIQUE NOT NULL,
      nom_fr TEXT NOT NULL,
      name_en TEXT NOT NULL,
      scientific TEXT NOT NULL,
      family TEXT,
      type TEXT,
      indigene TEXT,
      toxicite TEXT,
      photo_main TEXT,
      obsidian_path TEXT,
      description_fr TEXT,
      description_en TEXT,
      identification_fr TEXT,
      identification_en TEXT,
      habitat_fr TEXT,
      habitat_en TEXT,
      preparation_fr TEXT,
      preparation_en TEXT,
      cautions_fr TEXT,
      cautions_en TEXT,
      confusions_fr TEXT,
      confusions_en TEXT,
      conservation_status TEXT,
      cdpnq_category TEXT,
      vascan_qc_status TEXT,
      inat_taxon_id INTEGER,
      peak_months TEXT
    );

    CREATE TABLE habitats (
      species_id INTEGER NOT NULL,
      habitat TEXT NOT NULL,
      FOREIGN KEY(species_id) REFERENCES species(id)
    );

    CREATE TABLE seasons (
      species_id INTEGER NOT NULL,
      month INTEGER NOT NULL,
      what_fr TEXT,
      what_en TEXT,
      FOREIGN KEY(species_id) REFERENCES species(id)
    );

    CREATE TABLE uses (
      species_id INTEGER NOT NULL,
      category TEXT NOT NULL,
      category_label TEXT,
      description_fr TEXT,
      description_en TEXT,
      FOREIGN KEY(species_id) REFERENCES species(id)
    );

    CREATE TABLE parties_utiles (
      species_id INTEGER NOT NULL,
      partie TEXT NOT NULL,
      FOREIGN KEY(species_id) REFERENCES species(id)
    );

    CREATE TABLE photos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      species_id INTEGER NOT NULL,
      url TEXT NOT NULL,
      local_path TEXT,
      caption TEXT,
      license TEXT,
      attribution TEXT,
      is_main INTEGER DEFAULT 0,
      FOREIGN KEY(species_id) REFERENCES species(id)
    );

    CREATE TABLE observations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      species_id INTEGER,
      date TEXT NOT NULL,
      lat REAL,
      lon REAL,
      notes TEXT,
      photo TEXT,
      FOREIGN KEY(species_id) REFERENCES species(id)
    );

    CREATE INDEX idx_species_slug ON species(slug);
    CREATE INDEX idx_species_type ON species(type);
    CREATE INDEX idx_species_family ON species(family);
    CREATE INDEX idx_habitats_species ON habitats(species_id);
    CREATE INDEX idx_habitats_habitat ON habitats(habitat);
    CREATE INDEX idx_seasons_species ON seasons(species_id);
    CREATE INDEX idx_seasons_month ON seasons(month);
    CREATE INDEX idx_uses_species ON uses(species_id);
    CREATE INDEX idx_uses_category ON uses(category);
    CREATE INDEX idx_photos_species ON photos(species_id);

    CREATE TABLE pfaf_data (
      species_slug TEXT PRIMARY KEY,
      common_name TEXT,
      family TEXT,
      edibility_rating INTEGER,
      medicinal_rating INTEGER,
      habit TEXT,
      range TEXT,
      known_hazards TEXT,
      edible_uses TEXT,
      edible_parts TEXT,
      medicinal_uses TEXT,
      other_uses TEXT,
      cultivation_details TEXT
    );
    CREATE INDEX idx_pfaf_edibility ON pfaf_data(edibility_rating);
    CREATE INDEX idx_pfaf_medicinal ON pfaf_data(medicinal_rating);

    CREATE TABLE indigenous_name (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      species_slug TEXT NOT NULL,
      language TEXT NOT NULL,
      name TEXT NOT NULL,
      literal_meaning TEXT,
      audio_url TEXT,
      speaker TEXT,
      source_url TEXT,
      source_citation TEXT,
      english_gloss TEXT
    );
    CREATE INDEX idx_indig_name_species ON indigenous_name(species_slug);
    CREATE INDEX idx_indig_name_lang ON indigenous_name(language);

    CREATE TABLE marie_victorin (
      species_slug TEXT PRIMARY KEY,
      scientific_name_mv TEXT,
      common_name_qc TEXT,
      description_paragraph TEXT,
      habitat_paragraph TEXT,
      elder_or_folk_notes TEXT,
      regional_variants TEXT,
      page INTEGER
    );

    CREATE TABLE wikipedia_section (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      species_slug TEXT NOT NULL,
      lang TEXT NOT NULL,
      section_key TEXT NOT NULL,
      content TEXT NOT NULL
    );
    CREATE INDEX idx_wiki_section_species ON wikipedia_section(species_slug);

    CREATE TABLE recipe (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT UNIQUE NOT NULL,
      nom_fr TEXT NOT NULL,
      name_en TEXT,
      type TEXT,
      difficulty TEXT,
      prep_minutes INTEGER,
      photo TEXT,
      description TEXT,
      ingredients TEXT,
      steps TEXT,
      notes TEXT,
      cautions TEXT,
      obsidian_path TEXT
    );

    CREATE TABLE recipe_season (
      recipe_id INTEGER NOT NULL,
      month INTEGER NOT NULL,
      FOREIGN KEY(recipe_id) REFERENCES recipe(id)
    );

    CREATE TABLE recipe_species (
      recipe_id INTEGER NOT NULL,
      species_slug TEXT NOT NULL,
      role TEXT DEFAULT 'primary',
      FOREIGN KEY(recipe_id) REFERENCES recipe(id)
    );

    CREATE INDEX idx_recipe_slug ON recipe(slug);
    CREATE INDEX idx_recipe_type ON recipe(type);
    CREATE INDEX idx_recipe_season ON recipe_season(month);
    CREATE INDEX idx_recipe_season_recipe ON recipe_season(recipe_id);
    CREATE INDEX idx_recipe_species_recipe ON recipe_species(recipe_id);
    CREATE INDEX idx_recipe_species_slug ON recipe_species(species_slug);

    CREATE TABLE garden_plant (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT UNIQUE NOT NULL,
      nom_fr TEXT NOT NULL,
      name_en TEXT,
      scientific TEXT,
      family TEXT,
      type TEXT,
      cycle TEXT,
      hardiness_zone_min INTEGER,
      sun TEXT,
      water TEXT,
      soil TEXT,
      sowing_method TEXT,
      spacing_cm INTEGER,
      days_to_harvest TEXT,
      photo TEXT,
      body TEXT
    );
    CREATE INDEX idx_garden_slug ON garden_plant(slug);
    CREATE INDEX idx_garden_type ON garden_plant(type);
    CREATE INDEX idx_garden_cycle ON garden_plant(cycle);

    CREATE TABLE garden_calendar (
      garden_plant_id INTEGER NOT NULL,
      action TEXT NOT NULL,
      month INTEGER NOT NULL,
      FOREIGN KEY(garden_plant_id) REFERENCES garden_plant(id)
    );
    CREATE INDEX idx_garden_cal_plant ON garden_calendar(garden_plant_id);
    CREATE INDEX idx_garden_cal_month ON garden_calendar(month);
    CREATE INDEX idx_garden_cal_action ON garden_calendar(action);

    CREATE TABLE garden_companion (
      garden_plant_id INTEGER NOT NULL,
      other TEXT NOT NULL,
      relation TEXT NOT NULL,
      FOREIGN KEY(garden_plant_id) REFERENCES garden_plant(id)
    );
    CREATE INDEX idx_garden_comp_plant ON garden_companion(garden_plant_id);

    CREATE TABLE indigenous_knowledge (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      species_slug TEXT NOT NULL,
      nation TEXT NOT NULL,
      region TEXT,
      category TEXT,
      use_fr TEXT,
      use_en TEXT,
      source_citation TEXT,
      source_url TEXT,
      notes TEXT
    );
    CREATE INDEX idx_indig_species ON indigenous_knowledge(species_slug);
    CREATE INDEX idx_indig_nation ON indigenous_knowledge(nation);
    CREATE INDEX idx_indig_category ON indigenous_knowledge(category);

    CREATE VIRTUAL TABLE species_fts USING fts5(
      nom_fr,
      name_en,
      scientific,
      family,
      content='species',
      content_rowid='id',
      tokenize='unicode61'
    );

    CREATE TRIGGER species_ai AFTER INSERT ON species BEGIN
      INSERT INTO species_fts(rowid, nom_fr, name_en, scientific, family)
      VALUES (new.id, new.nom_fr, new.name_en, new.scientific, new.family);
    END;
  `);
}

function insertSpecies(db, sp) {
  const insert = db.prepare(`
    INSERT INTO species (
      slug, nom_fr, name_en, scientific, family, type, indigene, toxicite,
      photo_main, obsidian_path,
      description_fr, description_en,
      identification_fr, identification_en,
      habitat_fr, habitat_en,
      preparation_fr, preparation_en,
      cautions_fr, cautions_en,
      confusions_fr, confusions_en
    ) VALUES (
      @slug, @nom_fr, @name_en, @scientific, @family, @type, @indigene, @toxicite,
      @photo_main, @obsidian_path,
      @description_fr, @description_en,
      @identification_fr, @identification_en,
      @habitat_fr, @habitat_en,
      @preparation_fr, @preparation_en,
      @cautions_fr, @cautions_en,
      @confusions_fr, @confusions_en
    )
  `);

  const result = insert.run({
    slug: sp.slug,
    nom_fr: sp.nom_fr,
    name_en: sp.name_en,
    scientific: sp.scientific,
    family: sp.family,
    type: sp.type,
    indigene: sp.indigene,
    toxicite: sp.toxicite,
    photo_main: sp.photo_url || null,
    obsidian_path: sp.obsidian_path,
    description_fr: sp.description_fr || '',
    description_en: sp.description_en || '',
    identification_fr: sp.identification_fr || '',
    identification_en: sp.identification_en || '',
    habitat_fr: sp.habitat_fr || '',
    habitat_en: sp.habitat_en || '',
    preparation_fr: sp.preparation_fr || '',
    preparation_en: sp.preparation_en || '',
    cautions_fr: sp.cautions_fr || '',
    cautions_en: sp.cautions_en || '',
    confusions_fr: sp.confusions_fr || '',
    confusions_en: sp.confusions_en || '',
  });

  return result.lastInsertRowid;
}

function insertRelations(db, speciesId, sp) {
  const insertHabitat = db.prepare('INSERT INTO habitats (species_id, habitat) VALUES (?, ?)');
  for (const h of sp.habitats) {
    if (h) insertHabitat.run(speciesId, h);
  }

  const insertPartie = db.prepare('INSERT INTO parties_utiles (species_id, partie) VALUES (?, ?)');
  for (const p of sp.parties_utiles) {
    if (p) insertPartie.run(speciesId, p);
  }

  const insertUse = db.prepare(`
    INSERT INTO uses (species_id, category, category_label, description_fr, description_en)
    VALUES (?, ?, ?, ?, ?)
  `);
  for (const u of sp.uses) {
    insertUse.run(speciesId, u.category, u.category_label, u.description_fr, u.description_en);
  }

  const insertSeason = db.prepare(`
    INSERT INTO seasons (species_id, month, what_fr, what_en) VALUES (?, ?, ?, ?)
  `);
  for (const s of sp.seasons) {
    const months = parseMonths(s.month_label);
    for (const m of months) {
      insertSeason.run(speciesId, m, s.what, '');
    }
  }
}

function insertRecipes(db, recipes) {
  const insert = db.prepare(`
    INSERT INTO recipe (slug, nom_fr, name_en, type, difficulty, prep_minutes,
                        photo, description, ingredients, steps, notes, cautions,
                        obsidian_path)
    VALUES (@slug, @nom_fr, @name_en, @type, @difficulty, @prep_minutes,
            @photo, @description, @ingredients, @steps, @notes, @cautions,
            @obsidian_path)
  `);
  const insertSeason = db.prepare('INSERT INTO recipe_season (recipe_id, month) VALUES (?, ?)');
  const insertSpecies = db.prepare('INSERT INTO recipe_species (recipe_id, species_slug, role) VALUES (?, ?, ?)');

  let inserted = 0;
  for (const r of recipes) {
    try {
      const result = insert.run({
        slug: r.slug,
        nom_fr: r.nom_fr,
        name_en: r.name_en,
        type: r.type,
        difficulty: r.difficulty,
        prep_minutes: r.prep_minutes,
        photo: r.photo_url || null,
        description: r.description || '',
        ingredients: r.ingredients || '',
        steps: r.steps || '',
        notes: r.notes || '',
        cautions: r.cautions || '',
        obsidian_path: r.obsidian_path,
      });
      const id = result.lastInsertRowid;
      for (const m of r.season_months) insertSeason.run(id, m);
      for (const s of r.species_primary) insertSpecies.run(id, s, 'primary');
      for (const s of r.species_optional) insertSpecies.run(id, s, 'optional');
      inserted++;
    } catch (err) {
      console.error(`  ✗ recipe ${r.slug}: ${err.message}`);
    }
  }
  return inserted;
}

async function main() {
  if (!existsSync(INPUT)) {
    console.error(`Input not found: ${INPUT}`);
    console.error('Run: npm run parse');
    process.exit(1);
  }

  if (existsSync(DB_PATH)) {
    unlinkSync(DB_PATH);
    console.log(`Removed existing ${DB_PATH}`);
  }

  const data = JSON.parse(await readFile(INPUT, 'utf-8'));
  const RECIPES_PATH = join(ROOT, 'data', 'recipes.json');
  const recipesData = existsSync(RECIPES_PATH)
    ? JSON.parse(await readFile(RECIPES_PATH, 'utf-8'))
    : [];

  const db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  createSchema(db);
  console.log(`Created schema in ${DB_PATH}`);

  const tx = db.transaction((species) => {
    let inserted = 0;
    for (const sp of species) {
      try {
        const id = insertSpecies(db, sp);
        insertRelations(db, id, sp);
        inserted++;
      } catch (err) {
        console.error(`  ✗ ${sp.slug}: ${err.message}`);
      }
    }
    return inserted;
  });

  const count = tx(data);
  console.log(`Inserted ${count}/${data.length} species`);

  if (recipesData.length > 0) {
    const recipeTx = db.transaction((rs) => insertRecipes(db, rs));
    const recipeCount = recipeTx(recipesData);
    console.log(`Inserted ${recipeCount}/${recipesData.length} recipes`);
  }

  // Garden plants
  const GARDEN_PATH = join(ROOT, 'data', 'garden.json');
  if (existsSync(GARDEN_PATH)) {
    const garden = JSON.parse(await readFile(GARDEN_PATH, 'utf-8'));
    const insertGP = db.prepare(`
      INSERT INTO garden_plant
        (slug, nom_fr, name_en, scientific, family, type, cycle,
         hardiness_zone_min, sun, water, soil, sowing_method,
         spacing_cm, days_to_harvest, photo, body)
      VALUES
        (@slug, @nom_fr, @name_en, @scientific, @family, @type, @cycle,
         @hardiness_zone_min, @sun, @water, @soil, @sowing_method,
         @spacing_cm, @days_to_harvest, @photo, @body)
    `);
    const insertCal = db.prepare('INSERT INTO garden_calendar (garden_plant_id, action, month) VALUES (?, ?, ?)');
    const insertComp = db.prepare('INSERT INTO garden_companion (garden_plant_id, other, relation) VALUES (?, ?, ?)');

    const gardenTx = db.transaction((rows) => {
      let n = 0;
      for (const g of rows) {
        try {
          const result = insertGP.run({
            slug: g.slug, nom_fr: g.nom_fr, name_en: g.name_en, scientific: g.scientific,
            family: g.family, type: g.type, cycle: g.cycle,
            hardiness_zone_min: g.hardiness_zone_min, sun: g.sun, water: g.water,
            soil: g.soil, sowing_method: g.sowing_method, spacing_cm: g.spacing_cm,
            days_to_harvest: g.days_to_harvest, photo: g.photo_url || null, body: g.body || '',
          });
          const id = result.lastInsertRowid;
          for (const m of g.semis_interieur) insertCal.run(id, 'semis-interieur', m);
          for (const m of g.semis_direct) insertCal.run(id, 'semis-direct', m);
          for (const m of g.transplant) insertCal.run(id, 'transplant', m);
          for (const m of g.bulbe_automne) insertCal.run(id, 'bulbe-automne', m);
          for (const m of g.recolte) insertCal.run(id, 'recolte', m);
          for (const c of (g.companions || [])) insertComp.run(id, c, 'companion');
          for (const c of (g.enemies || [])) insertComp.run(id, c, 'enemy');
          n++;
        } catch (err) { console.error(`  ✗ garden ${g.slug}: ${err.message}`); }
      }
      return n;
    });
    const n = gardenTx(garden);
    console.log(`Inserted ${n}/${garden.length} garden plants`);
  }

  const TRAD_PATH = join(ROOT, 'data', 'traditions.json');
  if (existsSync(TRAD_PATH)) {
    const trad = JSON.parse(await readFile(TRAD_PATH, 'utf-8'));
    const insertTrad = db.prepare(`
      INSERT INTO indigenous_knowledge
        (species_slug, nation, region, category, use_fr, use_en,
         source_citation, source_url, notes)
      VALUES
        (@species_slug, @nation, @region, @category, @use_fr, @use_en,
         @source_citation, @source_url, @notes)
    `);
    const tradTx = db.transaction((rows) => {
      let n = 0;
      for (const r of rows) {
        try { insertTrad.run(r); n++; }
        catch (err) { console.error(`  ✗ trad ${r.species_slug}/${r.nation}: ${err.message}`); }
      }
      return n;
    });
    const n = tradTx(trad);
    console.log(`Inserted ${n}/${trad.length} traditional knowledge entries`);
  }

  // Stats
  const habitats = db.prepare('SELECT COUNT(DISTINCT habitat) AS n FROM habitats').get();
  const uses = db.prepare('SELECT COUNT(*) AS n FROM uses').get();
  const seasons = db.prepare('SELECT COUNT(*) AS n FROM seasons').get();
  console.log(`  Habitats: ${habitats.n} unique`);
  console.log(`  Uses entries: ${uses.n}`);
  console.log(`  Season entries: ${seasons.n}`);

  db.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
