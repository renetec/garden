<script>
  import { page } from '$app/state';
  import { browser } from '$app/environment';
  import { lang, t } from '$lib/lang.svelte.js';
  import { getRecipe } from '$lib/db.js';
  import { photoSrc } from '$lib/photo.js';
  import { RECIPE_TYPE_ICONS, DIFFICULTY_LABELS, MONTHS_FR, MONTHS_EN, TYPES } from '$lib/labels.js';

  let recipe = $state(null);
  let loading = $state(true);

  let slug = $derived(page.params.slug);

  $effect(() => {
    if (!browser || !slug) return;
    loading = true;
    getRecipe(slug).then((r) => { recipe = r; loading = false; });
  });

  let monthLabels = $derived(lang.value === 'en' ? MONTHS_EN : MONTHS_FR);
</script>

<svelte:head><title>{recipe?.nom_fr || '...'}</title></svelte:head>

<a href="/recettes" class="text-sm text-forest-700 hover:underline">← {t('Toutes les recettes', 'All recipes')}</a>

{#if loading}
  <div class="text-center py-20 text-stone-500">{t('Chargement...', 'Loading...')}</div>
{:else if !recipe}
  <div class="text-center py-20 text-stone-500">{t('Recette non trouvée.', 'Recipe not found.')}</div>
{:else}
  <article class="mt-4">
    <header class="mb-6">
      <div class="flex items-baseline gap-3 flex-wrap">
        <span class="text-4xl">{RECIPE_TYPE_ICONS[recipe.type] || '🍴'}</span>
        <h1 class="font-display text-4xl text-forest-900">
          {lang.value === 'en' ? (recipe.name_en || recipe.nom_fr) : recipe.nom_fr}
        </h1>
      </div>
      <div class="flex flex-wrap gap-2 mt-3 text-sm">
        <span class="px-2 py-0.5 rounded bg-stone-100 capitalize">{recipe.type}</span>
        {#if recipe.difficulty && DIFFICULTY_LABELS[recipe.difficulty]}
          <span class="px-2 py-0.5 rounded {DIFFICULTY_LABELS[recipe.difficulty].color}">
            {lang.value === 'en' ? DIFFICULTY_LABELS[recipe.difficulty].en : DIFFICULTY_LABELS[recipe.difficulty].fr}
          </span>
        {/if}
        {#if recipe.prep_minutes}
          <span class="px-2 py-0.5 rounded bg-stone-100">⏱ {recipe.prep_minutes} min</span>
        {/if}
      </div>
    </header>

    {#if recipe.species?.length > 0}
      <section class="mb-6">
        <h2 class="font-semibold text-forest-700 mb-2">{t('Espèces utilisées', 'Species used')}</h2>
        <div class="flex flex-wrap gap-2">
          {#each recipe.species as sp}
            <a
              href={sp.nom_fr ? `/species/${sp.species_slug}` : `https://inaturalist.ca/taxa/search?q=${encodeURIComponent(sp.species_slug)}`}
              target={sp.nom_fr ? undefined : '_blank'}
              class="flex items-center gap-2 px-3 py-1 bg-forest-50 hover:bg-forest-100 text-forest-900 rounded-full text-sm"
            >
              {#if sp.photo_main}
                <img src={photoSrc(sp.photo_main)} alt="" class="w-6 h-6 rounded-full object-cover" />
              {:else}
                <span>🌿</span>
              {/if}
              <span>{lang.value === 'en' ? (sp.name_en || sp.species_slug) : (sp.nom_fr || sp.species_slug)}</span>
              {#if sp.role === 'optional'}
                <span class="text-xs opacity-60">({t('opt.', 'opt.')})</span>
              {/if}
            </a>
          {/each}
        </div>
      </section>
    {/if}

    {#if recipe.months?.length > 0}
      <section class="mb-6">
        <h2 class="font-semibold text-forest-700 mb-2">{t('Saison', 'Season')}</h2>
        <div class="grid grid-cols-12 gap-1 text-center text-xs">
          {#each Array(12).fill(0).map((_, i) => i + 1) as m}
            {@const has = recipe.months.includes(m)}
            <div class="py-1.5 rounded {has ? 'bg-leaf-300 text-forest-900 font-bold' : 'bg-stone-100 text-stone-400'}">
              {monthLabels[m].slice(0, 3)}
            </div>
          {/each}
        </div>
      </section>
    {/if}

    {#if recipe.description}
      <section class="mb-6">
        <h2 class="font-semibold text-forest-700 mb-2">{t('Description', 'Description')}</h2>
        <div class="prose-{lang.value} whitespace-pre-line">{recipe.description}</div>
      </section>
    {/if}

    {#if recipe.ingredients}
      <section class="mb-6">
        <h2 class="font-semibold text-forest-700 mb-2">🥕 {t('Ingrédients', 'Ingredients')}</h2>
        <div class="prose-{lang.value} whitespace-pre-line">{recipe.ingredients}</div>
      </section>
    {/if}

    {#if recipe.steps}
      <section class="mb-6">
        <h2 class="font-semibold text-forest-700 mb-2">👨‍🍳 {t('Étapes', 'Steps')}</h2>
        <div class="prose-{lang.value} whitespace-pre-line">{recipe.steps}</div>
      </section>
    {/if}

    {#if recipe.notes}
      <section class="mb-6">
        <h2 class="font-semibold text-forest-700 mb-2">📝 {t('Notes', 'Notes')}</h2>
        <div class="prose-{lang.value} whitespace-pre-line">{recipe.notes}</div>
      </section>
    {/if}

    {#if recipe.cautions}
      <section class="mb-6 border-l-4 border-amber-glow bg-amber-50 px-4 py-3 rounded-r">
        <h2 class="font-semibold text-amber-900 mb-2">⚠️ {t('Précautions', 'Cautions')}</h2>
        <div class="prose-{lang.value} whitespace-pre-line text-sm">{recipe.cautions}</div>
      </section>
    {/if}
  </article>
{/if}
