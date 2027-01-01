use laravel::config::Section;
use laravel::foundation::ApplicationBuilder;
use laravel::head::{Head, Icon, ImageType, Media, OgImage, OgType, TwitterCard};
use laravel::prelude::*;
use laravel::rate_limit::TooManyAttempts;
use laravel::{Application, inertia};
use serde_json::json;
use tower_http::compression::{CompressionLayer, CompressionLevel};

use crate::domain::share_image;
use crate::http::handlers::home::SITE;
use crate::http::middleware::{HandleInertiaRequests, SecurityPolicy, StaticCache};
use crate::http::site::site_url;
use crate::routes;

/// The reverse proxies allowed to report the client's address.
#[derive(Clone, Section)]
pub struct Proxies {
    /// Comma-separated addresses or networks, such as `10.0.0.0/8`, or `*` for whatever proxy calls the app.
    /// Empty trusts none: forwarded headers are dropped and each client is counted by the connecting address.
    #[env("TRUSTED_PROXIES", separator = ",")]
    pub trusted: Vec<String>,
}

pub fn configure() -> ApplicationBuilder {
    Application::configure()
        .with_routing(|routing, _| {
            routing
                .web(routes::web::routes)
                .routes(routes::web::public)
                .api(routes::api::routes)
                .health("/up");
        })
        .with_middleware(|middleware, config| {
            // Global middleware also wraps the files in public/. Quality 5 keeps Brotli fast enough for pages,
            // which are rendered per request, while still shrinking the app's scripts by about three quarters.
            middleware.prepend(laravel::http::layer(
                CompressionLayer::new().quality(CompressionLevel::Precise(5)),
            ));
            middleware.append(StaticCache);
            // Rate limits count each client by IP. Behind a reverse proxy every request comes from the proxy, so
            // the client's address must come from X-Forwarded-For, which only the configured proxies may set.
            let proxies = &config.section::<Proxies>().trusted;
            if !proxies.is_empty()
                && let Err(error) = middleware.try_trust_proxies(proxies)
            {
                tracing::warn!("TRUSTED_PROXIES ignored, trusting no proxies: {error}");
            }
            middleware.web(|web| {
                web.prepend(SecurityPolicy);
                web.append(inertia::middleware(HandleInertiaRequests));
            });
        })
        .with_errors(|errors, _| {
            errors.render(|error: &TooManyAttempts, _, status| {
                let minutes = error.retry_after().as_secs().div_ceil(60).max(1);
                let message = format!(
                    "You've sent a lot of messages in a short time. Please wait about {minutes} minute{} and try again.",
                    if minutes == 1 { "" } else { "s" }
                );
                Some((status, Json(json!({ "message": message, "retry_after": error.retry_after().as_secs() }))).into_response())
            });
        })
        .with_head(|head, config| {
            // Every page's preview tags. Pages replace the description and picture with their own, and add their
            // canonical link and `og:url`; `og:title` and the Twitter tags follow from the title and these.
            let site = SITE.description();
            let image = format!("{}/og/default.png", site_url(&config.app.url));
            head.defaults(
                Head::new()
                    .title("Polititype")
                    .description(&site)
                    .og_type(OgType::Website)
                    .og_site_name(&config.app.name)
                    .og_image(
                        OgImage::new(image)
                            .mime(ImageType::Png)
                            .size(share_image::WIDTH, share_image::HEIGHT)
                            .alt(SITE.image_alt()),
                    )
                    .twitter_card(TwitterCard::SummaryLargeImage)
                    .theme_color_for(Media::Light, "#fafbfc")
                    .theme_color_for(Media::Dark, "#1a1d22")
                    .icon(Icon::new("/favicon.svg").mime(ImageType::Svg))
                    .icon(Icon::new("/favicon-32.png").mime(ImageType::Png).sizes("32x32"))
                    .apple_touch_icon(Icon::new("/apple-touch-icon.png"))
                    .manifest("/site.webmanifest"),
            );
        })
}

pub fn create() -> Application {
    configure().create()
}
