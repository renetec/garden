<script>
  import { onMount, onDestroy } from 'svelte';
  import { browser } from '$app/environment';
  import { lang, t } from '$lib/lang.svelte.js';
  import { fetchObservations, inatObservationsUrl } from '$lib/inat.js';

  let { scientific } = $props();

  let mapEl;
  let map;
  let markersLayer;
  let count = $state(0);
  let loading = $state(true);
  let error = $state(null);

  onMount(async () => {
    if (!browser || !scientific) { loading = false; return; }
    try {
      // Lazy-load Leaflet so SSR doesn't choke and bundle stays light for users
      // who never open a species page.
      const L = (await import('leaflet')).default;
      await import('leaflet/dist/leaflet.css');

      map = L.map(mapEl, { scrollWheelZoom: false }).setView([48.5, -68.5], 7);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap',
        maxZoom: 18,
      }).addTo(map);

      // Bas-Saint-Laurent bbox outline as a faint reference
      L.rectangle(
        [[47.0, -70.5], [49.5, -66.5]],
        { color: '#2d4d38', weight: 1, fill: false, dashArray: '4,4', opacity: 0.4 }
      ).addTo(map);

      markersLayer = L.layerGroup().addTo(map);

      const observations = await fetchObservations(scientific);
      count = observations.length;

      observations.forEach((o) => {
        const marker = L.circleMarker([o.lat, o.lon], {
          radius: 5,
          color: '#1a2e21',
          weight: 1,
          fillColor: '#a4c639',
          fillOpacity: 0.75,
        }).addTo(markersLayer);
        const popupBits = [];
        if (o.date) popupBits.push(o.date);
        if (o.user) popupBits.push('@' + o.user);
        if (o.obscured) popupBits.push('📍 obscured');
        const popupHtml = `<div style="font-size:12px">
          ${o.photo ? `<img src="${o.photo}" style="width:80px;border-radius:4px;margin-bottom:4px"><br>` : ''}
          ${popupBits.join(' · ')}
          <br><a href="https://www.inaturalist.org/observations/${o.id}" target="_blank">iNaturalist #${o.id}</a>
        </div>`;
        marker.bindPopup(popupHtml);
      });

      if (count > 0) {
        const bounds = L.latLngBounds(observations.map((o) => [o.lat, o.lon]));
        map.fitBounds(bounds, { padding: [40, 40], maxZoom: 11 });
      }
    } catch (err) {
      console.error('SpeciesMap error', err);
      error = err.message || String(err);
    } finally {
      loading = false;
    }
  });

  onDestroy(() => {
    if (map) {
      map.remove();
      map = null;
    }
  });
</script>

<div class="space-y-2">
  <div bind:this={mapEl} class="h-96 rounded-lg shadow border border-stone-200 bg-stone-100"></div>
  <div class="flex items-center justify-between text-xs text-stone-600">
    {#if loading}
      <span>{t('Chargement carte...', 'Loading map...')}</span>
    {:else if error}
      <span class="text-red-700">{error}</span>
    {:else}
      <span>
        <strong>{count}</strong>
        {t('observation(s) iNaturalist en Bas-Saint-Laurent', 'iNaturalist observation(s) in Bas-Saint-Laurent')}
      </span>
    {/if}
    <a
      href={inatObservationsUrl(scientific)}
      target="_blank"
      rel="noopener"
      class="underline hover:text-forest-700"
    >{t('voir tout sur iNaturalist', 'view all on iNaturalist')} →</a>
  </div>
</div>
