// Enrich stub markdown files with Wikipedia descriptions (FR + EN).
//
// For every species file with `stub: true`, query Wikipedia's REST summary
// endpoint by scientific name in both languages. If found, replace the placeholder
// Description section with the Wikipedia extract and mark `wiki_enriched: true`
// so a re-run skips already-enriched files.
//
// Idempotent. Safe to interrupt + resume. Doesn't touch curated species.

import { readFile, readdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import matter from 'gray-matter';

const VAULT = join(process.env.HOME, 'Documents/obsidian-vault/Plantes-Bas-St-Laurent');
const DIRS = ['Arbres', 'Arbustes', 'Plantes', 'Champignons', 'Fougeres-Mousses'];
const RATE_MS = 250; // Wikipedia is generous (~10 req/sec OK), be polite
const UA = 'PlantApp/0.1 (Bas-St-Laurent biodiversity guide; contact via github)';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchWikipedia(scientific, lang) {
  const cleaned = scientific.replace(/\s*\(.*?\)\s*/g, ' ').trim();
  const url = `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(cleaned)}?redirect=true`;
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
    if (res.status === 404) return null;
    if (!res.ok) return null;
    const data = await res.json();
    if (data.type === 'disambiguation') return null;
    if (!data.extract || data.extract.length < 30) return null;

    // Strip wiki citations like [1], [note 2], [a]
    const extract = data.extract
      .replace(/\[[^\]]{1,20}\]/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    return {
      extract,
      title: data.title || cleaned,
      description: data.description || '',
      url: data.content_urls?.desktop?.page || `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(cleaned)}`,
      lang,
    };
  } catch {
    return null;
  }
}

function buildDescription(fr, en) {
  const parts = [];
  if (fr) {
    parts.push('### FR');
    parts.push(fr.extract);
    parts.push(`*Source: [Wikipedia FR](${fr.url})*`);
  }
  if (en) {
    parts.push('### EN');
    parts.push(en.extract);
    parts.push(`*Source: [Wikipedia EN](${en.url})*`);
  }
  return parts.join('\n\n');
}

function replaceSection(body, header, newContent) {
  // Match "## Description" through (but not including) next "## " heading or EOF.
  const re = new RegExp(`(##\\s+${header}\\s*\\n)([\\s\\S]*?)(?=\\n##\\s+|$)`);
  if (!re.test(body)) return body;
  return body.replace(re, (_m, head) => `${head}\n${newContent}\n`);
}

async function processFile(filepath) {
  const raw = await readFile(filepath, 'utf-8');
  const parsed = matter(raw);
  const fm = parsed.data;
  let body = parsed.content;

  if (fm.stub !== true) return { status: 'not-stub' };
  if (fm.wiki_enriched === true) return { status: 'already-enriched' };
  if (!fm.nom_scientifique) return { status: 'no-scientific' };

  const fr = await fetchWikipedia(fm.nom_scientifique, 'fr');
  await sleep(RATE_MS);
  const en = await fetchWikipedia(fm.nom_scientifique, 'en');
  await sleep(RATE_MS);

  if (!fr && !en) return { status: 'not-found' };

  const newDesc = buildDescription(fr, en);
  body = replaceSection(body, 'Description', newDesc);

  fm.wiki_enriched = true;
  if (fr) fm.wiki_fr_url = fr.url;
  if (en) fm.wiki_en_url = en.url;

  const newRaw = matter.stringify(body, fm);
  await writeFile(filepath, newRaw, 'utf-8');

  return { status: 'enriched', fr: !!fr, en: !!en };
}

async function main() {
  const files = [];
  for (const d of DIRS) {
    const full = join(VAULT, d);
    if (!existsSync(full)) continue;
    for (const f of await readdir(full)) {
      if (f.endsWith('.md') && !f.startsWith('_')) files.push(join(full, f));
    }
  }
  console.log(`Scanning ${files.length} species files...`);

  const stats = { enriched: 0, frOnly: 0, enOnly: 0, both: 0, alreadyEnriched: 0, notStub: 0, notFound: 0, errors: 0 };

  for (let i = 0; i < files.length; i++) {
    try {
      const r = await processFile(files[i]);
      if (r.status === 'enriched') {
        stats.enriched++;
        if (r.fr && r.en) stats.both++;
        else if (r.fr) stats.frOnly++;
        else if (r.en) stats.enOnly++;
        process.stdout.write(`✓ ${files[i].split('/').pop()}\n`);
      } else if (r.status === 'already-enriched') {
        stats.alreadyEnriched++;
      } else if (r.status === 'not-stub') {
        stats.notStub++;
      } else if (r.status === 'not-found') {
        stats.notFound++;
        process.stdout.write(`× ${files[i].split('/').pop()} (not on wikipedia)\n`);
      }
    } catch (err) {
      stats.errors++;
      console.error(`✗ ${files[i]}: ${err.message}`);
    }
    if ((i + 1) % 100 === 0) {
      console.log(`-- progress ${i + 1}/${files.length}: enriched ${stats.enriched}, not-found ${stats.notFound}, skip-curated ${stats.notStub}, skip-already ${stats.alreadyEnriched}`);
    }
  }

  console.log('\n=== Summary ===');
  for (const [k, v] of Object.entries(stats)) console.log(`  ${k}: ${v}`);
  console.log('\nNext: cd /home/rene/1688/plant-app && npm run pipeline');
}

main().catch((err) => { console.error(err); process.exit(1); });
