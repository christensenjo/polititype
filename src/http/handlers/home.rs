use laravel::inertia;
use laravel::prelude::*;
use serde::Serialize;

use crate::ai::keys::operator_key_configured;
use crate::domain::dataset::{Payload, dataset};
use crate::domain::glossary::{Lookup, glossary};

/// The app's pages, each at `/{page}`, with their titles. Keep in step with `PAGES` in `resources/js/lib/pages.ts`.
pub const PAGES: [(&str, &str); 6] = [
    ("map", "Map"),
    ("explore", "Explore"),
    ("compare", "Compare"),
    ("glossary", "Glossary"),
    ("electorate", "Electorate"),
    ("method", "Method"),
];

#[derive(Serialize)]
struct HomeProps {
    #[serde(flatten)]
    dataset: Payload<'static>,
    /// Whether the operator configured an AI key, so visitors can chat without their own. The key itself
    /// never leaves the server.
    operator_key: bool,
}

/// Every page renders the whole app; the browser receives the full dataset, runs the projections itself and
/// shows the page its URL names.
pub async fn show(request: Request) -> Response {
    if let Some(to) = legacy_tab(&request) {
        return Redirect::to(to).into_response();
    }
    inertia::render(
        "home",
        HomeProps {
            dataset: dataset().payload(),
            operator_key: operator_key_configured(),
        },
    )
    .into_response()
}

/// The glossary's list. An old `/glossary?term=…` link opens that entry's own page.
pub async fn glossary_list(request: Request) -> Response {
    let term = request
        .uri()
        .query()
        .and_then(|q| q.split('&').find_map(|pair| pair.strip_prefix("term=")))
        .and_then(|key| glossary().lookup(key));
    match term {
        Some(Lookup::Page(slug) | Lookup::Moved(slug)) => Redirect::to(format!("/glossary/{slug}")).into_response(),
        None => show(request).await,
    }
}

/// One glossary entry's page. An entry's id leads to its page; anything else is not found.
pub async fn glossary_entry(request: Request) -> Response {
    let key = request
        .current_route()
        .and_then(|route| route.param("slug"))
        .unwrap_or_default();
    match glossary().lookup(key) {
        Some(Lookup::Page(_)) => show(request).await,
        Some(Lookup::Moved(slug)) => Redirect::to(format!("/glossary/{slug}")).into_response(),
        None => laravel::abort(404).into_response(),
    }
}

/// `/` opens the map. An old `/?tab=explore` link opens that page instead.
pub async fn root(request: Request) -> Redirect {
    Redirect::to(legacy_tab(&request).unwrap_or_else(|| with_query("/map", request.uri().query().unwrap_or(""))))
}

/// Unknown paths are not found, unless they carry an old `?tab=` link, which goes to that page.
pub async fn fallback(request: Request) -> Response {
    match legacy_tab(&request) {
        Some(to) => Redirect::to(to).into_response(),
        None => laravel::abort(404).into_response(),
    }
}

/// Pages used to be `?tab=` on one URL. Where such a link points now, with its other query parameters kept:
/// `/?tab=compare&seed=3` is `/compare?seed=3`.
fn legacy_tab(request: &Request) -> Option<String> {
    let query = request.uri().query()?;
    let mut page = None;
    let mut rest = Vec::new();
    for pair in query.split('&').filter(|p| !p.is_empty()) {
        match pair.strip_prefix("tab=") {
            Some(tab) => page = PAGES.iter().map(|(path, _)| path).find(|p| **p == tab).or(page),
            None => rest.push(pair),
        }
    }
    Some(with_query(&format!("/{}", page?), &rest.join("&")))
}

fn with_query(path: &str, query: &str) -> String {
    if query.is_empty() {
        path.to_owned()
    } else {
        format!("{path}?{query}")
    }
}
