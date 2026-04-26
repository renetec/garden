<script>
  import { browser } from '$app/environment';
  import { lang, t } from '$lib/lang.svelte.js';
  import { searchMunicipality } from '$lib/locations.js';
  import { fetchSpeciesCounts, inatObservationsUrl } from '$lib/inat.js';
  import { getNamesByScientific } from '$lib/db.js';
  import { TYPES } from '$lib/labels.js';

  let query = $state('');
  let suggestions = $state([]);
  let selected = $state(null);
  let loading = $state(false);
  let species = $state([]);
  let knownNames = $state({});
  let typeFilter = $state(null);
  let error = $state(null);

  let searchTimer;
  $effect(() => {
    const q = query;
    if (!browser) return;
    clearTimeout(searchTimer);
    if (!q || q.length < 2) { suggestions = []; return; }
    searchTimer = setTimeout(async () => {
      try { suggestions = await searchMunicipality(q); }
      catch (err) { console.error(err); }
    }, 200);
  });

  async function pick(muni) {
    selected = muni;
    suggestions = [];
    query = muni.nom;
    loading = true;
    species = [];
    error = null;

    try {
      const bbox = {
        swlat: muni.bbox_min_lat,
        swlng: muni.bbox_min_lon,
        nelat: muni.bbox_max_lat,
        nelng: muni.bbox_max_lon,
      };
      const list = await fetchSpeciesCounts(bbox, { perPage: 200, locale: lang.value });
      species = list;
      knownNames = await getNamesByScientific(list.map((s) => s.scientific));
    } catch (err) {
      console.error(err);
      error = err.message || String(err);
    } finally {
      loading = false;
    }
  }

  function iconForIconic(iconic) {
    if (iconic === 'Fungi') return TYPES.champignon.icon;
    if (iconic === 'Plantae') return TYPES.plante.icon;
    return '🌿';
  }

  let filtered = $derived(
    typeFilter
      ? species.filter((s) => (typeFilter === 'fungi' ? s.iconic === 'Fungi' : s.iconic !== 'Fungi'))
      : species
  );
</script>

<svelte:head><title>{t('Explorer par ville', 'Explore by city')}</title></svelte:head>

<h1 class="font-display text-3xl text-forest-900 mb-2">
  {t('Explorer par ville', 'Explore by City')}
</h1>
<p class="text-stone-600 mb-4">
  {t(
    'Cherche une municipalité du Québec pour voir tout ce que les naturalistes y ont observé.',
    'Search a Quebec municipality to see everything naturalists have observed there.'
  )}
</p>

<div class="relative mb-6 max-w-md">
  <input
    type="search"
    bind:value={query}
    placeholder={t('Ex. Saint-Pacôme, Rimouski...', 'Ex. Saint-Pacôme, Rimouski...')}
    class="w-full px-4 py-2 border border-stone-300 rounded-lg focus:outline-none focus:border-forest-500"
    autocomplete="off"
  />
  {#if suggestions.length > 0}
    <ul class="absolute z-10 w-full mt-1 bg-white border border-stone-300 rounded-lg shadow-lg max-h-72 overflow-y-auto">
      {#each suggestions as s (s.id)}
        <li>
          <button
            class="w-full text-left px-3 py-2 hover:bg-forest-50 flex items-center justify-between"
            onclick={() => pick(s)}
          >
            <span>{s.nom}</span>
            {#if s.population}
              <span class="text-xs text-stone-500">{s.population.toLocaleString('fr-CA')} hab.</span>
            {/if}
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</div>

{#if selected}
  <div class="mb-4 flex items-baseline justify-between flex-wrap gap-2">
    <h2 class="font-display text-2xl text-forest-700">
      📍 {selected.nom}
      {#if selected.population}
        <span class="text-sm text-stone-500 font-normal">{selected.population.toLocaleString('fr-CA')} hab.</span>
      {/if}
    </h2>
    <div class="flex gap-2">
      <button
        class="px-3 py-1 rounded border text-sm {typeFilter === null ? 'bg-forest-700 text-white border-forest-700' : 'border-stone-300'}"
        onclick={() => (typeFilter = null)}>{t('Tout', 'All')}</button>
      <button
        class="px-3 py-1 rounded border text-sm {typeFilter === 'plants' ? 'bg-forest-700 text-white border-forest-700' : 'border-stone-300'}"
        onclick={() => (typeFilter = typeFilter === 'plants' ? null : 'plants')}>🌿 {t('Plantes', 'Plants')}</button>
      <button
        class="px-3 py-1 rounded border text-sm {typeFilter === 'fungi' ? 'bg-forest-700 text-white border-forest-700' : 'border-stone-300'}"
        onclick={() => (typeFilter = typeFilter === 'fungi' ? null : 'fungi')}>🍄 {t('Champignons', 'Mushrooms')}</button>
    </div>
  </div>

  {#if loading}
    <div class="text-center py-12">
      <div class="inline-block animate-spin rounded-full h-10 w-10 border-4 border-forest-300 border-t-forest-700"></div>
      <p class="mt-2 text-stone-500">{t('Recherche iNaturalist...', 'Querying iNaturalist...')}</p>
    </div>
  {:else if error}
    <p class="text-red-700">{error}</p>
  {:else if species.length === 0}
    <p class="text-stone-500">{t('Aucune observation trouvée.', 'No observations found.')}</p>
  {:else}
    <p class="text-sm text-stone-500 mb-3">
      {filtered.length} {t('espèce(s) — triée(s) par nombre d\'observations', 'species — sorted by observation count')}
    </p>
    <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
      {#each filtered as sp (sp.taxon_id)}
        {@const known = knownNames[sp.scientific?.toLowerCase()]}
        {@const slug = known?.slug}
        {@const href = slug ? `/species/${slug}` : `https://www.inaturalist.org/taxa/${sp.taxon_id}`}
        {@const external = !slug}
        {@const localFr = known?.nom_fr}
        {@const localEn = known?.name_en}
        {@const displayName = lang.value === 'en'
          ? (localEn || sp.common || localFr || sp.scientific)
          : (localFr || sp.common || localEn || sp.scientific)}
        <a
          href={href}
          target={external ? '_blank' : undefined}
          rel={external ? 'noopener' : undefined}
          class="group block bg-white rounded-lg shadow-sm hover:shadow-md transition overflow-hidden border border-stone-200"
        >
          <div class="aspect-square bg-stone-100 relative">
            {#if sp.photo}
              <img src={sp.photo} alt="" loading="lazy" class="w-full h-full object-cover" />
            {:else}
              <div class="w-full h-full flex items-center justify-center text-5xl text-stone-300">
                {iconForIconic(sp.iconic)}
              </div>
            {/if}
            <span class="absolute top-2 right-2 bg-black/60 text-white text-xs px-2 py-0.5 rounded">
              {sp.count} obs
            </span>
            {#if external}
              <span class="absolute top-2 left-2 bg-stone-100/90 text-stone-700 text-xs px-2 py-0.5 rounded">↗ iNat</span>
            {/if}
          </div>
          <div class="p-3">
            <p class="font-medium text-sm leading-tight">
              {displayName}
            </p>
            <p class="text-xs text-stone-500 italic mt-0.5 leading-tight">{sp.scientific}</p>
          </div>
        </a>
      {/each}
    </div>
  {/if}
{/if}
