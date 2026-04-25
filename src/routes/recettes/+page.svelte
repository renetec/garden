<script>
  import { onMount } from 'svelte';
  import { browser } from '$app/environment';
  import { lang, t } from '$lib/lang.svelte.js';
  import { listRecipes } from '$lib/db.js';
  import { RECIPE_TYPE_ICONS, DIFFICULTY_LABELS, MONTHS_FR, MONTHS_EN } from '$lib/labels.js';

  let all = $state([]);
  let typeFilter = $state(null);
  let monthFilter = $state(null);
  let loading = $state(true);

  const currentMonth = new Date().getMonth() + 1;

  onMount(async () => {
    if (!browser) return;
    try { all = await listRecipes(); }
    finally { loading = false; }
  });

  let types = $derived([...new Set(all.map((r) => r.type))].sort());

  let filtered = $derived.by(() => {
    let list = all;
    if (typeFilter) list = list.filter((r) => r.type === typeFilter);
    if (monthFilter) {
      // Need to filter by month — but we don't have months on the list response.
      // Re-issue list query with month filter when toggled.
      // For simplicity here, use a flag and re-query in an effect.
      list = list; // placeholder; effect below handles real filtering
    }
    return list;
  });

  $effect(() => {
    if (!browser) return;
    const m = monthFilter;
    listRecipes(m ? { month: m } : {}).then((res) => { all = res; });
  });
</script>

<svelte:head><title>{t('Recettes', 'Recipes')}</title></svelte:head>

<h1 class="font-display text-3xl text-forest-900 mb-2">{t('Recettes', 'Recipes')}</h1>
<p class="text-stone-600 mb-6">
  {t(
    'Préparations à partir des espèces sauvages du Bas-Saint-Laurent.',
    'Preparations from Bas-Saint-Laurent wild species.'
  )}
</p>

<div class="flex flex-wrap gap-2 mb-6">
  <button
    class="px-3 py-1 rounded-full border text-sm {typeFilter === null ? 'bg-forest-700 text-white border-forest-700' : 'border-stone-300'}"
    onclick={() => (typeFilter = null)}>{t('Tous types', 'All types')}</button>
  {#each types as ty}
    <button
      class="px-3 py-1 rounded-full border text-sm {typeFilter === ty ? 'bg-forest-700 text-white border-forest-700' : 'border-stone-300'}"
      onclick={() => (typeFilter = typeFilter === ty ? null : ty)}>
      {RECIPE_TYPE_ICONS[ty] || '🍴'} {ty}
    </button>
  {/each}
</div>

<div class="flex flex-wrap gap-1 mb-6">
  <button
    class="px-2 py-1 rounded text-xs {monthFilter === null ? 'bg-forest-700 text-white' : 'bg-stone-100 hover:bg-stone-200'}"
    onclick={() => (monthFilter = null)}>{t('Toute année', 'All year')}</button>
  <button
    class="px-2 py-1 rounded text-xs {monthFilter === currentMonth ? 'bg-leaf-500 text-forest-900 font-bold' : 'bg-stone-100 hover:bg-stone-200'}"
    onclick={() => (monthFilter = currentMonth)}>{t('Ce mois', 'This month')}</button>
  {#each Array(12).fill(0).map((_, i) => i + 1) as m}
    <button
      class="px-2 py-1 rounded text-xs {monthFilter === m ? 'bg-forest-700 text-white' : 'bg-stone-50 hover:bg-stone-200'}"
      onclick={() => (monthFilter = monthFilter === m ? null : m)}>
      {(lang.value === 'en' ? MONTHS_EN : MONTHS_FR)[m].slice(0, 3)}
    </button>
  {/each}
</div>

{#if loading}
  <p class="text-stone-500">{t('Chargement...', 'Loading...')}</p>
{:else}
  <p class="text-sm text-stone-500 mb-4">
    {filtered.length} {t('recette(s)', 'recipe(s)')}
  </p>
  <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
    {#each filtered as r (r.id)}
      <a href="/recettes/{r.slug}" class="bg-white rounded-lg shadow-sm hover:shadow-md transition border border-stone-200 p-4 block">
        <div class="flex items-start gap-2 mb-2">
          <span class="text-2xl">{RECIPE_TYPE_ICONS[r.type] || '🍴'}</span>
          <div class="flex-1 min-w-0">
            <p class="font-medium leading-tight">{lang.value === 'en' ? (r.name_en || r.nom_fr) : r.nom_fr}</p>
            <p class="text-xs text-stone-500 mt-0.5 capitalize">{r.type}</p>
          </div>
        </div>
        <div class="flex flex-wrap gap-2 text-xs">
          {#if r.difficulty && DIFFICULTY_LABELS[r.difficulty]}
            <span class="px-2 py-0.5 rounded {DIFFICULTY_LABELS[r.difficulty].color}">
              {lang.value === 'en' ? DIFFICULTY_LABELS[r.difficulty].en : DIFFICULTY_LABELS[r.difficulty].fr}
            </span>
          {/if}
          {#if r.prep_minutes}
            <span class="text-stone-500">⏱ {r.prep_minutes} min</span>
          {/if}
        </div>
        {#if r.species_slugs}
          <p class="text-xs text-stone-500 mt-2 truncate">🌿 {r.species_slugs.replaceAll(',', ', ')}</p>
        {/if}
      </a>
    {/each}
  </div>
  {#if filtered.length === 0}
    <p class="text-center text-stone-500 py-12">{t('Aucune recette pour ces filtres.', 'No recipes match these filters.')}</p>
  {/if}
{/if}
