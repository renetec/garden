// Parse recipe markdown files (Recettes/*.md) → data/recipes.json
//
// Schema mirrors species parser: frontmatter + sections.
// Sections we extract: Description, Ingrédients, Étapes, Notes, Précautions.

import { readFile, readdir, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, basename, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import matter from 'gray-matter';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const VAULT = join(process.env.HOME, 'Documents/obsidian-vault/Plantes-Bas-St-Laurent/Recettes');
const OUTPUT = join(ROOT, 'data', 'recipes.json');

function extractSection(body, headerRegex) {
  const m = body.match(headerRegex);
  if (!m) return '';
  const start = m.index + m[0].length;
  const rest = body.slice(start);
  const next = rest.match(/^##\s+/m);
  return (next ? rest.slice(0, next.index) : rest).trim();
}

async function parseFile(filepath) {
  const raw = await readFile(filepath, 'utf-8');
  const { data: fm, content: body } = matter(raw);
  const slug = basename(filepath, '.md');

  return {
    slug,
    nom_fr: fm.nom_fr || '',
    name_en: fm.name_en || '',
    type: fm.type || 'autre',
    difficulty: fm.difficulty || '',
    prep_minutes: typeof fm.prep_minutes === 'number' ? fm.prep_minutes : null,
    photo_url: fm.photo || '',
    season_months: Array.isArray(fm.saison_mois) ? fm.saison_mois.filter((m) => m >= 1 && m <= 12) : [],
    species_primary: Array.isArray(fm.species) ? fm.species : [],
    species_optional: Array.isArray(fm.species_optional) ? fm.species_optional : [],
    description: extractSection(body, /^## Description\s*$/m),
    ingredients: extractSection(body, /^## Ingrédients?.*$/m),
    steps: extractSection(body, /^## Étapes.*$/m),
    notes: extractSection(body, /^## Notes\s*$/m),
    cautions: extractSection(body, /^## ⚠️ Précautions.*$/m),
    obsidian_path: filepath.replace(process.env.HOME, '~'),
  };
}

async function main() {
  if (!existsSync(VAULT)) {
    console.error(`Recettes folder not found: ${VAULT}`);
    process.exit(1);
  }

  const files = (await readdir(VAULT)).filter((f) => f.endsWith('.md') && !f.startsWith('_'));
  const recipes = [];

  for (const f of files) {
    try {
      const r = await parseFile(join(VAULT, f));
      recipes.push(r);
      console.log(`  ✓ ${f} → ${r.slug}`);
    } catch (err) {
      console.error(`  ✗ ${f}: ${err.message}`);
    }
  }

  await mkdir(dirname(OUTPUT), { recursive: true });
  await writeFile(OUTPUT, JSON.stringify(recipes, null, 2), 'utf-8');
  console.log(`\nParsed ${recipes.length} recipes → ${OUTPUT}`);
}

main().catch((err) => { console.error(err); process.exit(1); });
