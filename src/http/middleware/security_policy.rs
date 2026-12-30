use laravel::axum::http::{HeaderName, HeaderValue};
use laravel::http::{Middleware, Next, Request, Response};
use laravel::view;

/// A Content Security Policy and related headers for pages. A visitor may keep their API key in this
/// browser's storage, which any script on the page can read, so only this site's own scripts may run: the
/// Vite tags carry a per-request nonce, and `'strict-dynamic'` lets them load the app's chunks.
///
/// Styles allow `'unsafe-inline'` because React sets `style` attributes (bar widths, family colours).
/// While the Vite dev server runs, its origin may also serve styles and open its live-reload socket.
pub struct SecurityPolicy;

impl Middleware for SecurityPolicy {
    async fn handle(&self, request: Request, next: Next) -> laravel::Result<Response> {
        let nonce = laravel::str::random(32);
        view::use_csp_nonce(&nonce);
        let mut response = next.run(request).await;

        let dev = dev_server_origin();
        let (dev_src, dev_connect) = match &dev {
            Some(origin) => (
                format!(" {origin}"),
                format!(" {origin} {}", origin.replacen("http", "ws", 1)),
            ),
            None => (String::new(), String::new()),
        };
        let policy = format!(
            "default-src 'self'; \
             script-src 'nonce-{nonce}' 'strict-dynamic' 'self'; \
             style-src 'self' 'unsafe-inline' https://fonts.googleapis.com{dev_src}; \
             font-src 'self' https://fonts.gstatic.com; \
             img-src 'self' data:{dev_src}; \
             connect-src 'self'{dev_connect}; \
             object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'"
        );

        let headers = response.headers_mut();
        let mut set = |name: &'static str, value: &str| {
            if let Ok(value) = HeaderValue::from_str(value) {
                headers.entry(HeaderName::from_static(name)).or_insert(value);
            }
        };
        set("content-security-policy", &policy);
        set("referrer-policy", "strict-origin-when-cross-origin");
        set(
            "permissions-policy",
            "camera=(), microphone=(), geolocation=(), payment=()",
        );
        set("cross-origin-opener-policy", "same-origin");
        Ok(response)
    }
}

/// The Vite dev server's origin while `npm run dev` runs in debug mode, from the `public/hot` file it writes.
fn dev_server_origin() -> Option<String> {
    let app = &laravel::config().app;
    if !app.debug {
        return None;
    }
    let url = std::fs::read_to_string(app.public_path("hot")).ok()?;
    let url = url.trim().trim_end_matches('/');
    let rest = url.strip_prefix("http://").or_else(|| url.strip_prefix("https://"))?;
    let host = rest.split('/').next()?;
    let valid = !host.is_empty() && host.bytes().all(|b| b.is_ascii_alphanumeric() || b".-:[]".contains(&b));
    valid.then(|| format!("{}{host}", &url[..url.len() - rest.len()]))
}
