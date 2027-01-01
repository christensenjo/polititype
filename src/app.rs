use laravel::foundation::ApplicationBuilder;
use laravel::head::{Head, Icon, ImageType, Media};
use laravel::prelude::*;
use laravel::rate_limit::TooManyAttempts;
use laravel::{Application, inertia};
use serde_json::json;
use tower_http::compression::{CompressionLayer, CompressionLevel};

use crate::http::middleware::{HandleInertiaRequests, SecurityPolicy, StaticCache};
use crate::routes;

pub fn configure() -> ApplicationBuilder {
    Application::configure()
        .with_routing(|routing, _| {
            routing
                .web(routes::web::routes)
                .routes(routes::web::public)
                .api(routes::api::routes)
                .health("/up");
        })
        .with_middleware(|middleware, _| {
            // Global middleware also wraps the files in public/. Quality 5 keeps Brotli fast enough for pages,
            // which are rendered per request, while still shrinking the app's scripts by about three quarters.
            middleware.prepend(laravel::http::layer(
                CompressionLayer::new().quality(CompressionLevel::Precise(5)),
            ));
            middleware.append(StaticCache);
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
        .with_head(|head, _| {
            head.defaults(
                Head::new()
                    .title("Polititype")
                    .description("An interactive map of American political vocabulary.")
                    .theme_color_for(Media::Light, "#fafbfc")
                    .theme_color_for(Media::Dark, "#1a1d22")
                    .icon(Icon::new("/favicon.svg").mime(ImageType::Svg))
                    .icon(Icon::new("/favicon-32.png").mime(ImageType::Png).sizes("32x32"))
                    .apple_touch_icon(Icon::new("/apple-touch-icon.png")),
            );
        })
}

pub fn create() -> Application {
    configure().create()
}
