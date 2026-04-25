// Bulk-import species stubs from iNaturalist for Bas-Saint-Laurent
//
// Hits /observations/species_counts which returns species ranked by observation
// count for a given bounding box. Covers what people actually see in the area
// (vs GBIF which returns lots of obscure records).
//
// For each species:
//  - taxonomy + common names (FR + EN via locale switching)
//  - default photo URL
//  - generates a minimal stub markdown file with #stub tag
//  - writes to the Obsidian vault, type-routed (plants → Plantes/, fungi → Champignons/)
//
// Skips slugs that already exist (don't clobber hand-curated entries).

import { writeFile, mkdir, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const VAULT = join(process.env.HOME, 'Documents/obsidian-vault/Plantes-Bas-St-Laurent');

// Bas-Saint-Laurent bounding box (approximate, Kamouraska to Matapédia)
const BBOX = { swlat: 47.0, swlng: -70.5, nelat: 49.5, nelng: -66.5 };

// How many species to pull per iconic taxon
// Override via env vars LIMIT_PLANTS / LIMIT_FUNGI
const LIMIT_PLANTS = parseInt(process.env.LIMIT_PLANTS || '2000');
const LIMIT_FUNGI = parseInt(process.env.LIMIT_FUNGI || '500');

const RATE_MS = 1100; // iNat: ~1 req/sec

const INAT = 'https://api.inaturalist.org/v1';

async function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

async function fetchJson(url, locale = 'en') {
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'PlantApp/0.1 (Bas-St-Laurent biodiversity)',
      'Accept-Language': locale,
    },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
  return res.json();
}

async function fetchTopSpecies(iconicTaxon, limit) {
  // species_counts returns species ordered by observation count for the bbox
  const params = new URLSearchParams({
    nelat: String(BBOX.nelat),
    nelng: String(BBOX.nelng),
    swlat: String(BBOX.swlat),
    swlng: String(BBOX.swlng),
    iconic_taxa: iconicTaxon,
    rank: 'species',
    quality_grade: 'research',
    per_page: String(Math.min(500, limit)),
  });

  const all = [];
  let page = 1;
  while (all.length < limit) {
    params.set('page', String(page));
    const data = await fetchJson(`${INAT}/observations/species_counts?${params}`);
    const results = data.results || [];
    if (results.length === 0) break;
    all.push(...results);
    if (results.length < parseInt(params.get('per_page'))) break;
    page++;
    await sleep(RATE_MS);
    if (page > 20) break; // safety cap (10000 species ceiling)
  }

  return all.slice(0, limit);
}

async function fetchTaxonNames(taxonId) {
  // Get taxon detail in both locales for names
  const [en, fr] = await Promise.all([
    fetchJson(`${INAT}/taxa/${taxonId}?locale=en`).catch(() => null),
    sleep(200).then(() => fetchJson(`${INAT}/taxa/${taxonId}?locale=fr`)).catch(() => null),
  ]);
  return {
    en: en?.results?.[0]?.preferred_common_name || '',
    fr: fr?.results?.[0]?.preferred_common_name || '',
    family: en?.results?.[0]?.ancestors?.find((a) => a.rank === 'family')?.name || '',
    classRank: en?.results?.[0]?.ancestors?.find((a) => a.rank === 'class')?.name || '',
  };
}

function slugify(name) {
  if (!name) return '';
  let s = name.toLowerCase().trim();
  s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  s = s.replace(/[^a-z0-9]+/g, '-');
  return s.replace(/^-+|-+$/g, '');
}

function pickType(iconicTaxon, classRank) {
  if (iconicTaxon === 'Fungi') return { type: 'champignon', dir: 'Champignons' };
  if (iconicTaxon === 'Plantae') {
    // Tracheophyta classes: Pinopsida=conifers, Magnoliopsida=dicot, Liliopsida=monocot
    // Polypodiopsida=ferns, Bryopsida=mosses
    if (classRank === 'Polypodiopsida' || classRank === 'Bryopsida') {
      return { type: 'fougere', dir: 'Fougeres-Mousses' };
    }
    // Default: plantes (user can manually re-route to Arbres/Arbustes)
    return { type: 'plante', dir: 'Plantes' };
  }
  return { type: 'plante', dir: 'Plantes' };
}

function buildStub({ scientific, family, names, type, photoUrl, photoAttribution, photoLicense, observationCount }) {
  const nomFr = names.fr || '';
  const nameEn = names.en || '';
  return `---
nom_fr: ${nomFr}
name_en: ${nameEn}
nom_scientifique: ${scientific}
famille: ${family}
type: ${type}
indigene:
habitat: []
saison_recolte: []
parties_utiles: []
usages: []
toxicite:
photo: ${photoUrl || ''}
sources: [iNaturalist, GBIF, VASCAN]
inat_observations: ${observationCount}
stub: true
---

# ${nomFr || scientific} / ${nameEn || scientific}
*${scientific}* — Famille: ${family}

${photoUrl ? `![photo](${photoUrl})\n*Photo: ${photoAttribution || 'iNaturalist'} (${photoLicense || 'CC'})*\n` : '<!-- Pas de photo trouvée -->'}

> 🚧 **Stub auto-importé** — observations iNaturalist région Bas-Saint-Laurent: ${observationCount}.
> Compléter manuellement description, usages, précautions.
>
> 🚧 **Auto-imported stub** — iNaturalist observations in Bas-Saint-Laurent: ${observationCount}.
> Manual completion of description, uses, cautions needed.

## Description

### FR
À compléter — recherche perso requise.

### EN
To complete — personal research required.

## Identification

À compléter / To complete.

## Habitat

À compléter / To complete.

## Saison récolte / Harvest season

À compléter / To complete.

## Usages / Uses

### 🍽️ Comestible / Edible
À compléter / To complete.

### 💊 Médicinal / Medicinal
À compléter / To complete.

### Autres / Other
À compléter / To complete.

## ⚠️ Précautions / Cautions

⚠️ **Vérifier toxicité avant tout usage.** / **Verify toxicity before any use.**

## Confusions / Look-alikes

À compléter / To complete.

## Sources

- VASCAN: https://data.canadensys.net/vascan/search?q=${encodeURIComponent(scientific)}
- iNaturalist: https://inaturalist.ca/taxa/search?q=${encodeURIComponent(scientific)}
- GBIF: https://www.gbif.org/species/search?q=${encodeURIComponent(scientific)}
- PFAF: https://pfaf.org/user/Search.aspx?q=${encodeURIComponent(scientific)}

## Tags

#${type} #stub #a-completer #inat-imported
`;
}

async function gatherExisting() {
  // Returns { slugs: Set, scientifics: Set } — both keyed lower for matching.
  const slugs = new Set();
  const scientifics = new Set();
  const dirs = ['Arbres', 'Arbustes', 'Plantes', 'Champignons', 'Fougeres-Mousses'];
  for (const d of dirs) {
    const full = join(VAULT, d);
    if (!existsSync(full)) continue;
    const files = await readdir(full);
    for (const f of files) {
      if (!f.endsWith('.md')) continue;
      if (f.startsWith('_')) continue;
      slugs.add(f.replace(/\.md$/, ''));
      // Cheap scan for nom_scientifique line in frontmatter — avoids parsing every file
      try {
        const raw = await (await import('node:fs/promises')).readFile(join(full, f), 'utf-8');
        const m = raw.match(/^nom_scientifique:\s*(.+)$/m);
        if (m) scientifics.add(m[1].trim().toLowerCase().replace(/\s+/g, ' '));
      } catch {}
    }
  }
  return { slugs, scientifics };
}

async function main() {
  if (!existsSync(VAULT)) {
    console.error(`Vault not found: ${VAULT}`);
    process.exit(1);
  }

  const existing = await gatherExisting();
  console.log(`Existing entries: ${existing.slugs.size} slugs, ${existing.scientifics.size} scientific names`);

  console.log(`\nFetching top ${LIMIT_PLANTS} plants in BSL bbox...`);
  const plants = await fetchTopSpecies('Plantae', LIMIT_PLANTS);
  console.log(`  Got ${plants.length} plant species`);

  await sleep(RATE_MS);
  console.log(`\nFetching top ${LIMIT_FUNGI} fungi...`);
  const fungi = await fetchTopSpecies('Fungi', LIMIT_FUNGI);
  console.log(`  Got ${fungi.length} fungi species`);

  const allSpecies = [
    ...plants.map((s) => ({ ...s, _iconic: 'Plantae' })),
    ...fungi.map((s) => ({ ...s, _iconic: 'Fungi' })),
  ];

  let created = 0;
  let skipped = 0;
  let errored = 0;

  for (let i = 0; i < allSpecies.length; i++) {
    const sp = allSpecies[i];
    const taxon = sp.taxon;
    if (!taxon || !taxon.name) continue;

    const scientific = taxon.name;
    const sciKey = scientific.trim().toLowerCase().replace(/\s+/g, ' ');

    process.stdout.write(`[${i + 1}/${allSpecies.length}] ${scientific}... `);

    // Pre-check scientific name before paying for the name-fetch round-trip
    if (existing.scientifics.has(sciKey)) {
      console.log(`⏭  scientific exists`);
      skipped++;
      continue;
    }

    let names;
    try {
      names = await fetchTaxonNames(taxon.id);
    } catch (err) {
      console.log(`✗ name fetch error`);
      errored++;
      await sleep(RATE_MS);
      continue;
    }
    await sleep(RATE_MS);

    const slug = slugify(names.fr) || slugify(names.en) || slugify(scientific);
    if (!slug) { console.log('✗ no slug'); skipped++; continue; }

    if (existing.slugs.has(slug)) {
      console.log(`⏭  slug exists`);
      skipped++;
      continue;
    }

    const { type, dir } = pickType(sp._iconic, names.classRank);
    const outDir = join(VAULT, dir);
    await mkdir(outDir, { recursive: true });
    const outFile = join(outDir, `${slug}.md`);

    if (existsSync(outFile)) {
      console.log(`⏭  file exists`);
      skipped++;
      continue;
    }

    const photo = taxon.default_photo;
    const md = buildStub({
      scientific,
      family: names.family,
      names,
      type,
      photoUrl: photo?.medium_url || '',
      photoAttribution: photo?.attribution || '',
      photoLicense: photo?.license_code || '',
      observationCount: sp.count || 0,
    });

    await writeFile(outFile, md, 'utf-8');
    existing.slugs.add(slug);
    existing.scientifics.add(sciKey);
    created++;
    console.log(`✓ ${dir}/${slug}.md`);
  }

  console.log(`\n=== Summary ===`);
  console.log(`Created: ${created}`);
  console.log(`Skipped: ${skipped}`);
  console.log(`Errors:  ${errored}`);
  console.log(`\nNext: cd /home/rene/1688/plant-app && npm run pipeline`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
