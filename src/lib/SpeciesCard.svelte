<script>
  import { lang } from '$lib/lang.svelte.js';
  import { TYPES, toxicityBadge } from '$lib/labels.js';
  import { photoSrc } from '$lib/photo.js';

  let { species } = $props();
  let tox = $derived(toxicityBadge(species.toxicite));

  // Build a list of {text, langCode, isPrimary} for each available common name.
  // - In FR mode: FR comes first (if exists), then EN
  // - In EN mode: EN first, then FR
  // - Deduplicate exact matches (Chaga/Chaga case)
  // - Show language tag only when the entry is not in the user's current language
  let labels = $derived.by(() => {
    const fr = (species.nom_fr || '').trim();
    const en = (species.name_en || '').trim();
    const order = lang.value === 'en'
      ? [{ text: en, code: 'en' }, { text: fr, code: 'fr' }]
      : [{ text: fr, code: 'fr' }, { text: en, code: 'en' }];
    const out = [];
    const seen = new Set();
    for (const o of order) {
      if (!o.text) continue;
      const key = o.text.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ text: o.text, code: o.code, otherLang: o.code !== lang.value });
    }
    return out;
  });
</script>

<a href="/species/{species.slug}" class="group block bg-white rounded-lg shadow-sm hover:shadow-md transition overflow-hidden border border-stone-200">
  <div class="aspect-square bg-stone-100 relative overflow-hidden">
    {#if species.photo_main}
      <img
        src={photoSrc(species.photo_main)}
        alt=""
        loading="lazy"
        class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
      />
    {:else}
      <div class="w-full h-full flex items-center justify-center text-5xl text-stone-300">
        {TYPES[species.type]?.icon || '🌿'}
      </div>
    {/if}
    <span class="absolute top-2 left-2 text-lg drop-shadow">
      {TYPES[species.type]?.icon || ''}
    </span>
    {#if tox && tox.color.includes('red')}
      <span class="absolute top-2 right-2 px-2 py-0.5 text-xs rounded {tox.color}">
        ⚠️
      </span>
    {/if}
  </div>
  <div class="p-3 space-y-0.5">
    {#each labels as l, i}
      <p class={i === 0 ? 'font-medium text-sm leading-tight' : 'text-xs text-stone-700 leading-tight'}>
        {#if l.otherLang}
          <span class="text-[10px] uppercase tracking-wide text-stone-400 mr-1">{l.code}</span>
        {/if}{l.text}
      </p>
    {/each}
    {#if species.indigenous_names}
      <p class="text-xs text-amber-800 leading-tight">🪶 {species.indigenous_names}</p>
    {/if}
    <p class="text-xs text-stone-500 italic leading-tight pt-0.5">{species.scientific}</p>
  </div>
</a>
