# Polititype

An interactive map of American political vocabulary. 73 ideologies and descriptor terms are scored on 27 stance axes and projected to 2D/3D with UMAP, t-SNE, or classical MDS. Politicians, policies, and Pew's 2026 electorate typology can be overlaid on the same space.

It is a [Laravel for Rust](https://laravel.com/rust) application with an Inertia + React frontend built by Vite Plus. The server loads and validates the dataset and sends it to the page; the browser runs the projections.

```bash
.agents/setup        # Rust, Node, npm ci, .env, APP_KEY, cargo build, npm run build (safe to re-run)
npm run dev          # the app at http://127.0.0.1:8000 with Vite hot reload
cargo test           # dataset checks, parity with the TypeScript math, Explore placement and validation, HTTP tests
cargo clippy --all-targets -- -D warnings
npm run types:check
npm run check:ds     # design-system check
npx esbuild scripts/check.ts --bundle --platform=node | node   # print nearest neighbors for sample entities
```

For production, run `npm run build`, then `cargo run --release`.

## Explore: find yourself on the map
The Explore tab is a conversation about political questions that places the visitor on the map as a rough area, with their closest ideologies, figures and electorate groups.

- `POST /api/explore/place` takes the visitor's axis stances and returns the placement: coverage, the rough area's radius (wide with few axes, tight with many), stance distances to every anchor so the browser can place them without moving the map, the closest matches with agreements and differences, and the axes not yet covered. It needs no API key.
- `POST /api/explore/chat` sends the conversation, which the browser holds, to a Laravel Rust AI SDK agent (`src/ai/agents/explorer.rs`) with structured output. The server checks every proposed score: the axis must exist, the score must be finite and is clamped to −2..+2, and a quote from the visitor's own words must support it. Axes the visitor edited are never overwritten. It allows 20 requests per IP per 10 minutes, 24 messages of up to 2,000 characters each, and 128 KB per request.
- Nothing is stored or logged. A reload clears the session.

| Variable | Default | Purpose |
| --- | --- | --- |
| `AI_PROVIDER` | `anthropic` | The AI SDK provider the explorer uses |
| `ANTHROPIC_API_KEY` | empty | Turns on live chat. Without it, `/api/explore/chat` returns 503 and Explore offers demo mode |
| `ANTHROPIC_MODEL` | `claude-sonnet-5-5` | The model for explorer turns |
| `ANTHROPIC_BASE_URL` | Anthropic's API | Optional custom endpoint |

Demo mode replays the sample conversations in `data/explore-demos.json` with no AI calls. `cargo test` checks that their scores pass the same validation as live output.

## Layout
- `data/dimensions.json`: the stance axes (−2..+2 poles). The number of axes comes from this file alone: add one here and a score to every entity.
- `data/ideologies.json`, `people.json`, `policies.json`, `electorate.json`: one object per entity. Each `v` line has one score per axis; `.` means no stance and `*` marks a defining tenet.
- `src/domain/dataset.rs`: loads and validates `data/*.json` (compiled into the binary). `src/domain/vectors.rs`: masked weighted distance, affinity, and defining-tenet matching
- `src/app.rs`, `src/routes/`, `src/http/`: routes. `GET /` renders the Inertia page `home` with the dataset as props, `GET /api/dataset` returns it as JSON, `/api/explore/*` serves the Explore tab, and `/up` is the health check
- `src/domain/explore.rs`: stance validation, merging AI score updates, and deterministic placement
- `resources/js/lib/vectors.ts`: the same math in TypeScript. `tests/fixtures/parity.json` (from `scripts/parity-snapshot.ts`) holds its reference numbers, and `cargo test` checks the Rust port against them
- `resources/js/lib/embed.ts`: UMAP (umap-js), exact t-SNE, classical MDS, and anchored overlay placement
- `resources/css/tokens.css`: every color, font, size, radius and shadow. Rebrand by changing this one file
- `resources/js/components/ui/`: the design system primitives (Button, Tabs, SegmentedControl, Checkbox, Select, SearchInput, TextArea, ScoreSlider, HelpDialog, Text, Badge, Card, Icon). Behavior and ARIA come from UI SDK; see `docs/system/README.md`; run `npm run check:ds` to check tokens, components and bans
- `resources/js/components/`: D3/React map, profile panel, compare, glossary, electorate, and method pages

To add a term, append an object to the relevant data file. Loading validates it, so a malformed line fails `cargo test`.

## Credits
- Interactive behavior (focus, keyboard, selection, popups, ARIA) is built on [UI SDK](https://github.com/vercel-labs/ui) by Vercel (`@ui-sdk/react`, `@ui-sdk/core`), licensed Apache-2.0.
