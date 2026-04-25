// Find species files with duplicate scientific names. Keep the curated one
// (no `stub: true` in frontmatter); delete the rest. If all are stubs, keep
// the first alphabetically.

import { readdir, readFile, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import matter from 'gray-matter';

const VAULT = join(process.env.HOME, 'Documents/obsidian-vault/Plantes-Bas-St-Laurent');
const DIRS = ['Arbres', 'Arbustes', 'Plantes', 'Champignons', 'Fougeres-Mousses'];
const DRY_RUN = process.argv.includes('--dry-run');

async function main() {
  const all = []; // {scientific, slug, path, isStub}

  for (const d of DIRS) {
    const full = join(VAULT, d);
    let files;
    try { files = await readdir(full); } catch { continue; }
    for (const f of files) {
      if (!f.endsWith('.md') || f.startsWith('_')) continue;
      const path = join(full, f);
      const raw = await readFile(path, 'utf-8');
      const { data } = matter(raw);
      const sci = (data.nom_scientifique || '').trim();
      if (!sci) continue;
      all.push({
        scientific: sci,
        slug: f.replace(/\.md$/, ''),
        path,
        isStub: data.stub === true,
      });
    }
  }

  const groups = new Map();
  for (const sp of all) {
    const k = sp.scientific.toLowerCase().replace(/\s+/g, ' ');
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(sp);
  }

  let dupGroups = 0;
  let toDelete = [];

  for (const [, group] of groups) {
    if (group.length < 2) continue;
    dupGroups++;

    // Prefer non-stub; if multiple non-stubs, keep first alphabetically
    const curated = group.filter((s) => !s.isStub).sort((a, b) => a.slug.localeCompare(b.slug));
    const stubs   = group.filter((s) => s.isStub).sort((a, b) => a.slug.localeCompare(b.slug));

    let keeper, drop;
    if (curated.length > 0) {
      keeper = curated[0];
      drop = [...curated.slice(1), ...stubs];
    } else {
      keeper = stubs[0];
      drop = stubs.slice(1);
    }

    console.log(`\n[${group[0].scientific}]`);
    console.log(`  KEEP: ${keeper.slug}${keeper.isStub ? ' (stub)' : ' (curated)'}`);
    for (const d of drop) {
      console.log(`  DROP: ${d.slug}${d.isStub ? ' (stub)' : ' (curated)'}`);
      toDelete.push(d);
    }
  }

  console.log(`\n=== Summary ===`);
  console.log(`Duplicate groups: ${dupGroups}`);
  console.log(`Files to delete:  ${toDelete.length}`);

  if (DRY_RUN) {
    console.log('Dry run — no files deleted. Re-run without --dry-run to apply.');
    return;
  }

  for (const d of toDelete) {
    await unlink(d.path);
  }
  console.log(`Deleted ${toDelete.length} duplicate files.`);
  console.log('\nNext: cd /home/rene/1688/plant-app && npm run pipeline');
}

main().catch((err) => { console.error(err); process.exit(1); });
