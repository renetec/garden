// Parse Obsidian markdown species files → JSON intermediate
// Reads ~/Documents/obsidian-vault/Plantes-Bas-St-Laurent/{Arbres,Arbustes,Plantes,Champignons,...}/*.md
// Outputs data/species.json

import { readFile, readdir, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, basename, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import matter from 'gray-matter';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const VAULT = join(process.env.HOME, 'Documents/obsidian-vault/Plantes-Bas-St-Laurent');
const SPECIES_DIRS = ['Arbres', 'Arbustes', 'Plantes', 'Champignons', 'Fougeres-Mousses'];
const OUTPUT = join(ROOT, 'data', 'species.json');

// Section headers we extract bilingual content from
const SECTIONS = [
  { key: 'description', pattern: /^## Description\s*$/m },
  { key: 'identification', pattern: /^## Identification.*$/m },
  { key: 'habitat', pattern: /^## Habitat\s*$/m },
  { key: 'preparation', pattern: /^## Préparation.*$/m },
  { key: 'cautions', pattern: /^## ⚠️ Précautions.*$/m },
  { key: 'confusions', pattern: /^## Confusions.*$/m },
];

function extractBilingualSection(body, headerPattern) {
  // Find section, extract until next ## heading
  const headerMatch = body.match(headerPattern);
  if (!headerMatch) return { fr: '', en: '' };

  const start = headerMatch.index + headerMatch[0].length;
  const rest = body.slice(start);
  const nextHeader = rest.match(/^## /m);
  const sectionBody = nextHeader ? rest.slice(0, nextHeader.index) : rest;

  // Try to find ### FR / ### EN subsections
  const frMatch = sectionBody.match(/###\s+FR\s*\n([\s\S]*?)(?=###\s+EN|$)/);
  const enMatch = sectionBody.match(/###\s+EN\s*\n([\s\S]*?)(?=###\s+|$)/);

  if (frMatch || enMatch) {
    return {
      fr: (frMatch?.[1] || '').trim(),
      en: (enMatch?.[1] || '').trim(),
    };
  }

  // No subsections — store as-is in fr (raw body)
  return { fr: sectionBody.trim(), en: '' };
}

function extractUses(body) {
  // Find ## Usages / Uses section
  const headerMatch = body.match(/^## Usages.*$/m);
  if (!headerMatch) return [];

  const start = headerMatch.index + headerMatch[0].length;
  const rest = body.slice(start);
  const nextHeader = rest.match(/^## /m);
  const sectionBody = nextHeader ? rest.slice(0, nextHeader.index) : rest;

  // Each ### represents a use category
  const uses = [];
  const useBlocks = sectionBody.split(/^### /m).slice(1);

  for (const block of useBlocks) {
    const firstLine = block.split('\n')[0];
    const restBlock = block.slice(firstLine.length + 1);

    // Category: strip leading emoji, "/ English label", trailing qualifier, "+ extra"
    const category = firstLine
      .replace(/^[^\p{L}]+/u, '')        // leading emoji/punct
      .replace(/\s+\/.*$/, '')           // "/ Edible"
      .replace(/\s*[⭐*🌟✨].*$/, '')     // "⭐ excellent"
      .replace(/\s*\+.*$/, '')           // "+ jardin"
      .trim()
      .toLowerCase();

    if (!category || category.length < 3) continue;

    // Try **FR:** ... **EN:** pattern
    const frMatch = restBlock.match(/\*\*FR:\*\*\s*([\s\S]*?)(?=\*\*EN:\*\*|$)/);
    const enMatch = restBlock.match(/\*\*EN:\*\*\s*([\s\S]*?)$/);

    uses.push({
      category,
      category_label: firstLine.trim(),
      description_fr: (frMatch?.[1] || '').trim(),
      description_en: (enMatch?.[1] || (frMatch ? '' : restBlock)).trim(),
    });
  }

  return uses;
}

function extractSeasons(body) {
  // Find season table in ## Saison récolte section
  const headerMatch = body.match(/^## Saison récolte.*$/m);
  if (!headerMatch) return [];

  const start = headerMatch.index + headerMatch[0].length;
  const rest = body.slice(start);
  const nextHeader = rest.match(/^## /m);
  const sectionBody = nextHeader ? rest.slice(0, nextHeader.index) : rest;

  // Parse markdown table rows
  const seasons = [];
  const lines = sectionBody.split('\n');
  for (const line of lines) {
    if (!line.startsWith('|')) continue;
    if (line.includes('---')) continue;
    if (line.toLowerCase().includes('mois') && line.toLowerCase().includes('quoi')) continue;

    const cells = line.split('|').map((c) => c.trim()).filter(Boolean);
    if (cells.length < 2) continue;

    const monthCell = cells[0];
    const what = cells.slice(1).join(' | ');

    seasons.push({ month_label: monthCell, what });
  }

  return seasons;
}

function slugFromFilename(filepath) {
  return basename(filepath, '.md');
}

async function parseFile(filepath, type) {
  const raw = await readFile(filepath, 'utf-8');
  const { data: fm, content: body } = matter(raw);

  const slug = slugFromFilename(filepath);

  const species = {
    slug,
    nom_fr: fm.nom_fr || '',
    name_en: fm.name_en || '',
    scientific: fm.nom_scientifique || '',
    family: fm.famille || '',
    type: fm.type || type.toLowerCase().slice(0, -1), // Arbres → arbre
    indigene: fm.indigene || '',
    toxicite: fm.toxicite || '',
    photo_url: fm.photo || '',
    obsidian_path: filepath.replace(process.env.HOME, '~'),
    habitats: Array.isArray(fm.habitat) ? fm.habitat : [],
    seasons_meta: Array.isArray(fm.saison_recolte) ? fm.saison_recolte : [],
    parties_utiles: Array.isArray(fm.parties_utiles) ? fm.parties_utiles : [],
    use_categories: Array.isArray(fm.usages) ? fm.usages : [],
  };

  // Extract bilingual sections
  for (const { key, pattern } of SECTIONS) {
    const { fr, en } = extractBilingualSection(body, pattern);
    species[`${key}_fr`] = fr;
    species[`${key}_en`] = en;
  }

  species.uses = extractUses(body);
  species.seasons = extractSeasons(body);

  return species;
}

async function main() {
  if (!existsSync(VAULT)) {
    console.error(`Vault not found: ${VAULT}`);
    process.exit(1);
  }

  const all = [];

  for (const dir of SPECIES_DIRS) {
    const fullDir = join(VAULT, dir);
    if (!existsSync(fullDir)) continue;

    const files = await readdir(fullDir);
    for (const f of files) {
      if (!f.endsWith('.md')) continue;
      if (f.startsWith('_')) continue;

      const filepath = join(fullDir, f);
      try {
        const sp = await parseFile(filepath, dir);
        all.push(sp);
        console.log(`  ✓ ${dir}/${f} → ${sp.slug}`);
      } catch (err) {
        console.error(`  ✗ ${dir}/${f}: ${err.message}`);
      }
    }
  }

  await mkdir(dirname(OUTPUT), { recursive: true });
  await writeFile(OUTPUT, JSON.stringify(all, null, 2), 'utf-8');
  console.log(`\nParsed ${all.length} species → ${OUTPUT}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
