# Polititype

An interactive map of American political vocabulary. 73 ideologies and descriptor terms are scored on 27 stance axes and projected to 2D/3D with UMAP, t-SNE, or classical MDS. Politicians, policies, and Pew's 2026 electorate typology can be overlaid on the same space.

It is a [Laravel for Rust](https://laravel.com/rust) application with an Inertia + React frontend built by Vite Plus. The server loads and validates the dataset and sends it to the page; the browser runs the projections.

```bash
.agents/setup        # Rust, Node, npm ci, .env, APP_KEY, cargo build, npm run build (safe to re-run)
npm run dev          # the app at http://127.0.0.1:8000 with Vite hot reload
cargo test           # dataset checks, parity with the TypeScript math, HTTP tests
cargo clippy --all-targets
npm run types:check
npm run check:ds     # design-system check
npx esbuild scripts/check.ts --bundle --platform=node | node   # print nearest neighbors for sample entities
```

For production, run `npm run build`, then `cargo run --release`.

## Layout
- `data/dimensions.json`: the stance axes (−2..+2 poles). The number of axes comes from this file alone: add one here and a score to every entity.
- `data/ideologies.json`, `people.json`, `policies.json`, `electorate.json`: one object per entity. Each `v` line has one score per axis; `.` means no stance and `*` marks a defining tenet.
- `src/domain/dataset.rs`: loads and validates `data/*.json` (compiled into the binary). `src/domain/vectors.rs`: masked weighted distance, affinity, and defining-tenet matching
- `src/app.rs`, `src/routes/`, `src/http/`: routes. `GET /` renders the Inertia page `home` with the dataset as props, `GET /api/dataset` returns it as JSON, and `/up` is the health check
- `resources/js/lib/vectors.ts`: the same math in TypeScript. `tests/fixtures/parity.json` (from `scripts/parity-snapshot.ts`) holds its reference numbers, and `cargo test` checks the Rust port against them
- `resources/js/lib/embed.ts`: UMAP (umap-js), exact t-SNE, classical MDS, and anchored overlay placement
- `resources/css/tokens.css`: every color, font, size, radius and shadow. Rebrand by changing this one file
- `resources/js/components/ui/`: the design system primitives (Button, Tabs, SegmentedControl, Checkbox, Select, SearchInput, HelpDialog, Text, Badge, Card, Icon). Behavior and ARIA come from UI SDK; see `docs/system/README.md`; run `npm run check:ds` to check tokens, components and bans
- `resources/js/components/`: D3/React map, profile panel, compare, glossary, electorate, and method pages

To add a term, append an object to the relevant data file. Loading validates it, so a malformed line fails `cargo test`.

## Credits
- Interactive behavior (focus, keyboard, selection, popups, ARIA) is built on [UI SDK](https://github.com/vercel-labs/ui) by Vercel (`@ui-sdk/react`, `@ui-sdk/core`), licensed Apache-2.0.
