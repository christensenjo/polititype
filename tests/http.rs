use app::domain::dataset::dataset;
use laravel::testing::prelude::*;

#[laravel::test]
async fn the_home_page_renders_the_map_with_the_whole_dataset(app: Application) {
    let ds = dataset();
    let response = app.get("/").await;
    response.assert_ok().assert_head().title("Polititype");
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
}
