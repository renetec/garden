<script>
  import { onMount } from 'svelte';
  import { browser } from '$app/environment';
  import { lang, t } from '$lib/lang.svelte.js';
  import { listGardenPlants } from '$lib/db.js';
  import { GARDEN_TYPE_ICONS } from '$lib/garden-labels.js';
  import { photoSrc } from '$lib/photo.js';

  let plants = $state([]);
  let typeFilter = $state(null);
  let loading = $state(true);

  onMount(async () => {
    if (!browser) return;
    try { plants = await listGardenPlants(); }
    finally { loading = false; }
  });

  let filtered = $derived(typeFilter ? plants.filter((p) => p.type === typeFilter) : plants);
</script>

<svelte:head><title>{t('Jardin', 'Garden')}</title></svelte:head>

<h1 class="font-display text-3xl text-forest-900 mb-2">🌻 {t('Jardin Bas-Saint-Laurent', 'Bas-Saint-Laurent Garden')}</h1>
<p class="text-stone-600 mb-4">
  {t(
    'Plantes cultivées adaptées au climat zone 3b-5a (côte 4b-5a, intérieur 3b-4a).',
    'Cultivated plants adapted to zone 3b-5a climate (coast 4b-5a, interior 3b-4a).'
  )}
</p>
<p class="mb-6">
  <a href="/jardin/calendrier" class="text-forest-700 hover:underline">📅 {t('Voir le calendrier mensuel', 'View monthly calendar')} →</a>
</p>

<div class="flex flex-wrap gap-2 mb-6">
  <button
    class="px-3 py-1 rounded-full border text-sm {typeFilter === null ? 'bg-forest-700 text-white border-forest-700' : 'border-stone-300'}"
    onclick={() => (typeFilter = null)}>{t('Tout', 'All')}</button>
  {#each Object.entries(GARDEN_TYPE_ICONS) as [k, info]}
    <button
      class="px-3 py-1 rounded-full border text-sm {typeFilter === k ? 'bg-forest-700 text-white border-forest-700' : 'border-stone-300'}"
      onclick={() => (typeFilter = typeFilter === k ? null : k)}>
      {info.icon} {lang.value === 'en' ? info.en : info.fr}
    </button>
  {/each}
</div>

{#if loading}
  <p class="text-stone-500">{t('Chargement...', 'Loading...')}</p>
{:else}
  <p class="text-sm text-stone-500 mb-3">{filtered.length} {t('plantes', 'plants')}</p>
  <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
    {#each filtered as p (p.id)}
      <a href="/jardin/{p.slug}" class="bg-white rounded-lg shadow-sm hover:shadow-md transition border border-stone-200 overflow-hidden block">
        <div class="aspect-square bg-stone-100 relative">
          {#if p.photo}
            <img src={photoSrc(p.photo)} alt="" loading="lazy" class="w-full h-full object-cover" />
          {:else}
            <div class="w-full h-full flex items-center justify-center text-5xl text-stone-300">
              {GARDEN_TYPE_ICONS[p.type]?.icon || '🌱'}
            </div>
          {/if}
          <span class="absolute top-2 left-2 bg-white/80 px-1.5 py-0.5 rounded text-base">
            {GARDEN_TYPE_ICONS[p.type]?.icon || '🌱'}
          </span>
        </div>
        <div class="p-3">
          <p class="font-medium leading-tight text-sm">{lang.value === 'en' ? (p.name_en || p.nom_fr) : p.nom_fr}</p>
          <p class="text-xs text-stone-500 mt-1 capitalize">{p.cycle}</p>
          <div class="flex flex-wrap gap-1 mt-2 text-xs">
            {#if p.hardiness_zone_min}
              <span class="px-1.5 py-0.5 bg-stone-100 rounded">Zone {p.hardiness_zone_min}+</span>
            {/if}
            {#if p.days_to_harvest}
              <span class="px-1.5 py-0.5 bg-stone-100 rounded">⏱ {p.days_to_harvest}j</span>
            {/if}
          </div>
        </div>
      </a>
    {/each}
  </div>
{/if}
