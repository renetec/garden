// Merge retrieved scrape data into the SQLite DB.
// Runs AFTER build-db. Idempotent.
//
// Sources processed:
//  - data/pfaf/*.json         → pfaf_data table (matched by scientific name)
//  - data/conservation/*      → species.{conservation_status, cdpnq_category, vascan_qc_status}
//  - data/naeb/all-entries.json → indigenous_knowledge (mass insert with NAEB tag)
//  - data/ojibwe/plant-names.json → indigenous_name (Anishinaabemowin entries with audio)
//
// Scientific name matching is case-insensitive + trims parenthetical qualifiers.

import Database from 'better-sqlite3';
import { readFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const DB_PATH = join(ROOT, 'data', 'species.db');

if (!existsSync(DB_PATH)) {
  console.error('species.db not found — run npm run build-db first');
  process.exit(1);
}

const db = new Database(DB_PATH);
db.pragma('foreign_keys = ON');

function normSci(s) {
  if (!s) return '';
  const cleaned = s
    .replace(/\s*\(.*?\)\s*/g, ' ')
    .replace(/\b(var\.|ssp\.|subsp\.|f\.|fma\.|cv\.|×)\s+\S+/g, '')
    .trim()
    .toLowerCase();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  return parts.slice(0, 2).join(' ');
}

// Build a scientific-name → slug lookup once
const slugByScientific = new Map();
for (const r of db.prepare('SELECT slug, scientific FROM species WHERE scientific != \'\'').all()) {
  slugByScientific.set(normSci(r.scientific), r.slug);
}
console.log(`Indexed ${slugByScientific.size} species by scientific name`);

async function readJSON(path) {
  if (!existsSync(path)) return null;
  return JSON.parse(await readFile(path, 'utf-8'));
}

// ----- 1. PFAF -----
async function mergePFAF() {
  const files = ['data/pfaf/test.json', 'data/pfaf/pfaf-batch-100.json'];
  const all = [];
  for (const f of files) {
    const data = await readJSON(join(ROOT, f));
    if (data) all.push(...data);
  }
  if (!all.length) { console.log('PFAF: no input files'); return; }

  // Dedup: prefer entries without 'error', keep first
  const seen = new Map();
  for (const e of all) {
    if (!e.scientific_name || e.error) continue;
    const key = normSci(e.scientific_name);
    if (!seen.has(key)) seen.set(key, e);
  }

  const insert = db.prepare(`
    INSERT OR REPLACE INTO pfaf_data
      (species_slug, common_name, family, edibility_rating, medicinal_rating,
       habit, range, known_hazards, edible_uses, edible_parts, medicinal_uses,
       other_uses, cultivation_details)
    VALUES (@species_slug, @common_name, @family, @edibility_rating, @medicinal_rating,
            @habit, @range, @known_hazards, @edible_uses, @edible_parts, @medicinal_uses,
            @other_uses, @cultivation_details)
  `);

  const tx = db.transaction(() => {
    let n = 0, unmatched = 0;
    for (const e of seen.values()) {
      const slug = slugByScientific.get(normSci(e.scientific_name));
      if (!slug) { unmatched++; continue; }
      insert.run({
        species_slug: slug,
        common_name: e.common_name || null,
        family: e.family || null,
        edibility_rating: typeof e.edibility_rating === 'number' ? e.edibility_rating : null,
        medicinal_rating: typeof e.medicinal_rating === 'number' ? e.medicinal_rating : null,
        habit: e.habit || null,
        range: e.range || null,
        known_hazards: e.known_hazards || null,
        edible_uses: e.edible_uses || null,
        edible_parts: Array.isArray(e.edible_parts) ? JSON.stringify(e.edible_parts) : (e.edible_parts || null),
        medicinal_uses: e.medicinal_uses || null,
        other_uses: e.other_uses || null,
        cultivation_details: e.cultivation_details || null,
      });
      n++;
    }
    return { n, unmatched };
  });
  const { n, unmatched } = tx();
  console.log(`PFAF: ${n} merged, ${unmatched} unmatched (no species in our DB)`);
}

// ----- 2. Conservation -----
async function mergeConservation() {
  const summary = await readJSON(join(ROOT, 'data/conservation/summary.json'));
  if (!summary) { console.log('Conservation: no summary.json'); return; }

  const update = db.prepare(`
    UPDATE species
    SET conservation_status = @status,
        cdpnq_category = @cdpnq,
        vascan_qc_status = @vascan
    WHERE slug = @slug
  `);

  const tx = db.transaction(() => {
    let n = 0, unmatched = 0;
    for (const e of summary) {
      const slug = slugByScientific.get(normSci(e.scientific_name));
      if (!slug) { unmatched++; continue; }
      // Skip "secure" entries — only meaningful when there's actual concern
      if ((!e.highest_concern || e.highest_concern === 'secure' || e.highest_concern === 'sécurisée')
          && !e.cdpnq && !e.cosewic) continue;
      update.run({
        slug,
        status: e.highest_concern || null,
        cdpnq: e.cdpnq || null,
        vascan: e.vascan_qc || null,
      });
      n++;
    }
    return { n, unmatched };
  });
  const { n, unmatched } = tx();
  console.log(`Conservation: ${n} species updated with concern status, ${unmatched} unmatched`);
}

// ----- 3. NAEB → indigenous_knowledge -----
async function mergeNAEB() {
  const all = await readJSON(join(ROOT, 'data/naeb/all-entries.json'));
  if (!all) { console.log('NAEB: no all-entries.json'); return; }

  // Map NAEB tribe names to our nation labels (matching what we hand-curated)
  const tribeMap = {
    Abenaki: 'W8banaki',
    Algonquin: 'Anishinaabe',  // Algonquin = Anishinaabe family
    Cree: 'Cris',
    Iroquois: 'Haudenosaunee',
    Malecite: 'Wolastoqiyik',
    Micmac: 'Mi\'kmaq',
    Montagnais: 'Innu',
    Ojibwa: 'Anishinaabe',
  };

  // Map NAEB use_category to our category labels
  function mapCategory(c) {
    if (!c) return 'autre';
    const lower = c.toLowerCase();
    if (lower.includes('food') || lower.includes('alimentaire')) return 'alimentaire';
    if (lower.includes('drug') || lower.includes('medicine')) return 'médicinal';
    if (lower.includes('fiber') || lower.includes('material') || lower.includes('craft')) return 'matériel';
    if (lower.includes('dye') || lower.includes('teinture')) return 'matériel';
    if (lower.includes('ceremon') || lower.includes('ritual')) return 'cérémoniel';
    if (lower.includes('language') || lower.includes('name')) return 'linguistique';
    return 'autre';
  }

  const insert = db.prepare(`
    INSERT INTO indigenous_knowledge
      (species_slug, nation, region, category, use_fr, use_en, source_citation, source_url, notes)
    VALUES (@species_slug, @nation, @region, @category, @use_fr, @use_en, @source_citation, @source_url, @notes)
  `);

  // We don't want to duplicate hand-curated entries. Tag NAEB entries with notes
  // so we can distinguish + skip if a manual entry is already there.
  const existingCurated = new Set();
  for (const r of db.prepare(`
    SELECT species_slug, nation FROM indigenous_knowledge
    WHERE source_citation NOT LIKE '%Moerman%' AND source_citation NOT LIKE '%NAEB%'
  `).all()) {
    existingCurated.add(`${r.species_slug}|${r.nation}`);
  }
  console.log(`  ${existingCurated.size} curated entries already in indigenous_knowledge — won't re-insert NAEB for those`);

  const tx = db.transaction(() => {
    let n = 0, skipped = 0, unmatched = 0;
    for (const e of all) {
      const slug = slugByScientific.get(normSci(e.scientific_name));
      if (!slug) { unmatched++; continue; }
      const nation = tribeMap[e.tribe] || e.tribe;
      // Skip if we have a hand-curated entry for this species+nation pair
      if (existingCurated.has(`${slug}|${nation}`)) { skipped++; continue; }

      insert.run({
        species_slug: slug,
        nation,
        region: '',
        category: mapCategory(e.use_category),
        use_fr: e.use_description || '',
        use_en: e.use_description || '',  // NAEB is English-only, store same
        source_citation: e.source_citation ? `${e.source_citation} (via NAEB)` : 'NAEB / Moerman 1998',
        source_url: '',
        notes: e.plant_part ? `Plant part: ${e.plant_part}` : '',
      });
      n++;
    }
    return { n, skipped, unmatched };
  });
  const { n, skipped, unmatched } = tx();
  console.log(`NAEB: ${n} entries inserted (skipped ${skipped} where curated entry exists, ${unmatched} unmatched species)`);
}

// ----- 4. Ojibwe (Anishinaabemowin) → indigenous_name -----
async function mergeOjibwe() {
  const data = await readJSON(join(ROOT, 'data/ojibwe/plant-names.json'));
  if (!data) { console.log('Ojibwe: no plant-names.json'); return; }

  const insert = db.prepare(`
    INSERT INTO indigenous_name
      (species_slug, language, name, literal_meaning, audio_url, speaker,
       source_url, source_citation, english_gloss)
    VALUES (@species_slug, @language, @name, @literal_meaning, @audio_url, @speaker,
            @source_url, @source_citation, @english_gloss)
  `);

  const tx = db.transaction(() => {
    let n = 0, unmatched = 0;
    for (const e of data) {
      if (!e.anishinaabemowin) continue;
      let slug = null;
      if (e.scientific_match) {
        slug = slugByScientific.get(normSci(e.scientific_match));
      }
      if (!slug) { unmatched++; continue; }

      insert.run({
        species_slug: slug,
        language: 'Anishinaabemowin',
        name: e.anishinaabemowin,
        literal_meaning: e.literal_meaning || null,
        audio_url: e.audio_url || null,
        speaker: e.speaker || null,
        source_url: e.source_url || null,
        source_citation: 'Ojibwe People\'s Dictionary (University of Minnesota)',
        english_gloss: e.english_gloss || null,
      });
      n++;
    }
    return { n, unmatched };
  });
  const { n, unmatched } = tx();
  console.log(`Ojibwe: ${n} Anishinaabemowin names linked to species, ${unmatched} no scientific match`);
}

// ----- Marie-Victorin Flore Laurentienne -----
async function mergeMV() {
  const all = await readJSON(join(ROOT, 'data/marie-victorin/by-species.json'));
  if (!all) { console.log('Marie-Victorin: no input'); return; }
  const insert = db.prepare(`
    INSERT OR REPLACE INTO marie_victorin
      (species_slug, scientific_name_mv, common_name_qc, description_paragraph,
       habitat_paragraph, elder_or_folk_notes, regional_variants, page)
    VALUES (@species_slug, @sci, @qc, @desc, @hab, @notes, @rv, @page)
  `);
  const tx = db.transaction(() => {
    let n = 0, unmatched = 0;
    for (const e of all) {
      const sci = e.scientific_name_mv;
      if (!sci) continue;
      const slug = slugByScientific.get(normSci(sci));
      if (!slug) { unmatched++; continue; }
      if (!e.description_paragraph && !e.habitat_paragraph && !e.elder_or_folk_notes) continue;
      insert.run({
        species_slug: slug,
        sci,
        qc: e.common_name_qc || null,
        desc: e.description_paragraph || null,
        hab: e.habitat_paragraph || null,
        notes: e.elder_or_folk_notes || null,
        rv: Array.isArray(e.regional_variants) ? JSON.stringify(e.regional_variants) : null,
        page: e.page || null,
      });
      n++;
    }
    return { n, unmatched };
  });
  const { n, unmatched } = tx();
  console.log(`Marie-Victorin: ${n} entries merged, ${unmatched} unmatched`);
}

// ----- Wikipedia Uses sections -----
async function mergeWikiUses() {
  const dir = join(ROOT, 'data/wikipedia-uses');
  if (!existsSync(dir)) { console.log('Wikipedia uses: no folder'); return; }
  const files = (await readdir(dir)).filter((f) => f.endsWith('.json') && !f.startsWith('_'));
  const insert = db.prepare(`
    INSERT INTO wikipedia_section (species_slug, lang, section_key, content)
    VALUES (@species_slug, @lang, @section_key, @content)
  `);
  let nSpecies = 0, nSections = 0;
  for (const f of files) {
    const data = JSON.parse(await readFile(join(dir, f), 'utf-8'));
    const sci = data.scientific_name;
    if (!sci) continue;
    const slug = slugByScientific.get(normSci(sci));
    if (!slug) continue;
    for (const lang of ['fr', 'en']) {
      const sections = data[lang] || {};
      for (const [key, content] of Object.entries(sections)) {
        if (content && typeof content === 'string' && content.trim().length > 20) {
          insert.run({ species_slug: slug, lang, section_key: key, content: content.trim() });
          nSections++;
        }
      }
    }
    nSpecies++;
  }
  console.log(`Wikipedia Uses: ${nSpecies} species merged, ${nSections} sections inserted`);
}

async function mergeIndigDict(source, lang, file) {
  const data = await readJSON(join(ROOT, file));
  if (!data) { console.log(`${source}: no input`); return; }
  const insert = db.prepare(`
    INSERT INTO indigenous_name
      (species_slug, language, name, literal_meaning, audio_url, speaker,
       source_url, source_citation, english_gloss)
    VALUES (@species_slug, @language, @name, @literal_meaning, @audio_url, @speaker,
            @source_url, @source_citation, @english_gloss)
  `);
  const findByEn = db.prepare(`SELECT slug FROM species WHERE LOWER(name_en) = ? LIMIT 1`);
  const tx = db.transaction(() => {
    let n = 0, unmatched = 0;
    for (const e of data) {
      const name = e.name || e.wolastoqey_name || e.cree_name || e.innu_name;
      if (!name) continue;
      let slug = null;
      if (e.scientific_match) slug = slugByScientific.get(normSci(e.scientific_match));
      if (!slug && e.english_gloss) {
        const row = findByEn.get(e.english_gloss.toLowerCase().trim());
        if (row) slug = row.slug;
      }
      if (!slug) { unmatched++; continue; }
      // Compose literal_meaning to include syllabics if present
      let lm = e.literal_meaning || e.definition_fr || null;
      if (e.syllabics) lm = (lm ? `${e.syllabics} — ${lm}` : e.syllabics);
      insert.run({
        species_slug: slug,
        language: lang,
        name,
        literal_meaning: lm,
        audio_url: e.audio_url || null,
        speaker: e.speaker || null,
        source_url: e.source_url || null,
        source_citation: source,
        english_gloss: e.english_gloss || null,
      });
      n++;
    }
    return { n, unmatched };
  });
  const { n, unmatched } = tx();
  console.log(`${source}: ${n} ${lang} names linked, ${unmatched} unmatched`);
}

async function mergeFrFill() {
  const found = (await readJSON(join(ROOT, 'data/fr-fill/found.json'))) || [];
  const derived = (await readJSON(join(ROOT, 'data/fr-fill/derived.json'))) || [];
  const upd = db.prepare(`UPDATE species SET nom_fr = ? WHERE slug = ? AND (nom_fr IS NULL OR nom_fr = '')`);
  let nFound = 0, nDerived = 0;
  for (const e of found) {
    const name = (e.name_fr || '').split(/[,;]/)[0].trim();
    if (!name) continue;
    if (upd.run(name, e.slug).changes) nFound++;
  }
  for (const e of derived) {
    const name = (e.name_fr || '').split(/[,;]/)[0].trim();
    if (!name) continue;
    if (name.toLowerCase() === (e.scientific || '').toLowerCase()) continue;
    if (upd.run(name, e.slug).changes) nDerived++;
  }
  console.log(`FR-fill: ${nFound} from research + ${nDerived} etymology-derived`);
}

async function mergeINat() {
  const m = await readJSON(join(ROOT, 'data/inat/multilingual.json'));
  const p = await readJSON(join(ROOT, 'data/inat/phenology.json'));
  if (!m && !p) { console.log('iNat: no input'); return; }
  const updFr = db.prepare(`UPDATE species SET nom_fr = ? WHERE slug = ? AND (nom_fr IS NULL OR nom_fr = '')`);
  const updEn = db.prepare(`UPDATE species SET name_en = ? WHERE slug = ? AND (name_en IS NULL OR name_en = '')`);
  const updTaxon = db.prepare(`UPDATE species SET inat_taxon_id = ? WHERE slug = ? AND inat_taxon_id IS NULL`);
  const updPeak = db.prepare(`UPDATE species SET peak_months = ? WHERE slug = ?`);
  let frFilled = 0, enFilled = 0, taxonSet = 0, peakSet = 0;
  const tx = db.transaction(() => {
    for (const e of (m?.species || [])) {
      const slug = slugByScientific.get(normSci(e.scientific));
      if (!slug) continue;
      if (e.taxon_id && updTaxon.run(e.taxon_id, slug).changes) taxonSet++;
      const fr = (e.common_names || []).find((c) => c.lexicon === 'french' && c.is_valid);
      const en = (e.common_names || []).find((c) => c.lexicon === 'english' && c.is_valid);
      if (fr?.name && updFr.run(fr.name, slug).changes) frFilled++;
      if (en?.name && updEn.run(en.name, slug).changes) enFilled++;
    }
    const arr = Array.isArray(p) ? p : (p?.species || Object.values(p || {}));
    for (const e of arr) {
      const slug = slugByScientific.get(normSci(e.scientific_name || e.scientific));
      if (!slug || !e.observations_by_month) continue;
      const months = Object.entries(e.observations_by_month).map(([k, v]) => [Number(k), v]);
      const total = months.reduce((s, [, v]) => s + v, 0);
      if (total < 5) continue;
      const peak = months.filter(([, v]) => v >= total * 0.15).map(([k]) => k).sort((a, b) => a - b);
      if (peak.length) { updPeak.run(peak.join(','), slug); peakSet++; }
    }
  });
  tx();
  console.log(`iNat: ${frFilled} FR + ${enFilled} EN names filled, ${taxonSet} taxon_ids, ${peakSet} peak-month entries`);
}

async function mergeVASCAN() {
  const fr = await readJSON(join(ROOT, 'data/vascan/fr-names.json'));
  const en = await readJSON(join(ROOT, 'data/vascan/en-names.json'));
  if (!fr && !en) { console.log('VASCAN: no input'); return; }
  const updFr = db.prepare(`UPDATE species SET nom_fr = ? WHERE slug = ? AND (nom_fr IS NULL OR nom_fr = '')`);
  const updEn = db.prepare(`UPDATE species SET name_en = ? WHERE slug = ? AND (name_en IS NULL OR name_en = '')`);
  let frFilled = 0, enFilled = 0, frSkip = 0, enSkip = 0;
  const tx = db.transaction(() => {
    for (const e of (fr || [])) {
      const slug = slugByScientific.get(normSci(e.scientific_name));
      if (!slug || !e.name_fr) { frSkip++; continue; }
      const r = updFr.run(e.name_fr.trim(), slug);
      if (r.changes) frFilled++;
    }
    for (const e of (en || [])) {
      const slug = slugByScientific.get(normSci(e.scientific_name));
      if (!slug || !e.name_en) { enSkip++; continue; }
      const r = updEn.run(e.name_en.trim(), slug);
      if (r.changes) enFilled++;
    }
  });
  tx();
  console.log(`VASCAN: ${frFilled} FR names filled, ${enFilled} EN names filled (existing names kept)`);
}

await mergePFAF();
await mergeConservation();
await mergeNAEB();
await mergeOjibwe();
await mergeMV();
await mergeWikiUses();
await mergeVASCAN();
await mergeINat();
await mergeFrFill();
await mergeIndigDict('Innu-aimun Dictionary (Tshakapesh)', 'Innu-aimun', 'data/innu/plant-names.json');
await mergeIndigDict('East Cree Dictionary', 'Eastern Cree', 'data/cree/plant-names.json');
await mergeIndigDict('Wolastoqey Latuwewakon (UNB/PMP)', 'Wolastoqey', 'data/wolastoqey/plant-names.json');

console.log('\n=== Final counts ===');
console.log('pfaf_data:           ', db.prepare('SELECT COUNT(*) AS n FROM pfaf_data').get().n);
console.log('species w/ concern:  ', db.prepare(`SELECT COUNT(*) AS n FROM species WHERE conservation_status IS NOT NULL OR cdpnq_category IS NOT NULL`).get().n);
console.log('indigenous_knowledge:', db.prepare('SELECT COUNT(*) AS n FROM indigenous_knowledge').get().n);
console.log('indigenous_name:     ', db.prepare('SELECT COUNT(*) AS n FROM indigenous_name').get().n);
console.log('marie_victorin:      ', db.prepare('SELECT COUNT(*) AS n FROM marie_victorin').get().n);
console.log('wikipedia_section:   ', db.prepare('SELECT COUNT(*) AS n FROM wikipedia_section').get().n);

db.close();
