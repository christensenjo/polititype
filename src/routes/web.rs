use laravel::head::Head;
use laravel::http::middleware::Throttle;
use laravel::prelude::*;

use crate::http::handlers::home::{self, PAGES};

pub fn routes(route: &mut Router) {
    route.get("/", home::root);
    // Every page is the same Inertia page, so a deep link or a refresh on any of them loads the app.
    for (path, title) in PAGES {
        route
            .get(&format!("/{path}"), home::show)
            .with_head(Head::new().title(title));
    }
    route.get("/glossary/{slug}", home::entry);
    route.get("/r/{code}", home::shared);

    route.fallback(home::fallback);
}

/// Routes outside the `web` group: with no session, their responses carry no cookie and shared caches may keep them.
pub fn public(route: &mut Router) {
    // Each picture costs tens of milliseconds of CPU. Link-preview crawlers fetch one or two per link, and
    // caches keep them, so a client asking for more than this is drawing pictures for their own sake.
    route
        .get("/r/{code}/og.png", home::shared_image)
        .middleware(Throttle::per_minute(30).bucket("share-image"));
}
