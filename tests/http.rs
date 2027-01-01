use app::domain::dataset::dataset;
use app::domain::glossary::glossary;
use laravel::testing::prelude::*;

const PAGES: [(&str, &str); 6] = [
    ("/map", "Map"),
    ("/explore", "Explore"),
    ("/compare", "Compare"),
    ("/glossary", "Glossary"),
    ("/electorate", "Electorate"),
    ("/method", "Method"),
];

#[laravel::test]
async fn the_map_page_renders_the_app_with_the_whole_dataset(app: Application) {
    let ds = dataset();
    let response = app.get("/map").await;
    response.assert_ok().assert_head().title("Map · Polititype");
    response
        .assert_inertia()
        .component("home")
        .has_count("dimensions", ds.dimensions.len())
        .has_count("entities", ds.entities.len())
        .equals("dimensions.0.key", "redist")
        .equals("entities.0.id", "left")
        .has("electorate.gallup.ideology")
        .has("electorate.dsa.members");
}

#[laravel::test]
async fn every_page_loads_the_app_from_a_deep_link(app: Application) {
    for (page, title) in PAGES {
        let response = app.get(page).await;
        response
            .assert_ok()
            .assert_head()
            .title(&format!("{title} · Polititype"));
        response.assert_inertia().component("home").has("entities");
    }
}

#[laravel::test]
async fn the_root_opens_the_map(app: Application) {
    app.get("/").await.assert_redirect_to("/map");
    app.get("/?seed=3").await.assert_redirect_to("/map?seed=3");
}

#[laravel::test]
async fn old_tab_links_open_their_page(app: Application) {
    app.get("/?tab=explore").await.assert_redirect_to("/explore");
    app.get("/?tab=method").await.assert_redirect_to("/method");
    app.get("/?seed=3&tab=compare&x=1")
        .await
        .assert_redirect_to("/compare?seed=3&x=1");
    app.get("/map?tab=glossary").await.assert_redirect_to("/glossary");
    app.get("/anything?tab=electorate")
        .await
        .assert_redirect_to("/electorate");
    // An unknown tab falls back to the map, as it always did.
    app.get("/?tab=nope").await.assert_redirect_to("/map?tab=nope");
    app.get("/map?tab=nope").await.assert_ok();
}

#[laravel::test]
async fn the_dataset_api_returns_the_same_payload(app: Application) {
    app.get("/api/dataset")
        .await
        .assert_ok()
        .assert_exact_json(serde_json::to_value(dataset().payload()).unwrap())
        .assert_json_count_at("entities", dataset().entities.len());
}

#[laravel::test]
async fn the_health_check_responds(app: Application) {
    app.get("/up").await.assert_ok();
}

#[laravel::test]
async fn unknown_pages_are_not_found(app: Application) {
    app.get("/nope").await.assert_status(404);
    app.get("/nope?tab=nope").await.assert_status(404);
    app.get("/map/extra").await.assert_status(404);
}

#[laravel::test]
async fn every_glossary_entry_has_its_own_page(app: Application) {
    for entry in glossary().entries() {
        let response = app.get(format!("/glossary/{}", entry.slug)).await;
        response
            .assert_ok()
            .assert_head()
            .title(&format!("{} · Glossary · Polititype", entry.label));
        // The browser draws its links from the same slugs the server routes.
        response
            .assert_inertia()
            .component("home")
            .has("entities")
            .equals(&format!("slugs.{}", entry.id), &entry.slug);
    }
    let response = app.get("/glossary/marco-rubio").await;
    response
        .assert_ok()
        .assert_head()
        .title("Marco Rubio · Glossary · Polititype");
    response
        .assert_inertia()
        .equals("slugs.rubio", "marco-rubio")
        .has_count("slugs", glossary().entries().len());
    app.get("/glossary/medicare-for-all").await.assert_ok();
    app.get("/glossary/gang-of-eight").await.assert_ok();
}

#[laravel::test]
async fn unknown_glossary_entries_are_not_found(app: Application) {
    app.get("/glossary/nope").await.assert_status(404);
    app.get("/glossary/Marco-Rubio").await.assert_status(404);
    // An id is not a slug.
    app.get("/glossary/rubio").await.assert_status(404);
    app.get("/glossary/marco-rubio/extra").await.assert_status(404);
}

#[laravel::test]
async fn old_glossary_term_links_open_the_entry_page(app: Application) {
    app.get("/glossary?term=rubio")
        .await
        .assert_redirect_to("/glossary/marco-rubio");
    app.get("/glossary?term=term-gang-of-eight")
        .await
        .assert_redirect_to("/glossary/gang-of-eight");
    // An unknown term keeps the list.
    app.get("/glossary?term=nope").await.assert_ok();
}

#[laravel::test]
async fn a_share_link_opens_the_result_it_holds(app: Application) {
    let response = app.get("/r/v1-NJ2VS48H35wF").await;
    response.assert_ok().assert_head().title("Shared result · Polititype");
    response
        .assert_inertia()
        .component("home")
        .has("entities")
        .missing("shared_error")
        .equals("shared_result.code", "v1-NJ2VS48H35wF")
        .equals("shared_result.name", None::<String>)
        .has_count("shared_result.stances", 10)
        .equals("shared_result.stances.redist.score", 2.0)
        .equals("shared_result.stances.ethno.score", -2.0)
        .equals("shared_result.placement.scored_axes", 10)
        .has_count("shared_result.placement.anchor_distances", dataset().anchors().count())
        .has_count("shared_result.placement.closest_ideologies", 5);
}

#[laravel::test]
async fn a_share_link_shows_a_cleaned_name(app: Application) {
    let response = app.get("/r/v1-NJ2VS48H35wF?name=%20Sam%00%0A%20Lee%20").await;
    response
        .assert_ok()
        .assert_head()
        .title("Sam Lee’s result · Polititype");
    response.assert_inertia().equals("shared_result.name", "Sam Lee");

    let long = app.get(format!("/r/v1-NJ2VS48H35wF?name={}", "a".repeat(60))).await;
    long.assert_inertia().equals("shared_result.name", "a".repeat(40));

    let blank = app.get("/r/v1-NJ2VS48H35wF?name=%20%09").await;
    blank.assert_ok().assert_head().title("Shared result · Polititype");
}

#[laravel::test]
async fn an_unreadable_share_link_opens_the_app_with_a_notice(app: Application) {
    for (path, error) in [
        ("/r/bad", "invalid"),
        ("/r/v1-AAAAAAAAAAAA", "invalid"),
        ("/r/v1-%C3%A9%00", "invalid"),
        ("/r/v9-AAAAAAAAAAAA", "unsupported_version"),
    ] {
        let response = app.get(path).await;
        response
            .assert_ok()
            .assert_head()
            .title("Shared result unavailable · Polititype");
        response
            .assert_inertia()
            .component("home")
            .has("entities")
            .missing("shared_result")
            .equals("shared_error", error);
    }
    app.get("/map")
        .await
        .assert_inertia()
        .missing("shared_result")
        .missing("shared_error");
}

#[laravel::test]
async fn a_compare_link_with_results_loads_and_names_them(app: Application) {
    const A: &str = "r:v1-NJ2VS48H35wF";
    const B: &str = "r:v1-N3vIO_3X____";
    for (query, title) in [
        (
            format!("a={A}&b={B}&bName=%20Sam%00%20Lee%20"),
            "Shared result and Sam Lee’s result · Compare · Polititype",
        ),
        (
            format!("a={A}&b={B}"),
            "Shared result (A) and Shared result (B) · Compare · Polititype",
        ),
        (
            format!("a=obama&b={}&bName={}", B.replace(':', "%3A"), "a".repeat(60)),
            &format!("Barack Obama and {}’s result · Compare · Polititype", "a".repeat(40)),
        ),
        // Entries alone keep the page's own title, as does a pair with a side that cannot be read.
        ("a=obama&b=neoliberal&aName=Sam".to_owned(), "Compare · Polititype"),
        (format!("a={A}&b=r:bad"), "Compare · Polititype"),
        (format!("a=r:v9-AAAAAAAAAAAA&b={B}"), "Compare · Polititype"),
        (format!("a=r:&b={B}"), "Compare · Polititype"),
        (format!("a={A}&b=nobody"), "Compare · Polititype"),
        (format!("a={A}"), "Compare · Polititype"),
    ] {
        let response = app.get(format!("/compare?{query}")).await;
        response.assert_ok().assert_head().title(title);
        response
            .assert_inertia()
            .component("home")
            .has("entities")
            .missing("shared_result")
            .missing("shared_error");
    }
}

#[laravel::test]
async fn explore_opens_from_a_compare_with_me_link(app: Application) {
    for query in ["with=v1-NJ2VS48H35wF&withName=Sam%20Lee", "with=bad", "with="] {
        let response = app.get(format!("/explore?{query}")).await;
        response.assert_ok().assert_head().title("Explore · Polititype");
        response.assert_inertia().component("home").has("entities");
    }
}
