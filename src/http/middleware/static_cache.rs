use laravel::axum::http::header::CACHE_CONTROL;
use laravel::axum::http::{HeaderValue, StatusCode};
use laravel::http::{Middleware, Next, Request, Response};

/// Browser caching for files served from `public/`. Vite names each build file by its content, so a file under
/// `/build/assets/` never changes and browsers may keep it for a year. Other public files (photos, icons,
/// robots.txt) keep their names when they change, so browsers keep them for a day. A `Cache-Control` the
/// response already has wins, and pages, which have no file extension, are left alone.
pub struct StaticCache;

const IMMUTABLE: &str = "public, max-age=31536000, immutable";
const DAILY: &str = "public, max-age=86400";

impl Middleware for StaticCache {
    async fn handle(&self, request: Request, next: Next) -> laravel::Result<Response> {
        let policy = cache_policy(request.uri().path());
        let mut response = next.run(request).await;
        if let Some(policy) = policy
            && response.status() == StatusCode::OK
        {
            response
                .headers_mut()
                .entry(CACHE_CONTROL)
                .or_insert(HeaderValue::from_static(policy));
        }
        Ok(response)
    }
}

fn cache_policy(path: &str) -> Option<&'static str> {
    if path.starts_with("/build/assets/") {
        return Some(IMMUTABLE);
    }
    let file = path.rsplit('/').next()?;
    let extension = file.rsplit_once('.')?.1;
    matches!(extension, "webp" | "png" | "svg" | "ico" | "txt" | "woff2").then_some(DAILY)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hashed_build_files_are_immutable_and_other_files_daily() {
        assert_eq!(cache_policy("/build/assets/home-BTqN8oH7.js"), Some(IMMUTABLE));
        assert_eq!(cache_policy("/headshots/obama.webp"), Some(DAILY));
        assert_eq!(cache_policy("/robots.txt"), Some(DAILY));
        assert_eq!(cache_policy("/map"), None);
        assert_eq!(cache_policy("/glossary/social-democrat"), None);
        assert_eq!(cache_policy("/build/manifest.json"), None);
    }
}
