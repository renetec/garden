<script>
  import { page } from '$app/state';
  import { browser } from '$app/environment';
  import { onMount } from 'svelte';
  import { lang, t } from '$lib/lang.svelte.js';
  import { listHabitats, speciesByHabitat } from '$lib/db.js';
  import SpeciesCard from '$lib/SpeciesCard.svelte';

  let habitats = $state([]);
  let active = $state(null);
  let speciesList = $state([]);

  onMount(async () => {
    if (!browser) return;
    try {
      habitats = await listHabitats();
      const fromUrl = page.url.searchParams.get('h');
      if (fromUrl) await select(fromUrl);
    } catch (err) {
      console.error(err);
    }
  });

  async function select(h) {
    active = h;
    speciesList = await speciesByHabitat(h);
  }
</script>

<svelte:head><title>{t('Habitats', 'Habitats')}</title></svelte:head>

<h1 class="font-display text-3xl text-forest-900 mb-4">{t('Par habitat', 'By Habitat')}</h1>

<div class="flex flex-wrap gap-2 mb-6">
  {#each habitats as h}
    <button
      onclick={() => select(h.habitat)}
      class="px-3 py-1 rounded-full border {active === h.habitat ? 'bg-forest-700 text-white border-forest-700' : 'border-stone-300 hover:border-forest-500'}"
    >
      {h.habitat.replaceAll('-', ' ')} <span class="text-xs opacity-70">({h.n})</span>
    </button>
  {/each}
</div>

{#if active}
  <h2 class="font-display text-xl text-forest-700 mb-3 capitalize">{active.replaceAll('-', ' ')}</h2>
  <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
    {#each speciesList as sp (sp.id)}
      <SpeciesCard species={sp} />
    {/each}
  </div>
{:else}
  <p class="text-stone-500">{t('Sélectionne un habitat.', 'Select a habitat.')}</p>
{/if}
