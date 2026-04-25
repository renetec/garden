<script>
  import { onMount } from 'svelte';
  import { browser } from '$app/environment';
  import { lang, t } from '$lib/lang.svelte.js';
  import { listSpecies, harvestableThisMonth } from '$lib/db.js';
  import { TYPES, MONTHS_FR, MONTHS_EN } from '$lib/labels.js';
  import { photoSrc } from '$lib/photo.js';
  import SpeciesCard from '$lib/SpeciesCard.svelte';

  let allSpecies = $state([]);
  let thisMonth = $state([]);
  let search = $state('');
  let typeFilter = $state(null);
  let loading = $state(true);
  let dbError = $state(null);

  const currentMonth = new Date().getMonth() + 1;

  onMount(async () => {
    if (!browser) return;
    try {
      [allSpecies, thisMonth] = await Promise.all([
        listSpecies(),
        harvestableThisMonth(currentMonth),
      ]);
    } catch (err) {
      console.error('DB load failed:', err);
      dbError = err.message || String(err);
    } finally {
      loading = false;
    }
  });

  let filtered = $derived.by(() => {
    let list = allSpecies;
    if (typeFilter) list = list.filter((s) => s.type === typeFilter);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter((s) =>
        s.nom_fr?.toLowerCase().includes(q) ||
        s.name_en?.toLowerCase().includes(q) ||
        s.scientific?.toLowerCase().includes(q) ||
        s.family?.toLowerCase().includes(q)
      );
    }
    return list;
  });

  let monthLabel = $derived(lang.value === 'en' ? MONTHS_EN[currentMonth] : MONTHS_FR[currentMonth]);
</script>

<svelte:head>
  <title>{t('Espèces du Bas-Saint-Laurent', 'Species of Bas-Saint-Laurent')}</title>
</svelte:head>

{#if loading}
  <div class="text-center py-20">
    <div class="inline-block animate-spin rounded-full h-12 w-12 border-4 border-forest-300 border-t-forest-700"></div>
    <p class="mt-3 text-stone-500">{t('Chargement de la base...', 'Loading database...')}</p>
  </div>
{:else if dbError}
  <div class="bg-red-50 border border-red-300 text-red-800 rounded-lg p-4">
    <p class="font-bold">⚠️ {t('Erreur chargement DB', 'DB load error')}</p>
    <code class="text-sm">{dbError}</code>
  </div>
{:else}
  {#if thisMonth.length > 0}
    <section class="mb-8">
      <h2 class="font-display text-2xl text-forest-700 mb-3">
        {t('À récolter en', 'Harvest in')} {monthLabel}
      </h2>
      <div class="flex gap-3 overflow-x-auto pb-3 -mx-4 px-4 snap-x">
        {#each thisMonth as sp}
          <a href="/species/{sp.slug}" class="flex-shrink-0 w-32 snap-start">
            {#if sp.photo_main}
              <img src={photoSrc(sp.photo_main)} alt="" class="w-32 h-32 object-cover rounded-lg shadow" loading="lazy" />
            {:else}
              <div class="w-32 h-32 bg-stone-200 rounded-lg flex items-center justify-center text-3xl">
                {TYPES[sp.type]?.icon || '🌿'}
              </div>
            {/if}
            <p class="mt-1 text-xs font-medium leading-tight">
              {lang.value === 'en' ? sp.name_en : sp.nom_fr}
            </p>
            <p class="text-xs text-stone-500 leading-tight">{sp.what_fr || ''}</p>
          </a>
        {/each}
      </div>
    </section>
  {/if}

  <section>
    <div class="flex flex-col sm:flex-row gap-3 mb-6">
      <input
        type="search"
        bind:value={search}
        placeholder={t('Recherche nom, famille...', 'Search name, family...')}
        class="flex-1 px-4 py-2 border border-stone-300 rounded-lg focus:outline-none focus:border-forest-500"
      />

      <div class="flex gap-2 overflow-x-auto">
        <button
          class="px-3 py-2 rounded-lg border whitespace-nowrap {typeFilter === null ? 'bg-forest-700 text-white border-forest-700' : 'border-stone-300'}"
          onclick={() => (typeFilter = null)}
        >
          {t('Tout', 'All')}
        </button>
        {#each Object.entries(TYPES) as [key, info]}
          <button
            class="px-3 py-2 rounded-lg border whitespace-nowrap {typeFilter === key ? 'bg-forest-700 text-white border-forest-700' : 'border-stone-300'}"
            onclick={() => (typeFilter = typeFilter === key ? null : key)}
          >
            {info.icon} {lang.value === 'en' ? info.en : info.fr}
          </button>
        {/each}
      </div>
    </div>

    <p class="text-sm text-stone-500 mb-3">
      {filtered.length} {t('espèce(s)', 'species')}
    </p>

    <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
      {#each filtered as sp (sp.id)}
        <SpeciesCard species={sp} />
      {/each}
    </div>

    {#if filtered.length === 0}
      <p class="text-center text-stone-500 py-12">
        {t('Aucune espèce trouvée.', 'No species found.')}
      </p>
    {/if}
  </section>
{/if}
