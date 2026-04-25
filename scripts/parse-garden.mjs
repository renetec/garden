// Parse garden plant markdown files (Jardinage/*.md) → data/garden.json

import { readFile, readdir, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, basename, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import matter from 'gray-matter';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const VAULT = join(process.env.HOME, 'Documents/obsidian-vault/Plantes-Bas-St-Laurent/Jardinage');
const OUTPUT = join(ROOT, 'data', 'garden.json');

async function main() {
  if (!existsSync(VAULT)) {
    console.error(`Folder not found: ${VAULT}`);
    process.exit(1);
  }

  const files = (await readdir(VAULT)).filter((f) => f.endsWith('.md') && !f.startsWith('_'));
  const out = [];

  for (const f of files) {
    const path = join(VAULT, f);
    const raw = await readFile(path, 'utf-8');
    const { data: fm, content } = matter(raw);
    const slug = basename(f, '.md');
    const cal = fm.calendar || {};

    out.push({
      slug,
      nom_fr: fm.nom_fr || '',
      name_en: fm.name_en || '',
      scientific: fm.nom_scientifique || '',
      family: fm.famille || '',
      type: fm.type || '',
      cycle: fm.cycle || '',
      hardiness_zone_min: fm.hardiness_zone_min ?? null,
      sun: fm.sun || '',
      water: fm.water || '',
      soil: fm.soil || '',
      sowing_method: fm.sowing_method || '',
      spacing_cm: fm.spacing_cm ?? null,
      days_to_harvest: fm.days_to_harvest || '',
      semis_interieur: cal.semis_interieur || [],
      semis_direct: cal.semis_direct || [],
      transplant: cal.transplant || [],
      bulbe_automne: cal.bulbe_automne || [],
      recolte: cal.recolte || [],
      companions: fm.companions || [],
      enemies: fm.enemies || [],
      photo_url: fm.photo || '',
      body: content,
    });
    console.log(`  ✓ ${f}`);
  }

  await mkdir(dirname(OUTPUT), { recursive: true });
  await writeFile(OUTPUT, JSON.stringify(out, null, 2), 'utf-8');
  console.log(`\nParsed ${out.length} garden plants → ${OUTPUT}`);
}

main().catch((err) => { console.error(err); process.exit(1); });
