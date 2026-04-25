<script>
  import { lang, t } from '$lib/lang.svelte.js';

  let { entries } = $props();

  const CATEGORY_ICONS = {
    alimentaire: '🌽',
    'médicinal': '🌿',
    'matériel': '🪶',
    'cérémoniel': '🔥',
    linguistique: '🗣️',
    autre: '📜',
  };

  function pickContent(fr, en) {
    return lang.value === 'en' ? (en || fr) : (fr || en);
  }
</script>

<section class="parchment mb-6 px-6 py-5">
  <header class="mb-4 border-b border-amber-900/20 pb-2">
    <h2 class="font-display text-2xl text-amber-900">
      📜 {t('Savoirs traditionnels', 'Traditional Knowledge')}
    </h2>
    <p class="text-xs text-amber-900/70 italic mt-1">
      {t(
        'Connaissances ethnobotaniques documentées des nations autochtones du nord-est',
        'Documented ethnobotanical knowledge from northeastern Indigenous nations'
      )}
    </p>
  </header>

  <ol class="space-y-4">
    {#each entries as e, i}
      <li class="border-l-2 border-amber-900/30 pl-4">
        <div class="flex items-baseline gap-2 mb-1">
          <span class="text-xl">{CATEGORY_ICONS[e.category] || '📜'}</span>
          <span class="font-display tracking-wider text-sm uppercase text-amber-900">{e.nation}</span>
          <span class="text-xs text-amber-900/60 italic">· {e.category}</span>
        </div>
        <p class="font-serif text-stone-800 leading-relaxed">
          {pickContent(e.use_fr, e.use_en)}
        </p>
        {#if e.source_citation}
          <p class="text-xs text-amber-900/70 italic mt-1">
            {#if e.source_url}
              — <a href={e.source_url} target="_blank" rel="noopener" class="underline">{e.source_citation}</a>
            {:else}
              — {e.source_citation}
            {/if}
          </p>
        {/if}
      </li>
    {/each}
  </ol>

  <footer class="mt-5 pt-3 border-t border-amber-900/20 text-xs text-amber-900/70 italic">
    {t(
      'Reconnaissance: ces connaissances appartiennent aux nations qui les ont développées sur des millénaires. Apprenez directement auprès des communautés détentrices lorsque possible.',
      'Acknowledgment: this knowledge belongs to the nations who developed it over millennia. Learn directly from holder communities when possible.'
    )}
  </footer>
</section>

<style>
  .parchment {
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
