use std::collections::BTreeMap;

use laravel::head::{self, Head};
use laravel::inertia;
use laravel::prelude::*;
use laravel::routing::Params;
use serde::Serialize;

use crate::ai::keys::operator_key_configured;
use crate::domain::dataset::{Payload, dataset};
use crate::domain::explore::{self, Placement, Stances};
use crate::domain::glossary::glossary;
use crate::domain::share::{self, ShareError};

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
    /// On a share link only: `shared_result`, or `shared_error` when its code cannot be read.
    #[serde(flatten)]
    shared: Option<Shared>,
}

#[derive(Serialize)]
enum Shared {
    #[serde(rename = "shared_result")]
    Result(Box<SharedResult>),
    #[serde(rename = "shared_error")]
    Error(ShareError),
}

/// Someone's result, read from a share link. It is never the visitor's own.
#[derive(Serialize)]
struct SharedResult {
    code: String,
    name: Option<String>,
    stances: Stances,
    placement: Placement,
}

#[laravel::query]
pub struct SharedQuery {
    name: Option<String>,
}

/// The pair a Compare link names: each side a dataset entry's id, or `r:{code}` for a result with an optional name.
#[laravel::query]
pub struct CompareQuery {
    a: Option<String>,
    b: Option<String>,
    #[serde(rename = "aName")]
    a_name: Option<String>,
    #[serde(rename = "bName")]
    b_name: Option<String>,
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
    if request.uri().path().trim_end_matches('/') == "/compare"
        && let Ok(query) = request.query::<CompareQuery>().await
        && let Some(title) = compared_results(&query)
    {
        head::merge(Head::new().title(format!("{title} · Compare")));
    }
    render(None)
}

/// The title of a comparison with a shared result in it. `None` when neither side is a result, or when a side is
/// missing or unreadable: the browser then shows a default entry there. Labels match `comparePair` in
/// `resources/js/lib/compare.ts`.
fn compared_results(query: &CompareQuery) -> Option<String> {
    let result = |id: &Option<String>| id.as_deref().is_some_and(|id| id.starts_with("r:"));
    if !result(&query.a) && !result(&query.b) {
        return None;
    }
    let label = |id: &Option<String>, name: &Option<String>| {
        let id = id.as_deref()?;
        match id.strip_prefix("r:") {
            Some(code) => share::decode(code)
                .ok()
                .map(|_| result_title(name.as_deref().and_then(share::clean_name).as_deref())),
            None => dataset().entity(id).map(|e| e.raw.label.clone()),
        }
    };
    let a = label(&query.a, &query.a_name)?;
    let b = label(&query.b, &query.b_name)?;
    Some(if a == b {
        format!("{a} (A) and {b} (B)")
    } else {
        format!("{a} and {b}")
    })
}

/// What a shared result is called, by the display name on its link.
fn result_title(name: Option<&str>) -> String {
    name.map_or_else(|| "Shared result".to_owned(), |n| format!("{n}’s result"))
}

/// One glossary entry's page, `/glossary/{slug}`: the same app, titled with the entry. Unknown slugs are not found.
pub async fn entry(Params(slug): Params<String>) -> Response {
    let Some(entry) = glossary().by_slug(&slug) else {
        return laravel::abort(404).into_response();
    };
    head::merge(Head::new().title(format!("{} · Glossary", entry.label)));
    render(None)
}

/// A share link, `/r/{code}`, with an optional `?name=`: the map with that result on it. A code that cannot be read
/// still renders the app, with a notice in place of the result.
pub async fn shared(Params(code): Params<String>, Query(query): Query<SharedQuery>) -> Response {
    let (title, shared) = match share::decode(&code) {
        Ok(stances) => {
            let name = query.name.as_deref().and_then(share::clean_name);
            let title = result_title(name.as_deref());
            let placement = explore::place(dataset(), &stances);
            let result = SharedResult {
                code,
                name,
                stances,
                placement,
            };
            (title, Shared::Result(Box::new(result)))
        }
        Err(error) => ("Shared result unavailable".to_owned(), Shared::Error(error)),
    };
    head::merge(Head::new().title(title));
    render(Some(shared))
}

fn render(shared: Option<Shared>) -> Response {
    inertia::render(
        "home",
        HomeProps {
            dataset: dataset().payload(),
            operator_key: operator_key_configured(),
            slugs: glossary().slugs(),
            shared,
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
