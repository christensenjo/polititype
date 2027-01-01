//! The site's public address, which canonical links, `og:url` and the page pictures' URLs start with.
//!
//! It is `APP_URL` without its trailing slash. When `APP_URL` is unset or names this machine (`localhost`, a
//! `.localhost` name, `127.0.0.1`, `0.0.0.0` or `[::1]`), it is the production site, [`PRODUCTION`], so a page
//! never tells crawlers that it lives on a developer's machine.

/// The production site.
pub const PRODUCTION: &str = "https://polititype.xyz";

/// The site's address for this `APP_URL`, without a trailing slash.
pub fn site_url(app_url: &str) -> String {
    let url = app_url.trim().trim_end_matches('/');
    let host = url
        .split_once("://")
        .map_or(url, |(_, rest)| rest)
        .split(['/', '?', '#'])
        .next()
        .unwrap_or_default();
    // The host without its port: `[::1]:8000` is `[::1]`, `localhost:8000` is `localhost`.
    let name = match host.strip_prefix('[') {
        Some(ipv6) => ipv6.split(']').next().unwrap_or_default(),
        None => host.split(':').next().unwrap_or_default(),
    }
    .to_ascii_lowercase();
    let local = name.is_empty()
        || name == "localhost"
        || name.ends_with(".localhost")
        || ["127.0.0.1", "0.0.0.0", "::1"].contains(&name.as_str());
    if local { PRODUCTION.to_owned() } else { url.to_owned() }
}

/// The absolute URL of `path`, such as `/map`, on the site.
pub fn url(path: &str) -> String {
    format!("{}{path}", site_url(&laravel::config().app.url))
}
