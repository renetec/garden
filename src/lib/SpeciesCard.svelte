<script>
  import { lang } from '$lib/lang.svelte.js';
  import { TYPES, toxicityBadge } from '$lib/labels.js';
  import { photoSrc } from '$lib/photo.js';

  let { species } = $props();
  let tox = $derived(toxicityBadge(species.toxicite));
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
  <div class="p-3">
    <p class="font-medium text-sm leading-tight">
      {lang.value === 'en' ? species.name_en : species.nom_fr}
    </p>
    <p class="text-xs text-stone-500 italic mt-0.5 leading-tight">{species.scientific}</p>
  </div>
</a>
