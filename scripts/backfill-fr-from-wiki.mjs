// For stubs where nom_fr is empty, derive it from the Wikipedia FR page title
// stored in `wiki_fr_url`. Updates the markdown file's frontmatter so the next
// pipeline run picks it up. Idempotent — only writes when nom_fr is empty.

import { readFile, readdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import matter from 'gray-matter';

const VAULT = join(process.env.HOME, 'Documents/obsidian-vault/Plantes-Bas-St-Laurent');
const DIRS = ['Arbres', 'Arbustes', 'Plantes', 'Champignons', 'Fougeres-Mousses'];

function frTitleFromUrl(url) {
  // https://fr.wikipedia.org/wiki/Quatre-temps_(plante) → "Quatre-temps"
  // https://fr.wikipedia.org/wiki/Sapin_baumier → "Sapin baumier"
  const m = url?.match(/\/wiki\/([^?#]+)/);
  if (!m) return null;
  let title = decodeURIComponent(m[1]);
  // Strip parenthetical disambiguation
  title = title.replace(/_+\([^)]*\)\s*$/, '');
  // Underscore → space
  title = title.replace(/_/g, ' ');
  return title.trim();
}

let scanned = 0, updated = 0, skipped = 0;

for (const d of DIRS) {
  const dir = join(VAULT, d);
  if (!existsSync(dir)) continue;
  for (const f of await readdir(dir)) {
    if (!f.endsWith('.md') || f.startsWith('_')) continue;
    scanned++;
    const filepath = join(dir, f);
    const raw = await readFile(filepath, 'utf-8');
    const parsed = matter(raw);
    const fm = parsed.data;

    const hasFr = (fm.nom_fr || '').trim();
    if (hasFr) { skipped++; continue; }
    if (!fm.wiki_fr_url) { skipped++; continue; }

    const title = frTitleFromUrl(fm.wiki_fr_url);
    if (!title) { skipped++; continue; }

    fm.nom_fr = title;
    const out = matter.stringify(parsed.content, fm);
    await writeFile(filepath, out, 'utf-8');
    updated++;
    if (updated <= 5) console.log(`  + ${f}: nom_fr = "${title}"`);
  }
}

console.log(`\nScanned ${scanned}, updated ${updated} with FR name from Wikipedia, skipped ${skipped} (already had FR or no wiki_fr_url)`);
