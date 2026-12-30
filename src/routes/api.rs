use laravel::http::middleware::{LimitBody, Throttle};
use laravel::prelude::*;
use laravel::time::ToSpan;

use crate::domain::explore::MAX_BODY_BYTES;
use crate::http::handlers::{dataset, explore};

pub fn routes(route: &mut Router) {
    route.get("/dataset", dataset::show);

    route
        .prefix("/explore")
        .middleware(LimitBody::bytes(MAX_BODY_BYTES))
        .group(|route| {
            route.get("/status", explore::status);
            route.post("/place", explore::place);
            route
                .post("/chat", explore::chat)
                .middleware(Throttle::per(20, 10.minutes()).bucket("explore-chat"));
        });
}
