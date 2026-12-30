//! Anthropic API keys: the optional operator key in the server's settings, and a visitor's own key, which
//! arrives with each request, is used for that one call, and is never stored, logged or sent back.

use std::fmt;

use laravel::ai::{InsufficientCredits, Overloaded, ProviderError, RateLimited};
use laravel::config::ai::{Ai, Anthropic, ProviderConfig};
use laravel::http::client;
use laravel::time::ToSpan;

/// The request header that carries a visitor's key. Middleware removes it from the request before any
/// handler, error page or debug output can see it.
pub const HEADER: &str = "x-provider-key";

/// Anthropic API keys start with this prefix.
pub const PREFIX: &str = "sk-ant-";

/// A visitor's Anthropic API key. It has no `Display` or `Serialize`, and `Debug` prints `[redacted]`, so it
/// cannot end up in a log line, an error message or a response by accident.
#[derive(Clone)]
pub struct VisitorKey(String);

impl fmt::Debug for VisitorKey {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str("VisitorKey([redacted])")
    }
}

impl VisitorKey {
    /// Accepts a key that looks like an Anthropic API key: the `sk-ant-` prefix, then letters, digits, `-`
    /// and `_`. Returns `None` otherwise; the caller tells the visitor without repeating what they sent.
    pub fn parse(raw: &str) -> Option<Self> {
        let key = raw.trim();
        let rest = key.strip_prefix(PREFIX)?;
        let well_formed = (8..=300).contains(&rest.len())
            && rest
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_');
        well_formed.then(|| Self(key.to_owned()))
    }

    /// The configured Anthropic settings (endpoint, version, models) with this key in place of the operator's.
    pub fn anthropic(&self) -> Anthropic {
        configured_anthropic().unwrap_or_default().api_key(&self.0)
    }
}

fn configured_anthropic() -> Option<Anthropic> {
    match laravel::config().section::<Ai>().providers.get("anthropic") {
        Some(ProviderConfig::Anthropic(anthropic)) => Some(anthropic.clone()),
        _ => None,
    }
}

/// Whether the site's operator configured an Anthropic key, so visitors can chat without their own.
/// Never exposes the key.
pub fn operator_key_configured() -> bool {
    configured_anthropic()
        .and_then(|a| a.api_key)
        .is_some_and(|k| !k.trim().is_empty())
}

/// Why a call to Anthropic failed, in words a visitor can act on. None of the messages include the key or
/// anything Anthropic said, which could echo it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ProviderFailure {
    InvalidKey,
    NoCredits,
    RateLimited,
    Unavailable,
}

impl ProviderFailure {
    pub const fn code(self) -> &'static str {
        match self {
            Self::InvalidKey => "invalid_key",
            Self::NoCredits => "no_credits",
            Self::RateLimited => "provider_rate_limited",
            Self::Unavailable => "provider_unavailable",
        }
    }

    pub const fn status(self) -> u16 {
        match self {
            Self::InvalidKey => 401,
            Self::NoCredits => 402,
            Self::RateLimited => 429,
            Self::Unavailable => 502,
        }
    }

    pub const fn message(self) -> &'static str {
        match self {
            Self::InvalidKey => {
                "Anthropic didn’t accept this key. Check that you copied the whole key, or create a new one in the Claude Console."
            }
            Self::NoCredits => {
                "Your Anthropic account is out of credits. Add credits on the Claude Console billing page, then try again."
            }
            Self::RateLimited => "Anthropic is limiting requests for this key right now. Wait a minute and try again.",
            Self::Unavailable => "We couldn’t get an answer from Anthropic just now. Please try again in a moment.",
        }
    }

    /// Classify an error from an AI SDK call.
    pub fn from_ai_error(error: &laravel::Error) -> Self {
        if error.is::<InsufficientCredits>() {
            Self::NoCredits
        } else if error.is::<RateLimited>() {
            Self::RateLimited
        } else if error.is::<Overloaded>() {
            Self::Unavailable
        } else if let Some(e) = error.downcast_ref::<ProviderError>() {
            Self::from_status(e.status.unwrap_or(0), e.code.as_deref().unwrap_or(""))
        } else {
            Self::Unavailable
        }
    }

    /// Classify an HTTP status from Anthropic, with the error type or body text that came with it.
    fn from_status(status: u16, detail: &str) -> Self {
        let detail = detail.to_ascii_lowercase();
        if status == 402 || detail.contains("billing_error") || detail.contains("credit balance") {
            Self::NoCredits
        } else if matches!(status, 401 | 403) || detail.contains("authentication_error") {
            Self::InvalidKey
        } else if status == 429 {
            Self::RateLimited
        } else {
            Self::Unavailable
        }
    }
}

/// Check a key with Anthropic's models list, which costs no tokens. An account without credits can still
/// pass; the first chat turn then reports the billing problem.
pub async fn verify(key: &VisitorKey) -> Result<(), ProviderFailure> {
    let config = key.anthropic();
    let url = format!("{}/models?limit=1", config.base_url.trim_end_matches('/'));
    let response = client::get(url)
        .header("x-api-key", &key.0)
        .header("anthropic-version", &config.version)
        .timeout(10.seconds())
        .send()
        .await
        .map_err(|_| ProviderFailure::Unavailable)?;
    let status = response.status().as_u16();
    if response.status().is_success() {
        Ok(())
    } else {
        Err(ProviderFailure::from_status(status, &response.text()))
    }
}
