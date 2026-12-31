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
    let entries = glossary().entries();
    // Every entry on the map and every glossary-only term.
    let terms: serde_json::Value = serde_json::from_str(include_str!("../data/vocabulary.json")).unwrap();
    assert_eq!(
        entries.len(),
        dataset().entities.len() + terms["terms"].as_array().unwrap().len()
    );
    for e in entries {
        let response = app.get(format!("/glossary/{}", e.slug)).await;
        response.assert_ok().assert_head().title("Glossary · Polititype");
        response.assert_inertia().component("home").has("entities");
    }
    app.get("/glossary/marco-rubio").await.assert_ok();
    app.get("/glossary/the-squad").await.assert_ok();
}

#[laravel::test]
async fn old_glossary_links_open_the_entry_page(app: Application) {
    // An entry's id, in the path or as an old ?term= link, leads to its page.
    app.get("/glossary/rubio")
        .await
        .assert_redirect_to("/glossary/marco-rubio");
    app.get("/glossary?term=rubio")
        .await
        .assert_redirect_to("/glossary/marco-rubio");
    app.get("/glossary?term=term-squad")
        .await
        .assert_redirect_to("/glossary/the-squad");
    app.get("/glossary?term=marco-rubio")
        .await
        .assert_redirect_to("/glossary/marco-rubio");
    // An unknown term leaves the list as it is.
    app.get("/glossary?term=nope").await.assert_ok();
}

#[laravel::test]
async fn unknown_glossary_entries_are_not_found(app: Application) {
    app.get("/glossary/nope").await.assert_status(404);
    app.get("/glossary/Marco-Rubio").await.assert_status(404);
    app.get("/glossary/marco-rubio/extra").await.assert_status(404);
}
