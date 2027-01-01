# Deploying Polititype to Laravel Cloud

Polititype is a stateless [Laravel for Rust](https://laravel.com/rust) application (Inertia + React built with Vite Plus). All dataset JSON files (`data/*.json`), brand assets, and bundled OG-image fonts are compiled directly into the Rust binary via `include_str!` / `include_bytes!`. No database, Redis/Valkey cache, or managed queue is required.

## Target Infrastructure

| Setting | Value |
| --- | --- |
| **Organization** | Armillary Software (`armillary-software`) |
| **Repository** | `christensenjo/polititype` (branch: `main`) |
| **Region** | `us-east-2` (US East — Ohio, matching existing Armillary Software apps) |
| **Domain** | `https://polititype.xyz` (optional `www.polititype.xyz` redirect) |
| **Compute** | `flex-512mb` (1 vCPU Flex, 512 MiB RAM) with scale-to-zero enabled; bump to `flex-1gb` if concurrent OG image rendering grows |
| **Attached resources** | None (no database, no Valkey/Redis, no managed queue, no object storage) |
| **Inertia SSR** | Disabled (`INERTIA_SSR=false`) |

## Build, Start, and Health Check

Laravel Cloud automatically detects Laravel for Rust from the `laravel-rust` dependency in `Cargo.toml` (requires Rust 1.99+, pinned in `Cargo.toml` and cached via committed `Cargo.lock`).

- **Build command:**
  ```bash
  npm ci --audit false
  npm run build
  cargo build --release
  ```
- **Deploy command:** *(none — stateless, no migrations)*
- **Start command:** `/var/www/bin/polititype` (Cloud copies the release binary to `/var/www/bin`, binds to the IPv6 wildcard and `$PORT`, and waits up to 20 s on shutdown; override with `SERVER_SHUTDOWN_TIMEOUT` if needed)
- **Health check:** `GET /up` (registered via `.health("/up")` in `src/app.rs`, verified in `tests/http.rs`; returns HTTP 200 once ready)

## Environment Variables

### Managed by Laravel Cloud (auto-populated per environment)

| Variable | Production Value | Notes |
| --- | --- | --- |
| `APP_ENV` | `production` | Set automatically by Cloud |
| `APP_DEBUG` | `false` | Must never be `true` in production |
| `APP_KEY` | *(auto-generated)* | Unique per environment; never reuse local `.env` key |
| `APP_URL` | `https://polititype.xyz` | Critical: outside `local`, `laravel-rust` restricts trusted hosts to `APP_URL` and its subdomains, and canonical/OG URLs use it |
| `LOG_CHANNEL` | `laravel-cloud-socket` | Streams structured logs to Cloud Logs |

### Application Environment Variables

| Variable | Production Value | Notes |
| --- | --- | --- |
| `APP_NAME` | `Polititype` | |
| `LOG_LEVEL` | `info` | |
| `SESSION_DRIVER` | `cookie` | Stateless encrypted cookie sessions |
| `SESSION_LIFETIME` | `120` | Minutes |
| `SESSION_ENCRYPT` | `false` | Cookie sessions are already encrypted by `APP_KEY` |
| `CACHE_STORE` | `memory` | Per-instance in-memory store (sufficient for single-instance Flex) |
| `QUEUE_CONNECTION` | `sync` | No background workers needed |
| `INERTIA_SSR` | `false` | Client-rendered Inertia SPA |
| `AI_PROVIDER` | `anthropic` | Only Anthropic is supported for Explore |
| `ANTHROPIC_API_KEY` | *(leave blank)* | **BYOK mode (recommended):** visitors supply their own Anthropic key in their browser (`X-Provider-Key`), so operator AI cost is $0. Only set this if you intentionally want to pay for visitor Explore chats. |
| `ANTHROPIC_MODEL` | `claude-sonnet-5-5` | Default chat model for Explore |
| `ANTHROPIC_CHEAPEST_MODEL` | `claude-haiku-5-5` | Optional override used by `POST /api/explore/verify-key` (`max_tokens: 1`) |

> **Scaling note:** Rate limits use the configured cache store (`CACHE_STORE=memory`). On a single `flex-512mb` instance this is exact. If you later scale above 1 replica, attach a small Valkey cache and enable the `redis` feature on `laravel-rust` so rate-limit buckets are shared across instances.

## Custom Domain Setup (`polititype.xyz`)

`polititype.xyz` is not yet registered in the Armillary Software Laravel Cloud organization. To connect it at launch:

1. In Laravel Cloud, create the `polititype` application under **Armillary Software** (`us-east-2`, GitHub `christensenjo/polititype`, branch `main`).
2. Add `polititype.xyz` as a custom domain on the `main` environment (and optionally `www.polititype.xyz` redirecting to apex).
3. At your domain registrar for `polititype.xyz`, add the DNS records Laravel Cloud provides (apex ALIAS/ANAME or A records, plus any TXT domain-verification record, and CNAME for `www` if used).
4. Wait for DNS propagation and automatic SSL/TLS certificate provisioning in Laravel Cloud.
5. Set `polititype.xyz` as the environment's primary domain and confirm `APP_URL=https://polititype.xyz`.

## Cost Overview

- **Compute:** Starter plan ($5/mo including $5 usage credits) supports Flex compute (`flex-512mb`), custom domains, SSL/TLS, DDoS mitigation, and scale-to-zero (hibernation). With no database, cache, or queue attached, idle/low-traffic hosting cost stays within or near the monthly credit allowance.
- **AI / Explore:** $0 operator cost in BYOK mode (`ANTHROPIC_API_KEY` unset).

## Pre-Launch Verification Checklist

After the first production deploy:
1. `curl -i https://polititype.xyz/up` returns `200 OK`.
2. `curl -I https://polititype.xyz/` redirects `302` to `/map`, and `GET /map` returns `200 OK`.
3. `GET /api/explore/status` returns `{"operator_key":false}` (confirming BYOK mode).
4. Open `https://polititype.xyz/map`, `/explore`, `/compare`, `/glossary`, `/electorate`, `/method`, and a shared `/r/...` URL in a browser and verify OG/social preview cards via a link debugger.
5. Confirm `cargo test`, `npm test`, and `npm run lighthouse` all pass on the deployed commit.
