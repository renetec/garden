// iNaturalist API helpers — fetch observations for a species in Bas-Saint-Laurent
// Caches in-memory (per session) + localStorage (7 days) to avoid re-hitting iNat
// when navigating species pages.

const INAT_API = 'https://api.inaturalist.org/v1';
const BBOX = { swlat: 47.0, swlng: -70.5, nelat: 49.5, nelng: -66.5 };
const CACHE_TTL_MS = 7 * 24 * 3600 * 1000;
const memCache = new Map();

function lsGet(key) {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Date.now() - parsed.t > CACHE_TTL_MS) return null;
    return parsed.data;
  } catch { return null; }
}

function lsSet(key, data) {
  if (typeof localStorage === 'undefined') return;
  try { localStorage.setItem(key, JSON.stringify({ t: Date.now(), data })); }
  catch {}
}

async function fetchTaxonId(scientific) {
  const cleaned = scientific.replace(/\s*\(.*?\)\s*/g, ' ').trim();
  const key = 'inat_tax_' + cleaned;

  if (memCache.has(key)) return memCache.get(key);
  const ls = lsGet(key);
  if (ls !== null) { memCache.set(key, ls); return ls; }

  const url = `${INAT_API}/taxa?q=${encodeURIComponent(cleaned)}&rank=species&per_page=5`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Taxa lookup failed: HTTP ${res.status}`);
  const data = await res.json();

  let id = null;
  for (const t of data.results || []) {
    if (t.name?.toLowerCase() === cleaned.toLowerCase()) { id = t.id; break; }
  }
  if (id === null && data.results?.length) id = data.results[0].id;

  memCache.set(key, id);
  lsSet(key, id);
  return id;
}

export async function fetchObservations(scientific, max = 200) {
  if (!scientific) return [];
  const key = 'inat_obs_' + scientific;

  if (memCache.has(key)) return memCache.get(key);
  const ls = lsGet(key);
  if (ls !== null) { memCache.set(key, ls); return ls; }

  const id = await fetchTaxonId(scientific);
  if (!id) { memCache.set(key, []); lsSet(key, []); return []; }

  const params = new URLSearchParams({
    taxon_id: String(id),
    swlat: String(BBOX.swlat),
    swlng: String(BBOX.swlng),
    nelat: String(BBOX.nelat),
    nelng: String(BBOX.nelng),
    per_page: String(max),
    quality_grade: 'research',
    geo: 'true',
    geoprivacy: 'open',
  });

  const res = await fetch(`${INAT_API}/observations?${params}`);
  if (!res.ok) throw new Error(`Observations failed: HTTP ${res.status}`);
  const data = await res.json();

  const obs = (data.results || [])
    .filter((o) => o.geojson?.coordinates?.length === 2)
    .map((o) => ({
      id: o.id,
      lat: o.geojson.coordinates[1],
      lon: o.geojson.coordinates[0],
      date: o.observed_on,
      user: o.user?.login,
      obscured: o.obscured ? 1 : 0,
      photo: o.photos?.[0]?.url?.replace('square', 'small') || null,
    }));

  memCache.set(key, obs);
  lsSet(key, obs);
  return obs;
}

export async function fetchSpeciesCounts(bbox, { iconic = 'Plantae,Fungi', perPage = 100, locale = 'fr' } = {}) {
  const params = new URLSearchParams({
    nelat: String(bbox.nelat),
    nelng: String(bbox.nelng),
    swlat: String(bbox.swlat),
    swlng: String(bbox.swlng),
    iconic_taxa: iconic,
    rank: 'species',
    quality_grade: 'research',
    per_page: String(perPage),
    locale,
  });
  const key = 'inat_sc_' + params.toString();

  if (memCache.has(key)) return memCache.get(key);
  const ls = lsGet(key);
  if (ls !== null) { memCache.set(key, ls); return ls; }

  const res = await fetch(`${INAT_API}/observations/species_counts?${params}`);
  if (!res.ok) throw new Error(`species_counts failed: HTTP ${res.status}`);
  const data = await res.json();

  const list = (data.results || []).map((r) => ({
    count: r.count,
    taxon_id: r.taxon?.id,
    scientific: r.taxon?.name,
    common: r.taxon?.preferred_common_name,
    iconic: r.taxon?.iconic_taxon_name,
    photo: r.taxon?.default_photo?.medium_url,
    rank: r.taxon?.rank,
  })).filter((r) => r.scientific);

  memCache.set(key, list);
  lsSet(key, list);
  return list;
}

export function inatObservationsUrl(scientific) {
  const cleaned = scientific.replace(/\s*\(.*?\)\s*/g, ' ').trim();
  const params = new URLSearchParams({
    taxon_name: cleaned,
    swlat: String(BBOX.swlat),
    swlng: String(BBOX.swlng),
    nelat: String(BBOX.nelat),
    nelng: String(BBOX.nelng),
    quality_grade: 'research',
  });
  return `https://www.inaturalist.org/observations?${params}`;
}
