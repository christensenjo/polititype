# Development

[Back to the README](../README.md)

An interactive map of American political vocabulary. 73 ideologies and descriptor terms are scored on 27 stance axes and projected to 2D/3D with UMAP, t-SNE, or classical MDS. US officeholders, US commentators and thinkers, US historical figures, international figures, policies, and Pew's 2026 electorate typology can be overlaid on the same space.

It is a [Laravel for Rust](https://laravel.com/rust) application with an Inertia + React frontend built by Vite Plus. The server loads and validates the dataset and sends it to the page; the browser runs the projections.

## Setup

Requires Rust 1.99 or later, Node.js in a version supported by [package.json](../package.json), a C toolchain and pkg-config.

```bash
git clone https://github.com/christensenjo/polititype.git
cd polititype
npm ci
cp .env.example .env
cargo run -- key:generate
npm run dev
```

On Windows PowerShell, copy the environment file with `Copy-Item .env.example .env`.

On Debian or Ubuntu, [the setup script](../.agents/setup) installs any missing prerequisites and prepares the app. It was written for Amp orbs and can use sudo to install system packages.

## Commands and reference

```bash
.agents/setup        # Rust, Node, npm ci, .env, APP_KEY, cargo build, npm run build (safe to re-run)
npm run dev          # the app at http://127.0.0.1:8000 with Vite hot reload
cargo test           # dataset checks, parity with the TypeScript math, Explore placement and validation, HTTP tests
cargo clippy --all-targets -- -D warnings
npm run types:check
npm test             # TypeScript unit tests, including share-code parity
npm run check:ds     # design-system check
npx esbuild scripts/check.ts --bundle --platform=node | node   # print nearest neighbors for sample entities
npm run lighthouse   # production build + Lighthouse CI, mobile and desktop; fails below 100 in any category
```

For production, run `npm run build`, then `cargo run --release`.

## Lighthouse
`npm run lighthouse` builds the Vite assets and the release binary, serves them on `127.0.0.1:8123`, and runs Lighthouse CI (`lighthouserc.cjs`) on `/`, `/map`, `/explore`, `/compare`, `/glossary`, `/electorate`, `/method` and `/glossary/social-democrat`, first as a phone (Lighthouse's default throttling), then as a desktop. Each route runs three times, and the median of every category (Performance, Accessibility, Best Practices, SEO) must be 100. It prints a table of the medians and keeps the HTML reports in `.lighthouseci/reports/`. `-- --skip-build` audits the current build, and `-- --only=mobile` or `-- --only=desktop` runs one form factor. It needs Chrome; set `CHROME_PATH` if Lighthouse cannot find it. The `Lighthouse` GitHub workflow runs the same command on every pull request and push to `main`.

What keeps the pages fast:
- The server compresses responses with Brotli or gzip, and sends Vite's fingerprinted files with a one-year immutable `Cache-Control` and other public files with one day (`src/http/middleware/static_cache.rs`).
- The fonts are self-hosted (`public/fonts`, `resources/css/fonts.css`), and the three the first paint needs are preloaded.
- UMAP and t-SNE run in a Web Worker (`resources/js/lib/embed.worker.ts`), only on the pages that draw the map, and the stance notes load when an axis is first opened.
- Each page's components, and the map with D3, are their own chunks (`resources/js/lib/pageChunks.ts`). The page's HTML loads the chunks it draws with the app (`page_chunks` in `src/http/handlers/home.rs`), the first render waits for them, and the visitor's first press or key loads the rest.
- The first render, the map's points and the glossary's later cards render in React transitions, so no render holds the main thread for long.

## Explore: find yourself on the map
The Explore page is a conversation about political questions that places the visitor on the map as a rough area, with their closest ideologies, figures and electorate groups.

- `POST /api/explore/place` takes the visitor's axis stances and returns the placement: coverage, the rough area's radius (wide with few axes, tight with many), stance distances to every anchor so the browser can place them without moving the map, the closest matches with agreements and differences, and the axes not yet covered. It needs no API key, and allows 120 requests per IP per minute.
- `POST /api/explore/chat` sends the conversation, which the browser holds, to a Laravel Rust AI SDK agent (`src/ai/agents/explorer.rs`) with structured output. The server checks every proposed score: the axis must exist, the score must be finite and is clamped to −2..+2, and a quote from the visitor's own words must support it. Axes the visitor edited are never overwritten. It allows 20 requests per IP per 10 minutes, messages of up to 2,000 characters each, and 128 KB per request.
- Long conversations: the whole conversation stays on screen, but each turn sends the model only the recent window, at most 16 messages starting with a visitor message (in practice the last 8 visitor messages and the 7 guide replies between them). The server trims to the same window if a browser sends more. The structured profile carries the earlier turns: every score with its quote, rationale, core flag and whether the visitor set it, the write-up, the count of scored axes, and the axes not yet covered. From the visitor's sixth message on, the guide steers toward uncovered axes.
- Finishing: once a turn leaves every axis scored, the server adds a short wrap-up built from the placement (closest ideologies, where the visitor differs from the closest, and a pointer to the profile and map) and marks the conversation finished, so the message box closes. "Keep talking to refine my results" reopens it: the guide then sharpens existing scores and resolves tensions instead of asking coverage questions, and the server offers a new wrap-up, without closing the box, only when the closest ideologies change or a score moves a full point since the last one. The browser keeps the finished and refining state and the last wrap-up's results for this session only.
- A proposed quote must appear within one visitor message in that window, or within one quote already on the profile (the visitor's words from turns that left the window). The guide's words never count, and a quote cannot span two messages.
- A safety cap of 100 visitor messages per conversation; past it, `/api/explore/chat` returns 422 `conversation_limit` with a plain message pointing to scoring the remaining axes by hand. Replies and write-ups are trimmed to 2,000 characters, and an empty reply is replaced, so the next turn always passes the limits.
- `POST /api/explore/verify-key` checks a visitor's own key with one Messages request: the configured cheapest model (`claude-haiku-5-5`, or `ANTHROPIC_CHEAPEST_MODEL`), `max_tokens: 1` and the prompt "Hi", a fraction of a cent. A key whose account has no credit fails here. The request is sent once and never retried. It allows 10 requests per IP per 10 minutes.
- The tab keeps scores, core and edit flags, and the optional share name in `sessionStorage` until scores are cleared, the visitor starts over or the tab closes. Reloading rebuilds the placement without retaining messages, quotes, rationales or the write-up. If storage is unavailable, the result lasts only until reload.
- Rate limits count each client by IP (IPv6 by /64). Behind a reverse proxy or load balancer, set `TRUSTED_PROXIES` to its addresses so each visitor is counted by the address it reports; without it, every visitor shares the proxy's count. See [SECURITY.md](SECURITY.md) for the threat model, limits, timeouts and costs.

### Who pays for live chat
- **Operator key.** When `ANTHROPIC_API_KEY` is set, visitors skip key setup and chat on the operator's account. `GET /api/explore/status` and the page props report only `operator_key: true|false`, never the key.
- **Bring your own key.** Without an operator key, Explore shows a setup panel: what an API key is, how to get one from the Claude Console (account, billing, API keys page), and a paste field that checks the format (`sk-ant-…`) and then verifies the key with Anthropic. The key stays in the browser: in this tab's `sessionStorage` by default, or `localStorage` when the visitor ticks "Remember on this device". "Forget my key" clears both.
- The browser sends the key in an `X-Provider-Key` header on each chat and verification request. Route middleware (`TakeProviderKey`) removes the header before anything else on those routes reads the request, and the handler passes the key to this one call with `.provider(Anthropic::with_api_key(..))`, keeping the configured endpoint and models. The key is never written to a database, file, cache, session, cookie or log, and never sent back; its `Debug` output is `[redacted]`.
- **Precedence:** a visitor's own key, when sent, pays for their turn even if the operator also set a key. The page only offers setup when there is no operator key, so in practice the operator key is used whenever it exists.
- Provider failures become plain messages with a `code`: `invalid_key` (Anthropic 401), `no_credits` (402, `billing_error`, or a 400 about a low credit balance), `provider_rate_limited` (429), `provider_overloaded` (503 or 529), `provider_unavailable` (any other error, including other 400s, or no connection). None repeats the key or Anthropic's wording. During the key check, a rate limit or overload means the key is unchecked, not rejected: nothing is saved, the pasted key stays in the field, and the visitor is asked to try again shortly.
- Only Anthropic is supported. The explorer's instructions and structured output were written and checked against Claude; OpenAI or Gemini would each need their own key format, verification call, billing steps and output testing.
- Pages carry a Content-Security-Policy (`src/http/middleware/security_policy.rs`): scripts run only from the per-request nonce on the Vite tags (`'strict-dynamic'`), with no inline or injected scripts, plus `object-src 'none'`, `base-uri`, `form-action` and `frame-ancestors 'self'`, `Referrer-Policy`, `Permissions-Policy` and `Cross-Origin-Opener-Policy`. This matters because any script on the page could read a key kept in browser storage.

| Variable | Default | Purpose |
| --- | --- | --- |
| `AI_PROVIDER` | `anthropic` | The AI SDK provider the explorer uses |
| `ANTHROPIC_API_KEY` | empty | Optional operator key. When set, visitors chat without their own key. When empty, visitors bring their own; without one, `/api/explore/chat` returns 401 `key_required` and Explore shows key setup and sample conversations |
| `ANTHROPIC_MODEL` | `claude-sonnet-5-5` | The model for explorer turns |
| `ANTHROPIC_BASE_URL` | Anthropic's API | Optional custom endpoint |
| `TRUSTED_PROXIES` | empty | Comma-separated proxy addresses or networks (`10.0.0.0/8`), or `*`, allowed to report the client's IP in `X-Forwarded-For`. Empty trusts none |

Demo mode replays the sample conversations in `data/explore-demos.json` with no AI calls. `cargo test` checks that their scores pass the same validation as live output.

### Share links
Share, next to the placement in Explore and in the map's "You (approximate)" panel, makes a link to the result: `/r/{code}`, plus `?name=` when the visitor types a display name (at most 40 characters). Opening one shows that result on the map, labeled as shared, and leaves the viewer's own Explore session alone.

- A code is `v1-` and 12 base64url characters: 27 base-6 digits, one per axis in a frozen order (0 is no stance, 1 to 5 are −2 to +2), read as one big-endian number with the first axis most significant, in 9 bytes. At least one axis must be scored.
- The link holds rounded scores and the optional name only. Quotes, the write-up, core priorities, the conversation and the API key are never in it. Because of the rounding and the missing core priorities, the shared placement can differ slightly from the visitor's own.
- `src/domain/share.rs` and `resources/js/lib/share.ts` both read and write codes; `tests/fixtures/share-codes.json` holds the codes both must agree on. Changing the dataset's axes fails a test: old links depend on the v1 order, so add a new version instead.
- A code that cannot be read still opens the app, with a notice in place of the result.
- `/r/{code}/og.png`, with the same optional `?name=`, is a 1200×630 picture of the result. The page's Open Graph and Twitter tags point to it on the canonical host, and "Download image" saves it. A code that cannot be read is a 404.
- `src/domain/share_image.rs` draws the picture as SVG and renders it with resvg, in process, at most one render per CPU at a time. The route allows 30 pictures per IP per minute, and responses may be cached for a day. Its text uses only the unmodified fonts in `resources/fonts` (SIL OFL, licenses beside them). A name they cannot draw in full, such as one in Chinese, is left off the picture.
- The picture's map is the server's own, because projections run in the browser: classical MDS on the anchors, computed once, with its direction fixed so it never flips (`src/domain/projection.rs`). A result therefore sits in a different spot there than on the visitor's UMAP or t-SNE map.

### Compare with me
Compare with me, on a shared result, sets it beside the visitor's own.

- A visitor whose Explore session already has every axis scored goes straight to Compare. Anyone else goes to `/explore?with={code}` (plus `&withName=`), where a note names the result and offers Compare now once an axis is scored. Dismissing the note removes both parameters.
- When a guided or sample conversation finishes there, the page moves focus to the Compare heading and keeps the Explore result. Scoring every axis by hand does not move the page, because the last axis starts at neutral and the visitor still has to set it; Compare now becomes the main button instead.
- `/compare?a=…&b=…` takes a dataset entry's id or `r:{code}` on either side, with optional `aName` and `bName` cleaned like a share link's name. The URL restores the pair. Reloading in the same tab keeps "Your result" and its share button while the tab has the matching Explore result.
- A compared result has rounded scores and no defining tenets, because codes leave core priorities out. One with fewer than half of the axes scored is marked low confidence.
- When a side's code cannot be read, Compare shows a default entry in its place and says so.

### Link previews
Every page carries a description, a canonical link and complete Open Graph and Twitter tags (`summary_large_image`), with a 1200×630 picture drawn by the same renderer as share images (`src/domain/share_image.rs`).

- `/og/default.png` is the site's picture, used by any page without its own. `/og/{page}.png` is each page's (`map`, `explore`, `compare`, `glossary`, `electorate`, `method`), and `/og/glossary/{slug}.png` each glossary entry's, with the entry marked on the map when it has a place there. Unknown names are a 404. They share the share pictures' line of one render per CPU, allow 30 pictures per IP per minute in a bucket of their own, and may be cached for a day.
- Page titles, headings and descriptions live in `PAGES` in `src/http/handlers/home.rs`. A glossary entry's description is its summary, cut to its first sentence or about 160 characters.
- A share link, `/r/{code}`, keeps its own title, description and result picture, which replace the defaults.
- `public/site.webmanifest` lists the app icons.

**`APP_URL` sets the public address.** Canonical links, `og:url` and the page pictures' URLs start with `APP_URL`, without its trailing slash (`src/http/site.rs`). When `APP_URL` is unset or local (`localhost`, `*.localhost`, `127.0.0.1`, `0.0.0.0`, `[::1]`), they use `https://polititype.xyz`, so a development server never advertises itself to crawlers. In production set `APP_URL=https://polititype.xyz`; a staging deploy sets its own host.

## Layout
- `data/dimensions.json`: the stance axes (−2..+2 poles). The number of axes comes from this file alone: add one here and a score to every entity.
- `data/ideologies.json`, `people.json`, `policies.json`, `electorate.json`: one object per entity. Each `v` line has one score per axis; `.` means no stance and `*` marks a defining tenet.
- `src/domain/glossary.rs`: the glossary pages' slugs, computed once on the server and sent to the browser with the page, so links and routing agree. A slug is the label in lowercase ASCII words joined by hyphens, accents dropped ("Raúl Castro" is `raul-castro`). Entries are taken in a fixed order (ideologies and descriptor terms, people, policies, electorate groups, then the glossary-only terms in `data/vocabulary.json`), and a later entry whose slug is taken gets its kind appended (`-person`, `-term`, …), then `-2`, `-3`. A label with no letters or digits uses the entry's id. Renaming an entry changes its slug.
- `data/read-more.json`: a "Read more" page for an entry, by id. Each one was checked against Wikipedia's REST summary endpoint (a 200, not a disambiguation page, about that entry); `cargo test` checks the URLs are well-formed https.
- `src/domain/dataset.rs`: loads and validates `data/*.json` (compiled into the binary). `src/domain/vectors.rs`: masked weighted distance, affinity, and defining-tenet matching
- `src/app.rs`, `src/routes/`, `src/http/`: routes. Each page (`/map`, `/explore`, `/compare`, `/glossary`, `/electorate`, `/method`) renders the Inertia page `home` with the dataset as props, and the browser moves between them without reloading. `GET /` and old `?tab=` links redirect to a page. Every glossary entry also has its own page, `/glossary/{slug}`, titled `<Label> · Glossary · Polititype`; an unknown slug is a 404, and an old `/glossary?term={id}` link redirects to the entry's page. `/r/{code}` opens a shared result on the map. `GET /api/dataset` returns the dataset as JSON, `/api/explore/*` serves the Explore page, and `/up` is the health check
- `src/domain/explore.rs`: stance validation, merging AI score updates, and deterministic placement
- `resources/js/lib/vectors.ts`: the same math in TypeScript. `tests/fixtures/parity.json` (from `scripts/parity-snapshot.ts`) holds its reference numbers, and `cargo test` checks the Rust port against them
- `resources/js/lib/embed.ts`: UMAP (umap-js), exact t-SNE, classical MDS, and anchored overlay placement
- `resources/css/tokens.css`: every color, font, size, radius and shadow. Rebrand by changing this one file
- `resources/js/components/ui/`: the design system primitives (Button, Tabs, SegmentedControl, Checkbox, Select, SearchInput, TextArea, KeyInput, ScoreSlider, HelpDialog, Text, Badge, Card, Icon). Behavior and ARIA come from UI SDK; see `docs/system/README.md`; run `npm run check:ds` to check tokens, components and bans
- `resources/js/components/`: D3/React map, profile panel, compare, glossary, electorate, and method pages

To add a term, append an object to the relevant data file. Loading validates it, so a malformed line fails `cargo test`.

## Credits
- Interactive behavior (focus, keyboard, selection, popups, ARIA) is built on [UI SDK](https://github.com/vercel-labs/ui) by Vercel (`@ui-sdk/react`, `@ui-sdk/core`), licensed Apache-2.0.
