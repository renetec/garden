<script>
  import { browser } from '$app/environment';
  import { lang, t } from '$lib/lang.svelte.js';
  import { gardenActionsByMonth } from '$lib/db.js';
  import { ACTION_LABELS, GARDEN_TYPE_ICONS } from '$lib/garden-labels.js';
  import { MONTHS_FR, MONTHS_EN } from '$lib/labels.js';

  let month = $state(new Date().getMonth() + 1);
  let plants = $state([]);
  let loading = $state(true);

  $effect(() => {
    if (!browser) return;
    const m = month;
    loading = true;
    gardenActionsByMonth(m).then((res) => { plants = res; loading = false; });
  });

  let monthName = $derived((lang.value === 'en' ? MONTHS_EN : MONTHS_FR)[month]);

  function plantsForAction(action) {
    return plants.filter((p) => p.actions?.split(',').includes(action));
  }
</script>

<svelte:head><title>{t('Calendrier jardin', 'Garden Calendar')} — {monthName}</title></svelte:head>

<a href="/jardin" class="text-sm text-forest-700 hover:underline">← {t('Toutes les plantes', 'All plants')}</a>

<h1 class="font-display text-3xl text-forest-900 mt-4 mb-4">📅 {t('Calendrier du jardin', 'Garden Calendar')}</h1>

<div class="flex flex-wrap gap-1 mb-6">
  {#each Array(12).fill(0).map((_, i) => i + 1) as m}
    <button
      onclick={() => (month = m)}
      class="px-3 py-2 rounded text-sm {month === m ? 'bg-forest-700 text-white font-bold' : 'bg-stone-100 hover:bg-stone-200'}"
    >
      {(lang.value === 'en' ? MONTHS_EN : MONTHS_FR)[m].slice(0, 3)}
    </button>
  {/each}
</div>

<h2 class="font-display text-2xl text-forest-700 mb-4">{monthName}</h2>

{#if loading}
  <p class="text-stone-500">{t('Chargement...', 'Loading...')}</p>
{:else if plants.length === 0}
  <p class="text-stone-500">{t('Pas d\'action de jardin documentée pour ce mois.', 'No garden action documented for this month.')}</p>
{:else}
  <div class="space-y-6">
    {#each Object.entries(ACTION_LABELS) as [action, info]}
      {@const list = plantsForAction(action)}
      {#if list.length > 0}
        <section>
          <h3 class="flex items-center gap-2 font-semibold text-forest-700 mb-3">
            <span class="text-2xl">{info.icon}</span>
            <span class="px-2 py-0.5 rounded {info.color}">
              {lang.value === 'en' ? info.en : info.fr}
            </span>
            <span class="text-sm text-stone-500 font-normal">({list.length})</span>
          </h3>
          <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {#each list as p}
              <a href="/jardin/{p.slug}" class="bg-white border border-stone-200 rounded-lg p-3 hover:shadow-md transition flex items-center gap-2">
                <span class="text-2xl">{GARDEN_TYPE_ICONS[p.type]?.icon || '🌱'}</span>
                <span class="text-sm font-medium leading-tight">{lang.value === 'en' ? (p.name_en || p.nom_fr) : p.nom_fr}</span>
              </a>
            {/each}
          </div>
        </section>
      {/if}
    {/each}
  </div>
{/if}
