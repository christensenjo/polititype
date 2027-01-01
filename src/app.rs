use laravel::foundation::ApplicationBuilder;
use laravel::head::{Head, Icon, ImageType, Media, OgImage, OgType, TwitterCard};
use laravel::prelude::*;
use laravel::rate_limit::TooManyAttempts;
use laravel::{Application, inertia};
use serde_json::json;

use crate::domain::share_image;
use crate::http::handlers::home::SITE;
use crate::http::middleware::{HandleInertiaRequests, SecurityPolicy};
use crate::http::site::site_url;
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
