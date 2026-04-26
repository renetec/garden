<script>
  import { lang, t } from '$lib/lang.svelte.js';

  let { names, fallbackTranslation = '' } = $props();
  // fallbackTranslation: pass species.nom_fr or .name_en so we always have a translation
  // even if english_gloss isn't on the entry.
</script>

<div class="flex flex-wrap items-center gap-2 mt-2 text-sm">
  {#each names as n}
    {@const translation = (lang.value === 'en' ? n.english_gloss : (n.english_gloss || fallbackTranslation)) || fallbackTranslation || n.english_gloss}
    <span class="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-50 border border-amber-200 rounded-full">
      <span class="text-xs uppercase tracking-wider text-amber-900 font-display">🪶 {n.language}</span>
      <span class="font-medium text-stone-800">{n.name}</span>
      {#if translation}
        <span class="text-xs text-stone-600">= {translation}</span>
      {/if}
      {#if n.audio_url}
        <button
          type="button"
          aria-label={t('Jouer la prononciation', 'Play pronunciation')}
          onclick={() => { const a = new Audio(n.audio_url); a.play().catch((e) => console.warn(e)); }}
          class="text-amber-700 hover:text-amber-900"
          title={t('Écouter', 'Listen')}
        >🔊</button>
      {/if}
      {#if n.literal_meaning && n.literal_meaning !== translation}
        <span class="text-xs text-stone-500 italic">({n.literal_meaning})</span>
      {/if}
    </span>
  {/each}
</div>
{#if names.some((n) => n.source_citation)}
  <p class="text-xs text-stone-500 italic mt-1">
    {[...new Set(names.map((n) => n.source_citation).filter(Boolean))].join(' · ')}
  </p>
{/if}
