use laravel::http::middleware::{LimitBody, Throttle, Timeout};
use laravel::prelude::*;
use laravel::time::ToSpan;

use crate::ai::agents::TIMEOUT_SECS;
use crate::domain::explore::MAX_BODY_BYTES;
use crate::http::handlers::{dataset, explore};
use crate::http::middleware::TakeProviderKey;

/// The chat route's own timeout: a little past the agent's, so the agent's timeout is the one that fires.
const CHAT_ROUTE_TIMEOUT_SECS: i64 = TIMEOUT_SECS + 5;

pub fn routes(route: &mut Router) {
    route.get("/dataset", dataset::show);

    route
        .prefix("/explore")
        .middleware(LimitBody::bytes(MAX_BODY_BYTES))
        .middleware(TakeProviderKey)
        .group(|route| {
            route.get("/status", explore::status);
            // Placement is cheap and needs no key, but the browser calls it on every slider change.
            route
                .post("/place", explore::place)
                .middleware(Throttle::per_minute(120).bucket("explore-place"));
            // The route's timeout outlasts the agent's own, so a slow provider ends as a plain
            // `provider_unavailable` rather than the framework's bare 503.
            route
                .post("/chat", explore::chat)
                .middleware(Throttle::per(20, 10.minutes()).bucket("explore-chat"))
                .middleware(Timeout::after(CHAT_ROUTE_TIMEOUT_SECS.seconds()));
            route
                .post("/verify-key", explore::verify_key)
                .middleware(Throttle::per(10, 10.minutes()).bucket("explore-verify-key"));
        });
}
