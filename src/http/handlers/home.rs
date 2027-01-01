use std::collections::BTreeMap;
use std::sync::LazyLock;

use laravel::axum::http::header::{CACHE_CONTROL, CONTENT_TYPE};
use laravel::head::{self, Head, ImageType, OgImage, OgType, TwitterCard, TwitterImage};
use laravel::inertia;
use laravel::prelude::*;
use laravel::routing::Params;
use serde::Serialize;
use tokio::sync::Semaphore;

use crate::ai::keys::operator_key_configured;
use crate::domain::dataset::Layer;
use crate::domain::dataset::{Payload, dataset};
use crate::domain::explore::{self, Placement, Stances};
use crate::domain::glossary::{Entry, glossary};
use crate::domain::share::{self, ShareError};
use crate::domain::share_image::{self, Card};
use crate::http::site;

/// A page of the app, at `/{path}`, and what its link previews say. `{anchors}`, `{axes}`, `{entries}` and
/// `{groups}` in the copy are the dataset's counts.
pub struct Page {
    pub path: &'static str,
    pub title: &'static str,
    /// The picture's heading.
    heading: &'static str,
    /// The page's description, for search results and link previews.
    description: &'static str,
}

/// The app's pages. Keep the paths and titles in step with `PAGES` in `resources/js/lib/pages.ts`.
pub const PAGES: [Page; 6] = [
    Page {
        path: "map",
        title: "Map",
        heading: "Political vocabulary on one map",
        description: "{anchors} ideologies and descriptor terms placed by their stances on {axes} axes, with US \
            officeholders, commentators, historical figures, policies and Pew’s electorate groups on the same map.",
    },
    Page {
        path: "explore",
        title: "Explore",
        heading: "Find yourself on the map",
        description: "Talk through the political questions you care about and see roughly where your views land \
            among the ideologies, figures and voter groups on the map.",
    },
    Page {
        path: "compare",
        title: "Compare",
        heading: "Compare any two entries",
        description: "Put two ideologies, figures, policies or electorate groups side by side and see where they \
            agree and differ on each of {axes} stance axes.",
    },
    Page {
        path: "glossary",
        title: "Glossary",
        heading: "A glossary of American political terms",
        description: "Plain definitions of {entries} ideologies, descriptor terms, people, policies, electorate \
            groups and other political vocabulary.",
    },
    Page {
        path: "electorate",
        title: "Electorate",
        heading: "Where American voters actually sit",
        description: "Pew Research Center’s 2026 political typology: {groups} groups of American adults, their \
            shares and their places on the map, beside Gallup’s figures on how Americans label themselves.",
    },
    Page {
        path: "method",
        title: "Method",
        heading: "How the map is built",
        description: "How {anchors} ideologies and descriptor terms are scored on {axes} stance axes, how the \
            distance between two entries is measured, and how UMAP, t-SNE and classical MDS draw the map.",
    },
];

/// The site as a whole: the default link preview, and `/og/default.png`.
pub const SITE: Page = Page {
    path: "",
    title: "Polititype",
    heading: "An interactive map of American political vocabulary",
    description: "{anchors} ideologies and descriptor terms scored on {axes} stance axes, with US officeholders, \
        commentators, policies and Pew’s electorate groups on the same map.",
};

impl Page {
    pub fn description(&self) -> String {
        counts(self.description)
    }

    /// The picture's URL on the site.
    pub fn image(&self) -> String {
        site::url(&format!(
            "/og/{}.png",
            if self.path.is_empty() { "default" } else { self.path }
        ))
    }

    /// What the picture shows, for people who cannot see it.
    pub fn image_alt(&self) -> String {
        format!(
            "The Polititype logo and the words “{}”, beside a map of ideologies.",
            self.heading
        )
    }

    /// The picture, with `host` in its footer.
    fn card(&self, host: &str) -> Vec<u8> {
        let description = self.description();
        let figure = counts("{axes} stance axes");
        share_image::render_card(&Card {
            tag: if self.path.is_empty() {
                "Political vocabulary, mapped"
            } else {
                self.title
            },
            heading: self.heading,
            text: &description,
            footer: host,
            figure: Some(&figure),
            entity: None,
        })
    }
}

/// The copy with the dataset's counts filled in.
fn counts(copy: &str) -> String {
    let ds = dataset();
    let groups = ds.entities.iter().filter(|e| e.raw.layer == Layer::Group).count();
    copy.replace("{anchors}", &ds.anchors().count().to_string())
        .replace("{axes}", &ds.dimensions.len().to_string())
        .replace("{entries}", &glossary().entries().len().to_string())
        .replace("{groups}", &groups.to_string())
}

/// The site's host, as the pictures' footers name it.
fn site_host() -> String {
    let url = site::url("");
    url.split_once("://").map_or(url.clone(), |(_, host)| host.to_owned())
}

/// A page's canonical link, `og:url`, description and picture. `og:title` and the Twitter tags follow from these
/// and the title.
fn page_head(path: &str, description: &str, image: String, alt: &str) -> Head {
    let url = site::url(path);
    Head::new()
        .description(description)
        .canonical_url(&url)
        .meta("og:url", url)
        .og_image(
            OgImage::new(image)
                .mime(ImageType::Png)
                .size(share_image::WIDTH, share_image::HEIGHT)
                .alt(alt),
        )
}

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
    let path = request.uri().path().trim_matches('/');
    if let Some(page) = PAGES.iter().find(|p| p.path == path) {
        head::merge(page_head(
            &format!("/{path}"),
            &page.description(),
            page.image(),
            &page.image_alt(),
        ));
    }
    if path == "compare"
        && let Ok(query) = request.query::<CompareQuery>().await
        && let Some(title) = compared_results(&query)
    {
        head::merge(Head::new().title(format!("{title} · Compare")));
    }
    let selects = request
        .uri()
        .query()
        .is_some_and(|q| q.split('&').any(|p| p.starts_with("select=")));
    render(None, page_chunks(path, selects))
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
    let alt = format!(
        "Polititype’s glossary card for {}, beside the map of ideologies.",
        entry.label
    );
    let head = page_head(
        &format!("/glossary/{}", entry.slug),
        &summary_description(&entry.summary),
        site::url(&format!("/og/glossary/{}.png", entry.slug)),
        &alt,
    );
    head::merge(head.title(format!("{} · Glossary", entry.label)));
    render(None, &[GLOSSARY])
}

/// A glossary entry's summary as a description: whole when it is short, else its first sentence, else cut after a
/// word with an ellipsis. Search results show about 160 characters.
fn summary_description(summary: &str) -> String {
    const MAX: usize = 160;
    let summary = summary.trim();
    if summary.chars().count() <= MAX {
        return summary.to_owned();
    }
    if let Some((first, _)) = summary.split_once(". ")
        && (60..MAX).contains(&first.chars().count())
    {
        return format!("{first}.");
    }
    let cut: String = summary.chars().take(MAX - 1).collect();
    let cut = cut.rsplit_once(' ').map_or(cut.as_str(), |(words, _)| words);
    format!("{}…", cut.trim_end_matches([',', ';', ':', '.', ' ']))
}

/// A share link, `/r/{code}`, with an optional `?name=`: the map with that result on it, and its image and closest
/// ideologies for link previews. A code that cannot be read still renders the app, with a notice in place of the result.
pub async fn shared(Params(code): Params<String>, Query(query): Query<SharedQuery>) -> laravel::Result<Response> {
    // The canonical link keeps the name, which changes the title and the picture.
    let name = query.name.as_deref().and_then(share::clean_name);
    let mut params = vec![("code", code.as_str())];
    params.extend(name.as_deref().map(|n| ("name", n)));
    let here = laravel::url::route(self::shared, params)?;
    let url = public_route(&here);
    let (head, shared) = match share::decode(&code) {
        Ok(stances) => {
            let placement = explore::place(dataset(), &stances);
            let head = preview(&code, name.as_deref(), &placement)?.title(share::shared_title(name.as_deref()));
            let result = SharedResult {
                code,
                name,
                stances,
                placement,
            };
            (head, Shared::Result(Box::new(result)))
        }
        Err(error) => (Head::new().title("Shared result unavailable"), Shared::Error(error)),
    };
    head::merge(head.canonical_url(&url).meta("og:url", url));
    Ok(render(Some(shared), &[MAP, SHARED]))
}

/// Keep the router's encoded path and query, but publish both links on the canonical host.
fn public_route(route: &str) -> String {
    site::url(route.strip_prefix(&laravel::url::to("/")).unwrap_or(route))
}

/// The Open Graph and Twitter tags for a share link.
fn preview(code: &str, name: Option<&str>, placement: &Placement) -> laravel::Result<Head> {
    let title = name.map_or_else(
        || "Shared Polititype result".to_owned(),
        |n| format!("{n}’s Polititype result"),
    );
    let description = format!("Closest ideologies: {}.", explore::closest_text(placement));
    let mut params = vec![("code", code)];
    params.extend(name.map(|n| ("name", n)));
    let image = public_route(&laravel::url::route(shared_image, params)?);
    let alt = format!(
        "{} placed on Polititype’s map of ideologies, beside its closest ideologies.",
        share::shared_title(name)
    );
    Ok(Head::new()
        .description(&description)
        .og_type(OgType::Website)
        .og_title(&title)
        .og_description(&description)
        .og_image(
            OgImage::new(&image)
                .mime(ImageType::Png)
                .size(share_image::WIDTH, share_image::HEIGHT)
                .alt(&alt),
        )
        .twitter_card(TwitterCard::SummaryLargeImage)
        .twitter_title(title)
        .twitter_description(description)
        .twitter_image(TwitterImage::new(image).alt(alt)))
}

/// A shared result's picture, `/r/{code}/og.png`, with the same optional `?name=`. A code that cannot be read is not
/// found.
pub async fn shared_image(Params(code): Params<String>, Query(query): Query<SharedQuery>) -> laravel::Result<Response> {
    let Ok(stances) = share::decode(&code) else {
        return Ok(laravel::abort(404).into_response());
    };
    let name = query.name.as_deref().and_then(share::clean_name);
    png(move || share_image::render(name.as_deref(), &explore::place(dataset(), &stances))).await
}

/// The site's or a page's picture, `/og/default.png` or `/og/{page}.png`. Any other name is not found.
pub async fn page_image(Params(file): Params<String>) -> laravel::Result<Response> {
    let page = match file.strip_suffix(".png") {
        Some("default") => Some(&SITE),
        Some(name) => PAGES.iter().find(|p| p.path == name),
        None => None,
    };
    let Some(page) = page else {
        return Ok(laravel::abort(404).into_response());
    };
    let host = site_host();
    png(move || page.card(&host)).await
}

/// A glossary entry's picture, `/og/glossary/{slug}.png`. An unknown slug is not found.
pub async fn entry_image(Params(file): Params<String>) -> laravel::Result<Response> {
    let Some(entry) = file.strip_suffix(".png").and_then(|slug| glossary().by_slug(slug)) else {
        return Ok(laravel::abort(404).into_response());
    };
    let host = site_host();
    png(move || entry_card(entry, &host)).await
}

/// A glossary entry's card: its kind, label and summary, with the entry marked on the map when it has a place there,
/// and `host` in its footer.
fn entry_card(entry: &Entry, host: &str) -> Vec<u8> {
    let entity = dataset().entity(&entry.id);
    let kind = entity.map_or("Political term", |e| match e.raw.layer {
        Layer::Ideology => "Ideology / movement",
        Layer::Descriptor => "Descriptor term",
        Layer::UsOfficeholder => "US officeholder",
        Layer::UsCommentator => "US commentator / thinker",
        Layer::UsHistorical => "US historical figure",
        Layer::International => "International figure",
        Layer::Policy => "Policy",
        Layer::Group => "Electorate group (Pew)",
    });
    let axes = dataset().dimensions.len();
    let figure = entity.map(|e| {
        let scored = e.vals.iter().filter(|v| v.is_some()).count();
        format!("{scored} of {axes} axes")
    });
    share_image::render_card(&Card {
        tag: &format!("Glossary · {kind}"),
        heading: &entry.label,
        text: &entry.summary,
        footer: host,
        figure: figure.as_deref(),
        entity,
    })
}

/// A picture, drawn off the async threads: rendering is tens of milliseconds of pure computation. Every picture
/// route shares one line of at most one render per CPU, so a flood from many addresses waits in line instead of
/// starving every other request. `draw` runs outside the request, so it cannot read the configuration.
async fn png(draw: impl FnOnce() -> Vec<u8> + Send + 'static) -> laravel::Result<Response> {
    static RENDERS: LazyLock<Semaphore> =
        LazyLock::new(|| Semaphore::new(std::thread::available_parallelism().map_or(2, |n| n.get())));
    let _permit = RENDERS.acquire().await?;
    let png = tokio::task::spawn_blocking(draw).await?;
    // The same address always draws the same picture until the dataset changes with a deploy, so shared caches
    // and crawlers may keep it for a day.
    let headers = [(CONTENT_TYPE, "image/png"), (CACHE_CONTROL, "public, max-age=86400")];
    Ok((headers, png).into_response())
}

// The app's lazily loaded chunks, by source path in the Vite manifest. Keep in step with the loaders in
// resources/js/lib/pageChunks.ts.
const MAP: &str = "resources/js/components/MapView.tsx";
const PROFILE: &str = "resources/js/components/Profile.tsx";
const EXPLORE: &str = "resources/js/components/Explore.tsx";
const GLOSSARY: &str = "resources/js/components/Glossary.tsx";
const VIEWS: &str = "resources/js/components/Views.tsx";
const SHARED: &str = "resources/js/components/SharedResult.tsx";

/// The chunks a page draws first, which its HTML loads with the app instead of after it: the map, the selection's
/// profile when the link names one, and the page's own components.
fn page_chunks(path: &str, selects: bool) -> &'static [&'static str] {
    match path {
        "map" if selects => &[MAP, PROFILE],
        "map" => &[MAP],
        "explore" => &[MAP, EXPLORE],
        "glossary" => &[GLOSSARY],
        _ => &[VIEWS],
    }
}

fn render(shared: Option<Shared>, chunks: &[&str]) -> Response {
    inertia::render(
        "home",
        HomeProps {
            dataset: dataset().payload(),
            operator_key: operator_key_configured(),
            slugs: glossary().slugs(),
            shared,
        },
    )
    .with_view_data("chunks", chunks)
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
            Some(tab) => page = PAGES.iter().map(|p| p.path).find(|p| *p == tab).or(page),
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
