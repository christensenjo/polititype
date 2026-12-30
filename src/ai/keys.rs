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
    /// 401: Anthropic rejected the key.
    InvalidKey,
    /// 402, or a billing error: the account has no credit.
    NoCredits,
    /// 429: too many requests for this key or account. Says nothing about whether the key works.
    RateLimited,
    /// 503 or 529: Anthropic is overloaded. Says nothing about whether the key works.
    Overloaded,
    /// Anything else, including other 400s and a failed connection.
    Unavailable,
}

impl ProviderFailure {
    pub const fn code(self) -> &'static str {
        match self {
            Self::InvalidKey => "invalid_key",
            Self::NoCredits => "no_credits",
            Self::RateLimited => "provider_rate_limited",
            Self::Overloaded => "provider_overloaded",
            Self::Unavailable => "provider_unavailable",
        }
    }

    pub const fn status(self) -> u16 {
        match self {
            Self::InvalidKey => 401,
            Self::NoCredits => 402,
            Self::RateLimited => 429,
            Self::Overloaded => 503,
            Self::Unavailable => 502,
        }
    }

    /// The message for a chat turn.
    pub const fn message(self) -> &'static str {
        match self {
            Self::InvalidKey => {
                "Anthropic didn’t accept this key. Check that you copied the whole key, or create a new one in the Claude Console."
            }
            Self::NoCredits => {
                "Your Anthropic account is out of credits. Add credits on the Claude Console billing page, then try again."
            }
            Self::RateLimited => "Anthropic is limiting requests for this key right now. Wait a minute and try again.",
            Self::Overloaded => "Anthropic is very busy right now. Please try again in a minute.",
            Self::Unavailable => "We couldn’t get an answer from Anthropic just now. Please try again in a moment.",
        }
    }

    /// The message for a key check. When Anthropic is busy, the key was neither accepted nor rejected.
    pub const fn verify_message(self) -> &'static str {
        match self {
            Self::RateLimited | Self::Overloaded => {
                "Anthropic is busy right now, so we couldn’t check your key yet. Nothing was saved. Please try again in a minute."
            }
            Self::Unavailable => {
                "We couldn’t check your key with Anthropic just now. Nothing was saved. Please try again in a moment."
            }
            other => other.message(),
        }
    }

    /// Classify an error from an AI SDK call.
    pub fn from_ai_error(error: &laravel::Error) -> Self {
        if error.is::<InsufficientCredits>() {
            Self::NoCredits
        } else if error.is::<RateLimited>() {
            Self::RateLimited
        } else if error.is::<Overloaded>() {
            Self::Overloaded
        } else if let Some(e) = error.downcast_ref::<ProviderError>() {
            Self::classify(e.status.unwrap_or(0), e.code.as_deref().unwrap_or(""), &e.message)
        } else {
            Self::Unavailable
        }
    }

    /// Classify an Anthropic error by its HTTP status, error type (such as `billing_error`) and message. Only
    /// billing errors and a low credit balance count as no credit; other 400s are not the visitor's key.
    fn classify(status: u16, kind: &str, message: &str) -> Self {
        let message = message.to_ascii_lowercase();
        let billing = kind == "billing_error" || message.contains("credit balance");
        match status {
            401 => Self::InvalidKey,
            402 => Self::NoCredits,
            400 | 403 if billing => Self::NoCredits,
            429 => Self::RateLimited,
            503 | 529 => Self::Overloaded,
            _ if kind == "overloaded_error" => Self::Overloaded,
            _ => Self::Unavailable,
        }
    }
}

/// The prompt of the key check: one tiny Messages request, so a key whose account has no credit fails here.
pub const VERIFY_PROMPT: &str = "Hi";

/// Check a key with one Messages request on the configured cheapest model (`claude-haiku-5-5` unless
/// `ANTHROPIC_CHEAPEST_MODEL` says otherwise), answering at most one token. It costs a fraction of a cent, so
/// it is sent once and never retried.
pub async fn verify(key: &VisitorKey) -> Result<(), ProviderFailure> {
    let config = key.anthropic();
    let url = format!("{}/messages", config.base_url.trim_end_matches('/'));
    let body = serde_json::json!({
        "model": config.cheapest_model,
        "max_tokens": 1,
        "messages": [{ "role": "user", "content": VERIFY_PROMPT }],
    });
    let response = client::post(url)
        .header("x-api-key", &key.0)
        .header("anthropic-version", &config.version)
        .json(body)
        .timeout(15.seconds())
        .send()
        .await
        .map_err(|_| ProviderFailure::Unavailable)?;
    if response.status().is_success() {
        return Ok(());
    }
    let payload: serde_json::Value = serde_json::from_str(&response.text()).unwrap_or_default();
    let field = |name: &str| {
        payload
            .pointer(&format!("/error/{name}"))
            .and_then(|v| v.as_str())
            .unwrap_or("")
    };
    Err(ProviderFailure::classify(
        response.status().as_u16(),
        field("type"),
        field("message"),
    ))
}
