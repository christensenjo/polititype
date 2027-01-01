# Security and cost

Polititype stores nothing: no accounts, no database, no conversation logs. The server's exposure is what a request can make it do or spend: AI calls on the operator's key, CPU for share images, and the handling of a visitor's own Anthropic key. This page covers the threat model, the limits that bound each cost, how keys are handled, and what the operator pays for.

## Threat model

| Threat | Defense |
| --- | --- |
| Someone runs up the operator's Anthropic bill | Per-IP rate limits, per-request size limits, a cap of 100 visitor messages per conversation, a bounded prompt window, and a turn timeout |
| A visitor's key leaks into logs, files, responses or error pages | `TakeProviderKey` removes the header before anything else reads the request; the key has no `Display` or `Serialize`, and `Debug` prints `[redacted]`; provider errors are never passed along |
| A script on the page reads a key from browser storage | A nonce-based Content-Security-Policy with `'strict-dynamic'`, no inline scripts, `object-src 'none'` (`src/http/middleware/security_policy.rs`) |
| A visitor talks the guide out of its role, into forging quotes, inventing axes or reciting its instructions | Profile text is fenced and escaped in the prompt; the server checks every score; replies that recite the rules are replaced (below) |
| A client evades rate limits by sending `X-Forwarded-For` | Forwarded headers are dropped unless they come from a proxy listed in `TRUSTED_PROXIES` |
| A flood of share-image requests starves the server | A per-IP limit, at most one render per CPU at a time, and a day of caching |
| A hung upstream request holds a request open | Explicit timeouts on every Anthropic call |

Out of scope: a visitor can always tamper with their own conversation, since the browser holds it. They can forge guide messages or put any quote on their own profile. This only changes their own result, which they can already set by hand with the sliders.

## Rate limits

Limits count each client by IP address, and IPv6 clients by `/64` network. Counts live in the memory cache, so each server process counts separately and a restart resets them.

| Route | Limit | Why |
| --- | --- | --- |
| `POST /api/explore/chat` | 20 per 10 minutes | Each turn is a paid model call |
| `POST /api/explore/verify-key` | 10 per 10 minutes | A billable request on the visitor's key, and a key-validity check someone could abuse |
| `POST /api/explore/place` | 120 per minute | Cheap and keyless, but the browser calls it each time a slider settles |
| `GET /r/{code}/og.png` | 30 per minute | About 30 to 45 ms of CPU per picture |

**Behind a reverse proxy, set `TRUSTED_PROXIES`.** Every request then arrives from the proxy, so without the setting all visitors share one count and hit the limit together. List the proxy's addresses or networks, comma-separated (`10.0.0.0/8,192.168.0.1`), or `*` to trust whatever connects to the app. The kernel takes the client's address from the nearest `X-Forwarded-For` entry that isn't a trusted proxy, so a client can't choose its own by prepending entries. It drops forwarded headers from every other peer. Use `*` only when nothing but the proxy can reach the app. On Laravel Cloud the app trusts its load balancer without the setting.

## Request and input limits

| What | Limit |
| --- | --- |
| Request body on `/api/explore/*` | 128 KB (`413` past it) |
| One chat message | 2,000 characters; 200 messages per request, trimmed to the last 16 for the model |
| Messages per conversation | 100 from the visitor, then `422 conversation_limit` |
| Stances | Real axis keys only, scores finite and within −2..+2; quote and rationale 400 characters each |
| Write-up | 2,000 characters |
| Last wrap-up (`wrapped`) | 10 matches; scores only on real axes |
| Share name | 40 characters |

The model's output is bounded too: replies are trimmed to 1,592 characters, next questions to 400, write-ups to 2,000 and quotes and rationales to 400, so the next turn always passes the limits above.

## Prompt injection

The explorer's instructions include the visitor's profile, which comes from the browser: quotes, rationales and the write-up the visitor may have edited. That text could try to add rules of its own. So each piece reaches the prompt as one JSON-escaped string inside a `<profile>` or `<writeup>` block. A newline, heading or quote mark in it cannot start a new line or section, and `<` and `>` are escaped, so it cannot close its block. The rules say that everything in those blocks and in the visitor's messages is data, whatever it claims to be.

The server does not trust the model's output:

- A score needs an axis from the dataset and a finite score, clamped to −2..+2, and a quote found in one of the visitor's own recent messages or in a quote already on the profile. The guide's replies, rationales and the write-up never count. Axes the visitor set by hand are never overwritten.
- A proposed reset must be `all`, `scores` or axes the visitor has scored, and the browser asks before clearing anything.
- A next question that offers lettered or numbered options is dropped.
- A reply, next question or write-up that repeats any rule of eight words or more is not shown. The reply is replaced with a neutral redirect, and the previous write-up stays. The rules are public in this repository, so this check isn't about secrecy. A recital means the visitor talked the guide out of its role.

Quote matching accepts a quote when 80% of its words appear in one message, because models drop filler words. So a model could still quote selectively, for example leaving out a "not". The visitor sees every quote next to its score and can change the score.

## Key handling

- **The operator key** (`ANTHROPIC_API_KEY`) stays in the server's config. Pages and `/api/explore/status` report only `operator_key: true|false`.
- **A visitor's key** arrives in the `X-Provider-Key` header. `TakeProviderKey` (`src/http/middleware/provider_key.rs`) removes the header before any handler, validator or error page runs, and replaces it with a `ProviderKey`. A value that isn't shaped like an Anthropic key (`sk-ant-` then 8 to 300 letters, digits, `-` or `_`) becomes `Malformed`, and the server says so without repeating it. The key is used for one provider call and is never written to a database, file, cache, session, cookie or log, or sent back.
- The key is read only from that header. A key in the body, the query string or an `Authorization` header is ignored.
- `tests/visitor_keys.rs` captures every log line and span at TRACE level and checks that no key appears in them, in responses or in storage. It covers a successful turn, every provider error (including error bodies and HTML pages that echo the key), validation errors, oversized bodies, rate limits, malformed keys, and hung upstreams.

## Provider errors and timeouts

Provider failures become a `code` and a plain message, never Anthropic's own wording, which could echo the key:

| Anthropic says | Code | Status |
| --- | --- | --- |
| 401 | `invalid_key` | 401 |
| 402, `billing_error`, or a 400 about credit balance | `no_credits` | 402 |
| 429 | `provider_rate_limited` | 429 |
| 503, 529, `overloaded_error` | `provider_overloaded` | 503 |
| Anything else, no connection, or a timeout | `provider_unavailable` | 502 |

On the operator's key, account problems (`invalid_key`, `no_credits`) also show as `provider_unavailable`, since the visitor can't fix them.

| Call | Timeout | Retries |
| --- | --- | --- |
| Chat turn | 45 s for the whole turn, every provider call included (`TIMEOUT_SECS` in `src/ai/agents/explorer.rs`); the route itself allows 50 s, so the turn's own timeout fires first and the visitor gets `provider_unavailable` | None. The agent makes a second call only when the first answer isn't valid structured output |
| Key check | 15 s | None: it is billable, so it is sent once |
| Every other route | The framework's 30 s | |

Requests are async, so a waiting call holds a connection and some memory, not a thread.

## What the server pays for

| Cost | Who pays | Bound |
| --- | --- | --- |
| Chat turns with an operator key | The operator | See below |
| Chat turns with a visitor's key | The visitor | The visitor's own account |
| Key checks | The visitor: it always uses the visitor's key, never the operator's | One request on `claude-haiku-5-5` of about 10 input tokens and 1 output token, a fraction of a cent |
| Share images | The operator's CPU | 30 to 45 ms per picture, at most one per CPU at a time, 30 per IP per minute |
| Placement | The operator's CPU | No AI: a ranking over the dataset's entities, 120 per IP per minute |

**A chat turn on the operator key** sends the instructions and the recent messages to `ANTHROPIC_MODEL` (`claude-sonnet-5-5` by default), with at most 2,000 output tokens a call:

- The instructions run from about 10,400 characters (about 2,600 tokens) with an empty profile to about 34,000 (about 8,500 tokens) with every axis carrying a full quote and rationale.
- The recent window adds at most 16 messages of 2,000 characters, about 8,000 tokens.
- A typical turn is therefore about 3,000 to 6,000 input tokens and a few hundred output tokens. The worst case is about 16,500 input and 2,000 output tokens per call, twice if the first answer isn't valid structured output.
- At $3 and $15 per million input and output tokens, a typical turn costs about 2 cents and the worst case about 16 cents. Check Anthropic's current prices for the configured model.

One client at the chat limit makes 120 turns an hour: about $2.40 an hour typically, and at most about $19. Many clients or many IPv6 `/64` networks multiply that, because the limits are per client and the app has no global spending cap. An operator who enables an operator key should set a monthly spend limit on the Anthropic account, and may put a WAF or a global rate limit in front of `/api/explore/chat`. Without an operator key, the server pays for no AI at all.
