<script>
  import { lang, t } from '$lib/lang.svelte.js';

  let { data } = $props();

  function stars(n) {
    if (n == null) return '';
    return '⭐'.repeat(Math.max(0, Math.min(5, n))) + '☆'.repeat(5 - Math.max(0, Math.min(5, n)));
  }

  let parts = $derived.by(() => {
    if (!data?.edible_parts) return [];
    try { return JSON.parse(data.edible_parts); }
    catch { return []; }
  });
</script>

<section class="mb-6 bg-stone-50 border border-stone-200 rounded-lg p-4">
  <h2 class="font-semibold text-forest-700 mb-3">
    📊 {t('Données PFAF', 'PFAF Data')}
    <span class="text-xs text-stone-500 font-normal italic">
      — {t('source', 'source')}: <a href="https://pfaf.org" target="_blank" class="underline">Plants For A Future</a>
    </span>
  </h2>

  <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-3">
    {#if data.edibility_rating != null}
      <div>
        <p class="text-xs text-stone-500">{t('Comestibilité', 'Edibility')}</p>
        <p class="font-medium" title="{data.edibility_rating}/5">🍽️ {stars(data.edibility_rating)}</p>
      </div>
    {/if}
    {#if data.medicinal_rating != null}
      <div>
        <p class="text-xs text-stone-500">{t('Médicinal', 'Medicinal')}</p>
        <p class="font-medium" title="{data.medicinal_rating}/5">💊 {stars(data.medicinal_rating)}</p>
      </div>
    {/if}
    {#if data.habit}
      <div>
        <p class="text-xs text-stone-500">{t('Port', 'Habit')}</p>
        <p class="font-medium">{data.habit}</p>
      </div>
    {/if}
    {#if parts.length > 0}
      <div>
        <p class="text-xs text-stone-500">{t('Parties comestibles', 'Edible parts')}</p>
        <p class="font-medium text-sm">{parts.join(', ')}</p>
      </div>
    {/if}
  </div>

  {#if data.known_hazards}
    <details class="mt-2">
      <summary class="cursor-pointer text-sm font-medium text-amber-900">⚠️ {t('Précautions', 'Hazards')}</summary>
      <p class="text-sm mt-1 text-stone-700">{data.known_hazards}</p>
    </details>
  {/if}

  {#if data.edible_uses}
    <details class="mt-2">
      <summary class="cursor-pointer text-sm font-medium text-forest-700">🍽️ {t('Usages comestibles', 'Edible uses')}</summary>
      <p class="text-sm mt-1 text-stone-700">{data.edible_uses}</p>
    </details>
  {/if}

  {#if data.medicinal_uses}
    <details class="mt-2">
      <summary class="cursor-pointer text-sm font-medium text-forest-700">💊 {t('Usages médicinaux', 'Medicinal uses')}</summary>
      <p class="text-sm mt-1 text-stone-700">{data.medicinal_uses}</p>
    </details>
  {/if}

  {#if data.other_uses}
    <details class="mt-2">
      <summary class="cursor-pointer text-sm font-medium text-forest-700">🪵 {t('Autres usages', 'Other uses')}</summary>
      <p class="text-sm mt-1 text-stone-700">{data.other_uses}</p>
    </details>
  {/if}

  {#if data.cultivation_details}
    <details class="mt-2">
      <summary class="cursor-pointer text-sm font-medium text-forest-700">🌱 {t('Culture', 'Cultivation')}</summary>
      <p class="text-sm mt-1 text-stone-700">{data.cultivation_details}</p>
    </details>
  {/if}
</section>
