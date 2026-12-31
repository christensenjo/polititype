use std::collections::BTreeMap;

use laravel::head::{self, Head};
use laravel::inertia;
use laravel::prelude::*;
use laravel::routing::Params;
use serde::Serialize;

use crate::ai::keys::operator_key_configured;
use crate::domain::dataset::{Payload, dataset};
use crate::domain::glossary::glossary;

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
    /// Every glossary entry's id and its page's slug, `/glossary/{slug}`.
    slugs: BTreeMap<&'static str, &'static str>,
}

/// Every page renders the whole app; the browser receives the full dataset, runs the projections itself and
/// shows the page its URL names.
pub async fn show(request: Request) -> Response {
    if let Some(to) = legacy_tab(&request)
        .or_else(|| legacy_term(&request))
        .or_else(|| hidden_selection(&request))
    {
        return Redirect::to(to).into_response();
    }
    render()
}

/// One glossary entry's page, `/glossary/{slug}`: the same app, titled with the entry. Unknown slugs are not found.
pub async fn entry(Params(slug): Params<String>) -> Response {
    let Some(entry) = glossary().by_slug(&slug) else {
        return laravel::abort(404).into_response();
    };
    head::merge(Head::new().title(format!("{} · Glossary", entry.label)));
    render()
}

fn render() -> Response {
    inertia::render(
        "home",
        HomeProps {
            dataset: dataset().payload(),
            operator_key: operator_key_configured(),
            slugs: glossary().slugs(),
        },
    )
    .into_response()
}

/// An old map link to a person who is not on the map opens their glossary page instead.
fn hidden_selection(request: &Request) -> Option<String> {
    if request.uri().path().trim_end_matches('/') != "/map" {
        return None;
    }
    let id = request
        .uri()
        .query()?
        .split('&')
        .find_map(|p| p.strip_prefix("select="))?;
    if !dataset().entity(id)?.hidden_from_map() {
        return None;
    }
    Some(format!("/glossary/{}", glossary().slug_of(id)?))
}

/// Glossary links used to be `/glossary?term={id}`. Such a link now opens the entry's own page.
fn legacy_term(request: &Request) -> Option<String> {
    if request.uri().path().trim_end_matches('/') != "/glossary" {
        return None;
    }
    let id = request
        .uri()
        .query()?
        .split('&')
        .find_map(|p| p.strip_prefix("term="))?;
    Some(format!("/glossary/{}", glossary().slug_of(id)?))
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
