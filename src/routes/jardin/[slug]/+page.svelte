<script>
  import { page } from '$app/state';
  import { browser } from '$app/environment';
  import { lang, t } from '$lib/lang.svelte.js';
  import { getGardenPlant } from '$lib/db.js';
  import { GARDEN_TYPE_ICONS, ACTION_LABELS } from '$lib/garden-labels.js';
  import { MONTHS_FR, MONTHS_EN } from '$lib/labels.js';

  let plant = $state(null);
  let loading = $state(true);
  let slug = $derived(page.params.slug);

  $effect(() => {
    if (!browser || !slug) return;
    loading = true;
    getGardenPlant(slug).then((p) => { plant = p; loading = false; });
  });

  let monthLabels = $derived(lang.value === 'en' ? MONTHS_EN : MONTHS_FR);

  function actionsForMonth(m) {
    if (!plant?.calendar) return [];
    return plant.calendar.filter((c) => c.month === m).map((c) => c.action);
  }
</script>

<svelte:head><title>{plant?.nom_fr || '...'} (jardin)</title></svelte:head>

<a href="/jardin" class="text-sm text-forest-700 hover:underline">← {t('Toutes les plantes du jardin', 'All garden plants')}</a>

{#if loading}
  <div class="text-center py-20 text-stone-500">{t('Chargement...', 'Loading...')}</div>
{:else if !plant}
  <div class="text-center py-20 text-stone-500">{t('Plante non trouvée.', 'Plant not found.')}</div>
{:else}
  <article class="mt-4">
    <header class="mb-6">
      <div class="flex items-baseline gap-3 flex-wrap">
        <span class="text-4xl">{GARDEN_TYPE_ICONS[plant.type]?.icon || '🌱'}</span>
        <h1 class="font-display text-4xl text-forest-900">
          {lang.value === 'en' ? (plant.name_en || plant.nom_fr) : plant.nom_fr}
        </h1>
      </div>
      {#if plant.scientific}
        <p class="text-stone-500 italic mt-1">{plant.scientific}</p>
      {/if}
      <div class="flex flex-wrap gap-2 mt-3 text-sm">
        {#if plant.cycle}<span class="px-2 py-0.5 bg-stone-100 rounded capitalize">{plant.cycle}</span>{/if}
        {#if plant.hardiness_zone_min}<span class="px-2 py-0.5 bg-stone-100 rounded">Zone {plant.hardiness_zone_min}+</span>{/if}
        {#if plant.sun}<span class="px-2 py-0.5 bg-amber-100 rounded">☀ {plant.sun.replaceAll('-', ' ')}</span>{/if}
        {#if plant.water}<span class="px-2 py-0.5 bg-sky-100 rounded">💧 {plant.water}</span>{/if}
        {#if plant.spacing_cm}<span class="px-2 py-0.5 bg-stone-100 rounded">↔ {plant.spacing_cm}cm</span>{/if}
      </div>
    </header>

    {#if plant.calendar?.length > 0}
      <section class="mb-6">
        <h2 class="font-semibold text-forest-700 mb-2">📅 {t('Calendrier', 'Calendar')}</h2>
        <div class="grid grid-cols-12 gap-1 text-center text-xs mb-3">
          {#each Array(12).fill(0).map((_, i) => i + 1) as m}
            {@const acts = actionsForMonth(m)}
            <div class="py-2 rounded {acts.length > 0 ? 'bg-leaf-300 text-forest-900 font-bold' : 'bg-stone-100 text-stone-400'}">
              {monthLabels[m].slice(0, 3)}
            </div>
          {/each}
        </div>
        <div class="space-y-2">
          {#each Object.entries(ACTION_LABELS) as [act, info]}
            {@const months = plant.calendar.filter((c) => c.action === act).map((c) => c.month).sort((a, b) => a - b)}
            {#if months.length > 0}
              <div class="flex items-center gap-2 text-sm">
                <span class="text-lg">{info.icon}</span>
                <span class="px-2 py-0.5 rounded {info.color} font-medium">
                  {lang.value === 'en' ? info.en : info.fr}
                </span>
                <span class="text-stone-700">
                  {months.map((m) => monthLabels[m]).join(', ')}
                </span>
              </div>
            {/if}
          {/each}
        </div>
      </section>
    {/if}

    {#if plant.companions?.length > 0 || plant.enemies?.length > 0}
      <section class="mb-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
        {#if plant.companions?.length > 0}
          <div class="bg-emerald-50 border border-emerald-200 rounded-lg p-3">
            <h3 class="font-semibold text-emerald-900 mb-2 text-sm">🤝 {t('Bons voisins', 'Companions')}</h3>
            <div class="flex flex-wrap gap-1">
              {#each plant.companions as c}
                <a href="/jardin/{c}" class="text-xs px-2 py-0.5 bg-white border border-emerald-300 rounded hover:bg-emerald-100">{c.replaceAll('-', ' ')}</a>
              {/each}
            </div>
          </div>
        {/if}
        {#if plant.enemies?.length > 0}
          <div class="bg-red-50 border border-red-200 rounded-lg p-3">
            <h3 class="font-semibold text-red-900 mb-2 text-sm">⚠ {t('Mauvais voisins', 'Avoid neighbors')}</h3>
            <div class="flex flex-wrap gap-1">
              {#each plant.enemies as c}
                <span class="text-xs px-2 py-0.5 bg-white border border-red-300 rounded">{c.replaceAll('-', ' ')}</span>
              {/each}
            </div>
          </div>
        {/if}
      </section>
    {/if}

    {#if plant.soil}
      <section class="mb-4 text-sm">
        <span class="font-semibold text-forest-700">{t('Sol', 'Soil')}:</span> {plant.soil}
      </section>
    {/if}

    {#if plant.body}
      <section class="prose-{lang.value} text-stone-800">
        {@html plant.body
          .replace(/^---[\s\S]*?---/, '')
          .replace(/^# .*$/m, '')
          .replace(/\n/g, '<br/>')
          .replace(/<br\/><br\/>/g, '</p><p>')
          .replace(/^/, '<p>')
          .replace(/$/, '</p>')
          .replace(/##\s+([^<]+)/g, '<h3 class="font-semibold text-forest-700 mt-4 mb-1">$1</h3>')
          .replace(/⭐+/g, (m) => `<span class="text-amber-glow">${m}</span>`)
        }
      </section>
    {/if}
  </article>
{/if}
