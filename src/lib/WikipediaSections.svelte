<script>
  import { lang, t } from '$lib/lang.svelte.js';
  let { sections } = $props();

  const SECTION_LABELS = {
    utilisation:           { fr: 'Utilisation', en: 'Use', icon: '🌿' },
    ethnobotanique:        { fr: 'Ethnobotanique', en: 'Ethnobotany', icon: '📜' },
    'signification_culturelle': { fr: 'Signification culturelle', en: 'Cultural significance', icon: '🛡️' },
    'médecine_traditionnelle':  { fr: 'Médecine traditionnelle', en: 'Traditional medicine', icon: '💊' },
    alimentation:          { fr: 'Alimentation', en: 'Food uses', icon: '🍽️' },
    toxicité:              { fr: 'Toxicité', en: 'Toxicity', icon: '⚠️' },
    uses:                  { fr: 'Usages', en: 'Uses', icon: '🌿' },
    ethnobotany:           { fr: 'Ethnobotanique', en: 'Ethnobotany', icon: '📜' },
    cultural_significance: { fr: 'Signification culturelle', en: 'Cultural significance', icon: '🛡️' },
    traditional_medicine:  { fr: 'Médecine traditionnelle', en: 'Traditional medicine', icon: '💊' },
    food_uses:             { fr: 'Alimentation', en: 'Food uses', icon: '🍽️' },
    toxicity:              { fr: 'Toxicité', en: 'Toxicity', icon: '⚠️' },
  };

  // Filter to user's language; fall back to other lang if user-lang has nothing
  let mySections = $derived.by(() => {
    const userLang = lang.value;
    const inUserLang = sections.filter((s) => s.lang === userLang);
    return inUserLang.length > 0 ? inUserLang : sections;
  });
</script>

{#if mySections.length > 0}
  <section class="mb-6">
    <h2 class="font-semibold text-forest-700 mb-2">
      📚 {t('Wikipédia — usages détaillés', 'Wikipedia — detailed uses')}
    </h2>
    <div class="space-y-2">
      {#each mySections as s}
        {@const label = SECTION_LABELS[s.section_key] || { fr: s.section_key, en: s.section_key, icon: '📌' }}
        <details class="border border-stone-200 rounded-lg overflow-hidden">
          <summary class="px-3 py-2 cursor-pointer bg-stone-50 hover:bg-stone-100 flex items-center gap-2">
            <span class="text-lg">{label.icon}</span>
            <span class="font-medium">{lang.value === 'en' ? label.en : label.fr}</span>
            <span class="text-xs text-stone-500 ml-auto">({s.lang.toUpperCase()})</span>
          </summary>
          <div class="px-3 py-2 text-sm text-stone-700 whitespace-pre-line">{s.content}</div>
        </details>
      {/each}
    </div>
    <p class="text-xs text-stone-500 italic mt-2">
      {t('Source : Wikipédia', 'Source: Wikipedia')} (CC BY-SA)
    </p>
  </section>
{/if}
