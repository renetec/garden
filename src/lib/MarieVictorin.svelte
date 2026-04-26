<script>
  import { lang, t } from '$lib/lang.svelte.js';
  let { data } = $props();
</script>

<section class="parchment-mv mb-6 px-6 py-5">
  <header class="mb-3 border-b border-amber-900/20 pb-2">
    <h2 class="font-display text-2xl text-amber-900">📖 {t('Notes de Marie-Victorin', 'Marie-Victorin Notes')}</h2>
    <p class="text-xs text-amber-900/70 italic mt-1">
      <em>Flore Laurentienne</em>, 1935 — {t('domaine public, prose originale du frère Marie-Victorin', 'public domain, Brother Marie-Victorin\'s original prose')}
      {#if data.page} · p.{data.page}{/if}
    </p>
  </header>

  {#if data.common_name_qc}
    <p class="font-medium text-amber-900 mb-2">{data.common_name_qc}</p>
  {/if}
  {#if data.scientific_name_mv && data.scientific_name_mv !== data.common_name_qc}
    <p class="text-xs text-amber-900/70 italic mb-2">{data.scientific_name_mv}</p>
  {/if}

  {#if data.description_paragraph}
    <p class="font-serif text-stone-800 leading-relaxed mb-3">{data.description_paragraph}</p>
  {/if}

  {#if data.habitat_paragraph}
    <p class="font-serif text-stone-800 leading-relaxed text-sm italic mb-3">{data.habitat_paragraph}</p>
  {/if}

  {#if data.elder_or_folk_notes}
    <blockquote class="border-l-2 border-amber-900/40 pl-4 mt-4 mb-2">
      <p class="font-serif text-stone-800 leading-relaxed whitespace-pre-line">{data.elder_or_folk_notes}</p>
    </blockquote>
  {/if}
</section>

<style>
  .parchment-mv {
    background:
      radial-gradient(ellipse at top left, rgba(220, 196, 152, 0.4) 0%, transparent 60%),
      radial-gradient(ellipse at bottom right, rgba(195, 168, 117, 0.35) 0%, transparent 65%),
      linear-gradient(135deg, #f8efd9 0%, #f0e4c4 50%, #e8d9b0 100%);
    border: 1px solid rgba(120, 80, 30, 0.3);
    border-radius: 4px;
    box-shadow:
      inset 0 0 60px rgba(120, 80, 30, 0.08),
      0 2px 8px rgba(0, 0, 0, 0.08);
  }
</style>
