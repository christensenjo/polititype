use laravel::axum::extract::FromRequestParts;
use laravel::axum::http::request::Parts;
use laravel::http::{Middleware, Next, Request, Response};

use crate::ai::keys::{self, VisitorKey};

/// The key a visitor sent with this request, if any. Read it as a handler argument on routes behind
/// [`TakeProviderKey`].
#[derive(Debug, Clone)]
pub enum ProviderKey {
    Missing,
    /// The header held something that is not an Anthropic key. What it held is dropped.
    Malformed,
    Visitor(VisitorKey),
}

/// Moves the visitor's key out of the request headers into a [`ProviderKey`], so nothing later in the
/// request (validation errors, error pages, debug output) can print it.
pub struct TakeProviderKey;

impl Middleware for TakeProviderKey {
    async fn handle(&self, mut request: Request, next: Next) -> laravel::Result<Response> {
        let key = match request.headers_mut().remove(keys::HEADER) {
            None => ProviderKey::Missing,
            Some(value) => match value.to_str().map(str::trim) {
                Ok("") => ProviderKey::Missing,
                Ok(raw) => VisitorKey::parse(raw).map_or(ProviderKey::Malformed, ProviderKey::Visitor),
                Err(_) => ProviderKey::Malformed,
            },
        };
        request.extensions_mut().insert(key);
        Ok(next.run(request).await)
    }
}

impl FromRequestParts<()> for ProviderKey {
    type Rejection = std::convert::Infallible;

    async fn from_request_parts(parts: &mut Parts, _: &()) -> Result<Self, Self::Rejection> {
        Ok(parts.extensions.remove::<Self>().unwrap_or(Self::Missing))
    }
}
