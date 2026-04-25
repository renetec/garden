<script>
  import { browser } from '$app/environment';
  import { onMount } from 'svelte';
  import { lang, t } from '$lib/lang.svelte.js';
  import { listUseCategories, speciesByUse } from '$lib/db.js';
  import { USE_ICONS } from '$lib/labels.js';
  import SpeciesCard from '$lib/SpeciesCard.svelte';

  let cats = $state([]);
  let active = $state(null);
  let speciesList = $state([]);

  onMount(async () => {
    if (!browser) return;
    try {
      cats = await listUseCategories();
    } catch (err) {
      console.error(err);
    }
  });

  async function select(c) {
    active = c;
    speciesList = await speciesByUse(c);
  }
</script>

<svelte:head><title>{t('Usages', 'Uses')}</title></svelte:head>

<h1 class="font-display text-3xl text-forest-900 mb-4">{t('Par usage', 'By Use')}</h1>

<div class="flex flex-wrap gap-2 mb-6">
  {#each cats as c}
    <button
      onclick={() => select(c.category)}
      class="px-3 py-1 rounded-full border {active === c.category ? 'bg-forest-700 text-white border-forest-700' : 'border-stone-300 hover:border-forest-500'}"
    >
      {USE_ICONS[c.category] || '📌'} <span class="capitalize">{c.category}</span>
      <span class="text-xs opacity-70">({c.n})</span>
    </button>
  {/each}
</div>

{#if active}
  <h2 class="font-display text-xl text-forest-700 mb-3 capitalize">
    {USE_ICONS[active] || ''} {active}
  </h2>
  <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
    {#each speciesList as sp (sp.id)}
      <SpeciesCard species={sp} />
    {/each}
  </div>
{:else}
  <p class="text-stone-500">{t('Sélectionne un usage.', 'Select a use.')}</p>
{/if}
