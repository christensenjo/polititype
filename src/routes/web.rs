use laravel::head::Head;
use laravel::prelude::*;

use crate::http::handlers::home::{self, PAGES};

pub fn routes(route: &mut Router) {
    route.get("/", home::root);
    // Every page is the same Inertia page, so a deep link or a refresh on any of them loads the app.
    for (path, title) in PAGES.into_iter().filter(|(path, _)| *path != "glossary") {
        route
            .get(&format!("/{path}"), home::show)
            .with_head(Head::new().title(title));
    }
    // The glossary list, and each entry's own page; unknown entries are not found.
    route
        .get("/glossary", home::glossary_list)
        .with_head(Head::new().title("Glossary"));
    route
        .get("/glossary/{slug}", home::glossary_entry)
        .with_head(Head::new().title("Glossary"));

    route.fallback(home::fallback);
}
