<script>
  import { browser } from '$app/environment';
  import { lang, t } from '$lib/lang.svelte.js';
  import { harvestableThisMonth } from '$lib/db.js';
  import { TYPES, MONTHS_FR, MONTHS_EN } from '$lib/labels.js';
  import { photoSrc } from '$lib/photo.js';

  let month = $state(new Date().getMonth() + 1);
  let species = $state([]);
  let loading = $state(true);

  $effect(() => {
    if (!browser) return;
    const m = month;
    loading = true;
    harvestableThisMonth(m).then((res) => {
      species = res;
      loading = false;
    }).catch((err) => {
      console.error(err);
      loading = false;
    });
  });

  let monthName = $derived(lang.value === 'en' ? MONTHS_EN[month] : MONTHS_FR[month]);
</script>

<svelte:head>
  <title>{t('Calendrier', 'Calendar')} — {monthName}</title>
</svelte:head>

<h1 class="font-display text-3xl text-forest-900 mb-4">{t('Calendrier de récolte', 'Harvest Calendar')}</h1>

<div class="flex gap-1 flex-wrap mb-6">
  {#each Array(12).fill(0).map((_, i) => i + 1) as m}
    <button
      onclick={() => (month = m)}
      class="px-3 py-2 rounded text-sm {month === m ? 'bg-forest-700 text-white font-bold' : 'bg-stone-100 hover:bg-stone-200'}"
    >
      {(lang.value === 'en' ? MONTHS_EN : MONTHS_FR)[m].slice(0, 3)}
    </button>
  {/each}
</div>

<h2 class="font-display text-2xl text-forest-700 mb-3">
  {monthName} — {species.length} {t('espèce(s)', 'species')}
</h2>

{#if loading}
  <p class="text-stone-500">{t('Chargement...', 'Loading...')}</p>
{:else if species.length === 0}
  <p class="text-stone-500">{t('Aucune espèce documentée pour ce mois.', 'No species documented for this month.')}</p>
{:else}
  <ul class="divide-y divide-stone-200 bg-white rounded-lg shadow-sm border border-stone-200">
    {#each species as sp}
      <li>
        <a href="/species/{sp.slug}" class="flex items-center gap-3 p-3 hover:bg-stone-50">
          {#if sp.photo_main}
            <img src={photoSrc(sp.photo_main)} alt="" loading="lazy" class="w-16 h-16 object-cover rounded" />
          {:else}
            <div class="w-16 h-16 bg-stone-100 rounded flex items-center justify-center text-3xl">
              {TYPES[sp.type]?.icon || '🌿'}
            </div>
          {/if}
          <div class="flex-1 min-w-0">
            <p class="font-medium">{lang.value === 'en' ? sp.name_en : sp.nom_fr}</p>
            <p class="text-xs text-stone-500 truncate">{sp.what_fr}</p>
          </div>
        </a>
      </li>
    {/each}
  </ul>
{/if}
