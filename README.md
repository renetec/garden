# 🌿 Garden — Plantes, Arbres et Champignons du Bas-Saint-Laurent

Bilingual (FR/EN) field guide + foraging companion + recipe collection + garden planner for Bas-Saint-Laurent (Quebec). All data lives as plain markdown so anyone can read, edit, fork, contribute.

## Features

- **2,115+ species** — trees, shrubs, plants, mushrooms, ferns/mosses, lichens. Full coverage of iNaturalist research-grade observations for Bas-Saint-Laurent.
- **Per-species map** — Leaflet map with iNaturalist observation pins for the region (loaded live, cached 7 days).
- **City explorer** — search any of 1,261 Quebec municipalities; see what's been observed there.
- **Wild harvest calendar** — what to forage each month, by species.
- **35+ recipes** — sirops, tisanes, sautés, conserves, cosmétiques, all linked to source species.
- **📜 Indigenous knowledge** — documented ethnobotany from W8banaki, Wolastoqiyik, Mi'kmaq, Innu, Cris, Anishinaabe, Haudenosaunee with cited sources.
- **🌻 Garden** — 40+ cultivated plants for zone 3b-5a (BSL climate), with sowing/transplant/harvest calendar + companion planting.
- **Wikipedia-enriched stubs** — 297 stub species auto-filled with FR/EN Wikipedia summaries.
- **Toxicity safety** — visible warnings + dedicated entries for deadly look-alikes (amanite phalloïde, cicutaire, berce du Caucase).

## Stack

- **SvelteKit 2** + Svelte 5 (runes) — static SPA
- **Tailwind CSS v4**
- **sql.js** — SQLite running in browser via WASM
- **Leaflet** — maps
- **Markdown source** — content lives in an Obsidian vault folder; pipeline parses → SQLite → app

## Project layout

```
plant-app/
├── package.json
├── svelte.config.js
├── vite.config.js
├── scripts/                        Data pipeline
│   ├── parse-markdown.mjs          Vault species → species.json
│   ├── parse-recipes.mjs           Recettes/ → recipes.json
│   ├── parse-traditions.mjs        Savoirs-Traditionnels/ → traditions.json
│   ├── parse-garden.mjs            Jardinage/ → garden.json
│   ├── build-db.mjs                All JSON → SQLite
│   ├── download-photos.mjs         iNat → local photos for curated species
│   ├── download-garden-photos.mjs
│   ├── extract-locations.mjs       electoqc.db → BSL municipalities
│   ├── enrich-stubs-wikipedia.mjs  Wikipedia summaries → stub markdown
│   ├── bulk-import-inat.mjs        iNat species_counts → stub markdown
│   ├── dedupe-by-scientific.mjs    Cleanup duplicate stubs
│   └── sync-static.mjs             Copy DB + images + WASM into static/
├── src/
│   ├── lib/
│   │   ├── db.js                   sql.js queries
│   │   ├── inat.js                 iNaturalist API helpers
│   │   ├── locations.js            Locations DB queries
│   │   ├── lang.svelte.js          FR/EN toggle store
│   │   ├── photo.js                URL helper
│   │   ├── labels.js / garden-labels.js
│   │   ├── SpeciesCard.svelte
│   │   ├── SpeciesMap.svelte
│   │   └── IndigenousKnowledge.svelte
│   └── routes/
│       ├── +layout.svelte          Header / nav / FR-EN toggle / footer
│       ├── +page.svelte            Home: search + filter + this-month
│       ├── species/[slug]/         Species detail (photos, map, sections, recipes, ethnobotany)
│       ├── recettes/               Recipe list + detail
│       ├── jardin/                 Garden plant list + detail + monthly calendar
│       ├── calendar/               Wild harvest calendar
│       ├── habitats/
│       ├── uses/
│       └── explore/                City search → species at that location
└── static/                         Generated bundle
    ├── species.db                  ~2.8 MB SQLite
    ├── locations.db                ~196 KB Quebec municipalities
    ├── sql-wasm.wasm               ~645 KB sql.js runtime
    └── images/                     ~30 MB iNat photos (CC-licensed)
```

## Source-of-truth markdown lives in an Obsidian vault

The `parse-*.mjs` scripts read from `~/Documents/obsidian-vault/Plantes-Bas-St-Laurent/`. That vault is **not** part of this repo — it's where all human-edited content lives. The repo contains the application + the pipeline.

To use this repo with your own content, point the parsers at your own vault structure or commit your vault as a sibling repo.

## Setup

```bash
npm install
npm run pipeline   # parse vault → build DB → download photos → sync to static/
npm run dev        # http://localhost:5173
npm run build      # → build/  ready to deploy as static site
```

## Pipeline scripts (run individually)

```bash
npm run parse              # vault markdown → data/species.json
npm run parse-recipes      # → data/recipes.json
npm run parse-traditions   # → data/traditions.json
npm run parse-garden       # → data/garden.json
npm run build-db           # all JSON → data/species.db
npm run download-photos    # iNat → images/<slug>/*.jpg (curated species)
npm run download-garden-photos
npm run sync-static        # data/* + images/ → static/
npm run stats              # quick summary of DB content
```

Bulk operations (rare):
```bash
node scripts/bulk-import-inat.mjs              # pull stubs from iNat species_counts
node scripts/enrich-stubs-wikipedia.mjs        # auto-fill descriptions from Wikipedia
node scripts/dedupe-by-scientific.mjs          # cleanup
node scripts/extract-locations.mjs             # build locations.db from electoqc
```

## Deploy

The `build/` directory is a fully static SPA. Drop on any web server with a SPA fallback rule.

**Caddy:**
```
plantes.example.com {
  root * /var/www/plantes
  try_files {path} /index.html
  file_server
}
```

**Nginx:**
```
location / { try_files $uri $uri/ /index.html; }
```

Cloudflare Pages, Netlify, GitHub Pages, Vercel — all work out of the box.

## Sources

All data is openly licensed:

- **Species + occurrences**: VASCAN, GBIF, iNaturalist (CC-BY)
- **Photos**: iNaturalist (CC-BY / CC-BY-NC / CC-BY-SA / CC0 — attribution preserved per photo)
- **Wikipedia**: CC-BY-SA
- **Ethnobotany**: published academic sources (Speck, Densmore, Mechling, Lacey, Clément, etc.) cited per entry
- **Quebec municipalities**: derived from electoqc data (open Quebec gov data)

## ⚠️ Disclaimer

Educational reference. **Always verify wild plant + mushroom identification with a local expert before consumption.** No medical advice — consult health professionals. Toxicity warnings are best-effort but not exhaustive.

## License

Code: MIT.
Data files: per source license. Mostly CC-BY / CC-BY-SA — attribution preserved.

---

Built for foraging + cooking + gardening + cultural learning in Bas-Saint-Laurent, Quebec.
