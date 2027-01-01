use std::collections::HashSet;

use app::domain::dataset::dataset;
use app::domain::glossary::glossary;
use laravel::testing::prelude::*;
use resvg::tiny_skia::Pixmap;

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
async fn a_share_link_describes_itself_to_link_previews(app: Application) {
    let host = |path: &str| app.get(path).header("Host", "maps.example");
    let html = host("/r/v1-NJ2VS48H35wF?name=Sam%20%26%20Lee").await.text();
    let image = "http://maps.example/r/v1-NJ2VS48H35wF/og.png?name=Sam+%26+Lee";
    let description = "Closest ideologies: Environmentalist / Green (72%), Social democrat (68%) and Left (67%).";
    for (key, content) in [
        ("og:type", "website"),
        ("og:title", "Sam &amp; Lee’s Polititype result"),
        ("og:description", description),
        ("og:image", image),
        ("og:image:width", "1200"),
        ("og:image:height", "630"),
        ("twitter:card", "summary_large_image"),
        ("twitter:title", "Sam &amp; Lee’s Polititype result"),
        ("twitter:description", description),
        ("twitter:image", image),
    ] {
        assert!(
            html.contains(&format!(r#"="{key}" content="{content}">"#)),
            "{key} is not {content}"
        );
    }

    let html = host("/r/v1-NJ2VS48H35wF").await.text();
    assert!(html.contains(r#"="og:title" content="Shared Polititype result">"#));
    assert!(html.contains(r#"="og:image" content="http://maps.example/r/v1-NJ2VS48H35wF/og.png">"#));
    assert!(!app.get("/r/bad").await.text().contains("og:image"));
}

#[laravel::test]
async fn a_share_image_is_a_cacheable_png_of_the_result(app: Application) {
    let response = app.get("/r/v1-NJ2VS48H35wF/og.png").await;
    response
        .assert_ok()
        .assert_header("content-type", "image/png")
        .assert_header("cache-control", "public, max-age=86400")
        // A shared cache would hand one visitor's session to the next.
        .assert_header_missing("set-cookie");
    let png = response.bytes().to_vec();
    let image = Pixmap::decode_png(&png).expect("a PNG");
    assert_eq!((image.width(), image.height()), (1200, 630));
    let colors: HashSet<_> = image.pixels().iter().map(|p| (p.red(), p.green(), p.blue())).collect();
    assert!(colors.len() > 100, "only {} colors drawn", colors.len());

    let bytes = async |path: &str| app.get(path).await.assert_ok().bytes().to_vec();
    assert_eq!(png, bytes("/r/v1-NJ2VS48H35wF/og.png").await);
    assert_eq!(png, bytes("/r/v1-NJ2VS48H35wF/og.png?name=%20%09").await);
    assert_ne!(png, bytes("/r/v1-NJ2VS48H35wF/og.png?name=Sam").await);
    // The page's tags write a space as "+", the browser's download as "%20".
    assert_eq!(
        bytes("/r/v1-NJ2VS48H35wF/og.png?name=Sam+Lee").await,
        bytes("/r/v1-NJ2VS48H35wF/og.png?name=Sam%20Lee").await
    );
    assert_ne!(png, bytes("/r/v1-AAAAAAAAAAAB/og.png").await);
}

#[laravel::test]
async fn a_share_image_survives_any_name(app: Application) {
    let plain = app.get("/r/v1-NJ2VS48H35wF/og.png").await.bytes().to_vec();
    let named = async |name: &str| {
        let path = format!("/r/v1-NJ2VS48H35wF/og.png?name={name}");
        app.get(path).await.assert_ok().bytes().to_vec()
    };
    // Markup is text, and one long word is cut to fit.
    assert_ne!(named("%3C/text%3E%26amp;%22").await, plain);
    assert_ne!(named(&"W".repeat(40)).await, plain);
    // Names the bundled fonts cannot draw, or XML cannot hold, leave the image unnamed: 李小龙, U+FFFE.
    assert_eq!(named("%E6%9D%8E%E5%B0%8F%E9%BE%99").await, plain);
    assert_eq!(named("%EF%BF%BEx").await, plain);
}

#[laravel::test]
async fn an_unreadable_share_image_is_not_found(app: Application) {
    for code in ["bad", "v1-AAAAAAAAAAAA", "v9-AAAAAAAAAAAA"] {
        app.get(format!("/r/{code}/og.png")).await.assert_status(404);
    }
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
async fn share_images_are_rate_limited_per_client(app: Application) {
    // An unreadable code is cheap, but it still counts.
    for _ in 0..30 {
        app.get("/r/bad/og.png").await.assert_status(404);
    }
    app.get("/r/v1-NJ2VS48H35wF/og.png").await.assert_status(429);
    app.get("/r/v1-NJ2VS48H35wF/og.png")
        .with_ip([203, 0, 113, 20])
        .await
        .assert_ok();
}

fn app_behind_a_proxy() -> Application {
    app::testing::configure()
        .with_env("TRUSTED_PROXIES", "10.0.0.0/8")
        .create()
}

/// Behind the configured proxy, each visitor is counted by the address the proxy reports. A visitor cannot pick
/// their own: the kernel reads the nearest address the proxy did not add, and drops forwarded headers from
/// anyone else.
#[laravel::test(app = app_behind_a_proxy)]
async fn behind_a_trusted_proxy_each_visitor_has_their_own_limit(app: Application) {
    let proxy = [10, 0, 0, 5];
    let through_proxy = |forwarded: String| {
        app.get("/r/bad/og.png")
            .with_ip(proxy)
            .header("x-forwarded-for", forwarded)
    };

    // The visitor makes up a new address each time; the proxy appends the real one.
    for i in 0..30 {
        through_proxy(format!("192.0.2.{i}, 203.0.113.1"))
            .await
            .assert_status(404);
    }
    through_proxy("192.0.2.99, 203.0.113.1".into()).await.assert_status(429);
    // Another visitor through the same proxy has their own count.
    through_proxy("203.0.113.2".into()).await.assert_status(404);

    // A client that is not the proxy cannot claim an address at all.
    let direct = [198, 51, 100, 7];
    for i in 0..30 {
        app.get("/r/bad/og.png")
            .with_ip(direct)
            .header("x-forwarded-for", format!("203.0.113.{}", 100 + i))
            .await
            .assert_status(404);
    }
    app.get("/r/bad/og.png")
        .with_ip(direct)
        .header("x-forwarded-for", "203.0.113.250")
        .await
        .assert_status(429);
}

/// Without TRUSTED_PROXIES, forwarded headers are ignored: each connecting address is one client.
#[laravel::test]
async fn without_trusted_proxies_forwarded_addresses_are_ignored(app: Application) {
    for i in 0..30 {
        app.get("/r/bad/og.png")
            .with_ip([10, 0, 0, 5])
            .header("x-forwarded-for", format!("203.0.113.{i}"))
            .await
            .assert_status(404);
    }
    app.get("/r/bad/og.png")
        .with_ip([10, 0, 0, 5])
        .header("x-forwarded-for", "203.0.113.200")
        .await
        .assert_status(429);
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
