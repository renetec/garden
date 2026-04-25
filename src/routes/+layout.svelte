<script>
  import '../app.css';
  import { lang, setLang, initLang, t } from '$lib/lang.svelte.js';
  import { onMount } from 'svelte';

  let { children } = $props();

  onMount(() => initLang());
</script>

<header class="sticky top-0 z-20 bg-forest-700 text-white shadow-md">
  <div class="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-4">
    <a href="/" class="flex items-center gap-2 group">
      <span class="text-2xl">🌿</span>
      <span class="font-display text-xl leading-tight">
        <span class="block">{t('Espèces', 'Species')}</span>
        <span class="block text-xs text-forest-100 -mt-1">Bas-Saint-Laurent</span>
      </span>
    </a>

    <nav class="flex items-center gap-3 text-sm">
      <a href="/explore" class="hover:text-leaf-300 hidden sm:inline">{t('Ville', 'City')}</a>
      <a href="/calendar" class="hover:text-leaf-300 hidden sm:inline">{t('Calendrier', 'Calendar')}</a>
      <a href="/recettes" class="hover:text-leaf-300 hidden sm:inline">{t('Recettes', 'Recipes')}</a>
      <a href="/jardin" class="hover:text-leaf-300 hidden sm:inline">{t('Jardin', 'Garden')}</a>
      <a href="/habitats" class="hover:text-leaf-300 hidden sm:inline">{t('Habitats', 'Habitats')}</a>
      <a href="/uses" class="hover:text-leaf-300 hidden sm:inline">{t('Usages', 'Uses')}</a>

      <div class="flex bg-forest-900/30 rounded overflow-hidden">
        <button
          class="px-2 py-1 text-xs {lang.value === 'fr' ? 'bg-leaf-500 text-forest-900 font-bold' : 'text-forest-100'}"
          onclick={() => setLang('fr')}
        >FR</button>
        <button
          class="px-2 py-1 text-xs {lang.value === 'en' ? 'bg-leaf-500 text-forest-900 font-bold' : 'text-forest-100'}"
          onclick={() => setLang('en')}
        >EN</button>
      </div>
    </nav>
  </div>

  <nav class="sm:hidden border-t border-forest-900/20">
    <div class="max-w-5xl mx-auto px-4 py-2 flex gap-3 text-xs justify-around overflow-x-auto">
      <a href="/explore">{t('Ville', 'City')}</a>
      <a href="/calendar">{t('Calendrier', 'Calendar')}</a>
      <a href="/recettes">{t('Recettes', 'Recipes')}</a>
      <a href="/jardin">{t('Jardin', 'Garden')}</a>
      <a href="/habitats">{t('Habitats', 'Habitats')}</a>
      <a href="/uses">{t('Usages', 'Uses')}</a>
    </div>
  </nav>
</header>

<main class="max-w-5xl mx-auto px-4 py-6 min-h-[80vh]">
  {@render children()}
</main>

<footer class="bg-stone-100 border-t border-stone-200 mt-12 py-6 text-center text-xs text-stone-500">
  <p>{t(
    'Données: VASCAN, GBIF, iNaturalist, PFAF, traditions Premières Nations.',
    'Data: VASCAN, GBIF, iNaturalist, PFAF, First Nations traditions.'
  )}</p>
  <p class="mt-1">⚠️ {t(
    'Identification expert requise avant consommation.',
    'Expert identification required before consumption.'
  )}</p>
</footer>
