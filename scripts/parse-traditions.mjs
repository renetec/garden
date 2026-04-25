// Parse Indigenous knowledge files (Savoirs-Traditionnels/*.md) → data/traditions.json
//
// Each file's frontmatter has:
//   species_slug: string
//   entries: array of { nation, category, use_fr, use_en, source, source_url?, notes? }
//
// Output flat JSON list: [{ species_slug, nation, category, use_fr, use_en, source, ... }]

import { readFile, readdir, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, basename, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import matter from 'gray-matter';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const VAULT = join(process.env.HOME, 'Documents/obsidian-vault/Plantes-Bas-St-Laurent/Savoirs-Traditionnels');
const OUTPUT = join(ROOT, 'data', 'traditions.json');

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
    const { data } = matter(raw);
    const slug = data.species_slug || basename(f, '.md');
    const entries = Array.isArray(data.entries) ? data.entries : [];
    let n = 0;
    for (const e of entries) {
      if (!e.nation || (!e.use_fr && !e.use_en)) continue;
      out.push({
        species_slug: slug,
        nation: e.nation,
        region: e.region || '',
        category: e.category || 'autre',
        use_fr: e.use_fr || '',
        use_en: e.use_en || '',
        source_citation: e.source || '',
        source_url: e.source_url || '',
        notes: e.notes || '',
      });
      n++;
    }
    console.log(`  ✓ ${f} → ${n} entries`);
  }

  await mkdir(dirname(OUTPUT), { recursive: true });
  await writeFile(OUTPUT, JSON.stringify(out, null, 2), 'utf-8');
  console.log(`\nParsed ${out.length} traditional knowledge entries → ${OUTPUT}`);
}

main().catch((err) => { console.error(err); process.exit(1); });
