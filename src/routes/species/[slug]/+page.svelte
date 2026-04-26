<script>
  import { page } from '$app/state';
  import { browser } from '$app/environment';
  import { lang, t } from '$lib/lang.svelte.js';
  import { getSpecies, listRecipes, traditionsForSpecies, pfafForSpecies, indigenousNamesForSpecies, marieVictorinForSpecies, wikipediaSectionsForSpecies } from '$lib/db.js';
  import { TYPES, USE_ICONS, MONTHS_FR, MONTHS_EN, RECIPE_TYPE_ICONS, toxicityBadge, conservationBadge } from '$lib/labels.js';
  import { photoSrc } from '$lib/photo.js';
  import SpeciesMap from '$lib/SpeciesMap.svelte';
  import IndigenousKnowledge from '$lib/IndigenousKnowledge.svelte';
  import IndigenousNames from '$lib/IndigenousNames.svelte';
  import PfafData from '$lib/PfafData.svelte';
  import MarieVictorin from '$lib/MarieVictorin.svelte';
  import WikipediaSections from '$lib/WikipediaSections.svelte';

  let species = $state(null);
  let loading = $state(true);
  let activePhoto = $state(0);
  let speciesRecipes = $state([]);
  let traditions = $state([]);
  let pfaf = $state(null);
  let indigenousNames = $state([]);
  let marieVictorin = $state(null);
  let wikiSections = $state([]);

  let slug = $derived(page.params.slug);

  $effect(() => {
    if (!browser || !slug) return;
    loading = true;
    speciesRecipes = [];
    traditions = [];
    pfaf = null;
    indigenousNames = [];
    marieVictorin = null;
    wikiSections = [];
    Promise.all([
      getSpecies(slug),
      listRecipes({ speciesSlug: slug }),
      traditionsForSpecies(slug),
      pfafForSpecies(slug),
      indigenousNamesForSpecies(slug),
      marieVictorinForSpecies(slug),
      wikipediaSectionsForSpecies(slug),
    ])
      .then(([sp, recs, trads, pf, names, mv, wiki]) => {
        species = sp;
        speciesRecipes = recs;
        traditions = trads;
        pfaf = pf;
        indigenousNames = names;
        marieVictorin = mv;
        wikiSections = wiki;
        activePhoto = 0;
        loading = false;
      })
      .catch((err) => {
        console.error('species load failed:', err);
        loading = false;
      });
  });

  let tox = $derived(species ? toxicityBadge(species.toxicite) : null);
  let conservation = $derived(species ? conservationBadge(species.cdpnq_category) : null);
  let monthLabels = $derived(lang.value === 'en' ? MONTHS_EN : MONTHS_FR);

  // Detect stub placeholder text so we can hide unhelpful "À compléter" sections.
  function isPlaceholder(text) {
    if (!text) return true;
    const t = text.replace(/[#*\-_>\s]/g, ' ').toLowerCase().trim();
    if (!t) return true;
    if (t.length < 30 && /(à compléter|to complete|a completer|a compléter)/i.test(t)) return true;
    return false;
  }

  function pickContent(fr, en) {
    return lang.value === 'en' ? (en || fr) : (fr || en);
  }

  function hasContent(fr, en) {
    const c = pickContent(fr, en);
    return !isPlaceholder(c);
  }

  let isStub = $derived(
    species ? !hasContent(species.description_fr, species.description_en) : false
  );

  let visibleUses = $derived(
    (species?.uses || []).filter((u) => hasContent(u.description_fr, u.description_en))
  );
</script>

<svelte:head>
  <title>{species?.nom_fr ?? '...'} — {species?.name_en ?? ''}</title>
</svelte:head>

<a href="/" class="text-sm text-forest-700 hover:underline">← {t('Retour', 'Back')}</a>

{#if loading}
  <div class="text-center py-20 text-stone-500">{t('Chargement...', 'Loading...')}</div>
{:else if !species}
  <div class="text-center py-20 text-stone-500">{t('Espèce non trouvée.', 'Species not found.')}</div>
{:else}
  <article class="mt-4">
    <header class="mb-6">
      <div class="flex items-baseline gap-3 flex-wrap">
        <h1 class="font-display text-4xl text-forest-900">
          {lang.value === 'en' ? species.name_en : species.nom_fr}
        </h1>
        <span class="text-2xl">{TYPES[species.type]?.icon || ''}</span>
      </div>
      <p class="text-stone-500 italic mt-1">{species.scientific}</p>
      <p class="text-xs text-stone-400">{t('Famille', 'Family')}: {species.family}</p>
      {#if indigenousNames.length > 0}
        <IndigenousNames
          names={indigenousNames}
          fallbackTranslation={lang.value === 'en' ? species.name_en : species.nom_fr}
        />
      {/if}
      <div class="flex flex-wrap gap-2 mt-2">
        {#if tox}
          <span class="px-2 py-0.5 rounded text-xs {tox.color}">
            {t('Toxicité', 'Toxicity')}: {lang.value === 'en' ? tox.en : tox.fr}
          </span>
        {/if}
        {#if conservation}
          <span class="px-2 py-0.5 rounded text-xs font-medium {conservation.color}" title={species.cdpnq_category}>
            {conservation.icon} {t('Conservation', 'Conservation')}: {lang.value === 'en' ? conservation.en : conservation.fr}
          </span>
        {/if}
      </div>
      {#if isStub}
        <div class="mt-3 px-3 py-2 bg-stone-100 border border-stone-300 rounded text-xs text-stone-600">
          🚧 {t(
            'Fiche minimale auto-importée d\'iNaturalist. Détails à compléter.',
            'Minimal stub auto-imported from iNaturalist. Details to fill in.'
          )}
        </div>
      {/if}
    </header>

    {#if species.photos?.length > 0}
      <section class="mb-6">
        <div class="aspect-[4/3] rounded-xl overflow-hidden bg-stone-100 relative">
          <img
            src={photoSrc(species.photos[activePhoto].local_path)}
            alt=""
            class="w-full h-full object-cover"
          />
          {#if species.photos[activePhoto].attribution}
            <p class="absolute bottom-2 right-2 bg-black/60 text-white text-xs px-2 py-0.5 rounded">
              📷 {species.photos[activePhoto].attribution}
              {#if species.photos[activePhoto].license} · {species.photos[activePhoto].license}{/if}
            </p>
          {/if}
        </div>
        {#if species.photos.length > 1}
          <div class="flex gap-2 mt-2">
            {#each species.photos as p, i}
              <button
                onclick={() => (activePhoto = i)}
                class="w-16 h-16 rounded overflow-hidden border-2 {i === activePhoto ? 'border-forest-700' : 'border-transparent'}"
              >
                <img src={photoSrc(p.local_path)} alt="" class="w-full h-full object-cover" />
              </button>
            {/each}
          </div>
        {/if}
      </section>
    {/if}

    <section class="mb-6">
      <h2 class="font-semibold text-forest-700 mb-2">
        🗺️ {t('Où trouver — Bas-Saint-Laurent', 'Where to find — Bas-Saint-Laurent')}
      </h2>
      {#key species.slug}
        <SpeciesMap scientific={species.scientific} />
      {/key}
    </section>

    {#if species.habitats?.length > 0 || hasContent(species.habitat_fr, species.habitat_en)}
      <section class="mb-6">
        <h2 class="font-semibold text-forest-700 mb-2">{t('Habitat', 'Habitat')}</h2>
        {#if species.habitats?.length > 0}
          <div class="flex flex-wrap gap-2">
            {#each species.habitats as h}
              <a href="/habitats?h={encodeURIComponent(h)}" class="px-3 py-1 bg-forest-50 text-forest-900 rounded-full text-sm hover:bg-forest-100">
                {h.replaceAll('-', ' ')}
              </a>
            {/each}
          </div>
        {/if}
        {#if hasContent(species.habitat_fr, species.habitat_en)}
          <div class="mt-3 prose-{lang.value}">
            {@html pickContent(species.habitat_fr, species.habitat_en).replace(/\n/g, '<br/>')}
          </div>
        {/if}
      </section>
    {/if}

    {#if hasContent(species.description_fr, species.description_en)}
      <section class="mb-6">
        <h2 class="font-semibold text-forest-700 mb-2">{t('Description', 'Description')}</h2>
        <div class="prose-{lang.value}">
          {@html pickContent(species.description_fr, species.description_en).replace(/\n/g, '<br/>')}
        </div>
      </section>
    {/if}

    {#if hasContent(species.identification_fr, species.identification_en)}
      <section class="mb-6">
        <h2 class="font-semibold text-forest-700 mb-2">{t('Identification', 'Identification')}</h2>
        <div class="prose-{lang.value}">
          {@html pickContent(species.identification_fr, species.identification_en).replace(/\n/g, '<br/>')}
        </div>
      </section>
    {/if}

    {#if species.seasons?.length > 0}
      <section class="mb-6">
        <h2 class="font-semibold text-forest-700 mb-2">{t('Saison de récolte', 'Harvest season')}</h2>
        <div class="grid grid-cols-12 gap-1 text-center text-xs mb-2">
          {#each Array(12).fill(0).map((_, i) => i + 1) as m}
            {@const has = species.seasons.some((s) => s.month === m)}
            <div class="py-1.5 rounded {has ? 'bg-leaf-300 text-forest-900 font-bold' : 'bg-stone-100 text-stone-400'}">
              {monthLabels[m].slice(0, 3)}
            </div>
          {/each}
        </div>
        <ul class="text-sm space-y-1 mt-2">
          {#each [...new Set(species.seasons.map(s => s.what_fr))] as what}
            <li class="text-stone-700">• {what}</li>
          {/each}
        </ul>
      </section>
    {/if}

    {#if pfaf}
      <PfafData data={pfaf} />
    {/if}

    {#if visibleUses.length > 0}
      <section class="mb-6">
        <h2 class="font-semibold text-forest-700 mb-2">{t('Usages', 'Uses')}</h2>
        <div class="space-y-3">
          {#each visibleUses as u}
            <details class="border border-stone-200 rounded-lg overflow-hidden">
              <summary class="px-3 py-2 cursor-pointer bg-stone-50 hover:bg-stone-100 flex items-center gap-2">
                <span class="text-lg">{USE_ICONS[u.category] || '📌'}</span>
                <span class="font-medium capitalize">{u.category}</span>
              </summary>
              <div class="px-3 py-2 prose-{lang.value} text-sm">
                {@html pickContent(u.description_fr, u.description_en).replace(/\n/g, '<br/>')}
              </div>
            </details>
          {/each}
        </div>
      </section>
    {/if}

    {#if traditions.length > 0}
      <IndigenousKnowledge entries={traditions} />
    {/if}

    {#if hasContent(species.preparation_fr, species.preparation_en)}
      <section class="mb-6">
        <h2 class="font-semibold text-forest-700 mb-2">{t('Préparation', 'Preparation')}</h2>
        <div class="prose-{lang.value}">
          {@html pickContent(species.preparation_fr, species.preparation_en).replace(/\n/g, '<br/>')}
        </div>
      </section>
    {/if}

    {#if speciesRecipes.length > 0}
      <section class="mb-6">
        <h2 class="font-semibold text-forest-700 mb-2">🍴 {t('Recettes utilisant cette espèce', 'Recipes using this species')}</h2>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {#each speciesRecipes as r}
            <a href="/recettes/{r.slug}" class="block bg-white border border-stone-200 rounded-lg p-3 hover:shadow-md transition">
              <div class="flex items-start gap-2">
                <span class="text-2xl">{RECIPE_TYPE_ICONS[r.type] || '🍴'}</span>
                <div class="flex-1 min-w-0">
                  <p class="font-medium leading-tight">{lang.value === 'en' ? (r.name_en || r.nom_fr) : r.nom_fr}</p>
                  <p class="text-xs text-stone-500 mt-0.5 capitalize">
                    {r.type}{r.prep_minutes ? ` · ⏱ ${r.prep_minutes} min` : ''}
                  </p>
                </div>
              </div>
            </a>
          {/each}
        </div>
      </section>
    {/if}

    {#if hasContent(species.cautions_fr, species.cautions_en)}
      <section class="mb-6 border-l-4 border-amber-glow bg-amber-50 px-4 py-3 rounded-r">
        <h2 class="font-semibold text-amber-900 mb-2">⚠️ {t('Précautions', 'Cautions')}</h2>
        <div class="prose-{lang.value} text-sm">
          {@html pickContent(species.cautions_fr, species.cautions_en).replace(/\n/g, '<br/>')}
        </div>
      </section>
    {/if}

    {#if hasContent(species.confusions_fr, species.confusions_en)}
      <section class="mb-6">
        <h2 class="font-semibold text-forest-700 mb-2">{t('Confusions possibles', 'Look-alikes')}</h2>
        <div class="prose-{lang.value}">
          {@html pickContent(species.confusions_fr, species.confusions_en).replace(/\n/g, '<br/>')}
        </div>
      </section>
    {/if}
  </article>
{/if}
