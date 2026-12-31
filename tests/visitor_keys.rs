//! Bring your own key: a visitor's Anthropic key pays for their own turns, is used for that one call, and
//! is never stored, logged or sent back. The operator's key, when configured, still works without one.

use std::io::Write;
use std::sync::{Arc, Mutex};

use app::ai::agents::ExplorerTurn;
use app::ai::keys::VisitorKey;
use laravel::http::client;
use laravel::testing::prelude::*;
use serde_json::Value;

const OPERATOR: &str = "sk-ant-operator-key-0000000000";
const VISITOR: &str = "sk-ant-api03-visitor-key-AbC123_xyz-9876543210";
const MESSAGES: &str = "api.anthropic.com/v1/messages*";

fn app_with_operator_key() -> Application {
    app::testing::configure()
        .with_env("ANTHROPIC_API_KEY", OPERATOR)
        .create()
}

fn chat_body() -> Value {
    json!({ "messages": [{ "role": "user", "content": "I think taxes on the very rich should go up." }], "stances": {} })
}

/// A Messages API reply whose text is the explorer's structured output.
fn anthropic_reply() -> Value {
    let turn = ExplorerTurn {
        reply: "Supporters of higher top rates stress fairness; critics point to investment. What matters more to you?"
            .into(),
        updates: vec![],
        writeup: String::new(),
        suggested_prompts: vec!["What do critics of a wealth tax say?".into()],
        reset: vec![],
    };
    json!({
        "id": "msg_test", "type": "message", "role": "assistant", "model": "claude-sonnet-5-5",
        "content": [{ "type": "text", "text": serde_json::to_string(&turn).unwrap() }],
        "stop_reason": "end_turn", "usage": { "input_tokens": 10, "output_tokens": 20 },
    })
}

/// An Anthropic error body that echoes the key, so the test proves the key is not passed along.
fn anthropic_error(status: u16, kind: &str, message: &str) -> client::FakeResponse {
    client::response()
        .status(status)
        .json(json!({ "type": "error", "error": { "type": kind, "message": format!("{message} ({VISITOR})") } }))
}

fn sent_key(http: &client::HttpFake) -> Vec<String> {
    http.sent()
        .iter()
        .filter_map(|r| r.header("x-api-key").map(str::to_owned))
        .collect()
}

/// Every file under `dir`, read as bytes, holds no trace of `needle`.
fn assert_no_file_contains(dir: &std::path::Path, needle: &str) {
    let Ok(entries) = std::fs::read_dir(dir) else { return };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            assert_no_file_contains(&path, needle);
        } else if let Ok(bytes) = std::fs::read(&path) {
            let found = bytes.windows(needle.len()).any(|w| w == needle.as_bytes());
            assert!(!found, "{} contains the visitor's key", path.display());
        }
    }
}

/// Collects every log line and span (opened, entered, closed, with fields) written on this thread.
#[derive(Clone, Default)]
struct Captured(Arc<Mutex<Vec<u8>>>);

impl Write for Captured {
    fn write(&mut self, buf: &[u8]) -> std::io::Result<usize> {
        self.0.lock().unwrap().extend_from_slice(buf);
        Ok(buf.len())
    }
    fn flush(&mut self) -> std::io::Result<()> {
        Ok(())
    }
}

/// The log of this whole test binary: the provider call runs on other threads, so a thread-local subscriber
/// would miss it.
fn logs() -> String {
    static LOGS: std::sync::OnceLock<Captured> = std::sync::OnceLock::new();
    let captured = LOGS.get_or_init(|| {
        let captured = Captured::default();
        let writer = captured.clone();
        let subscriber = tracing_subscriber::fmt()
            .with_max_level(tracing::Level::TRACE)
            .with_span_events(tracing_subscriber::fmt::format::FmtSpan::FULL)
            .with_ansi(false)
            .with_writer(move || writer.clone())
            .finish();
        tracing::subscriber::set_global_default(subscriber).expect("no other global subscriber");
        captured
    });
    String::from_utf8_lossy(&captured.0.lock().unwrap()).into_owned()
}

// ───────────────────────────── Which key pays

#[laravel::test]
async fn a_visitors_key_pays_for_their_turn_and_is_never_kept(app: Application) {
    logs();
    let http = client::fake()
        .with(MESSAGES, anthropic_reply())
        .prevent_stray_requests();

    let response = app
        .post("/api/explore/chat")
        .header("X-Provider-Key", VISITOR)
        .json(chat_body())
        .await;

    response
        .assert_ok()
        .assert_json_path("suggested_prompts.0", "What do critics of a wealth tax say?")
        .assert_dont_see(VISITOR)
        .assert_header_missing("set-cookie");
    assert_eq!(
        sent_key(&http),
        [VISITOR],
        "the provider call carries the visitor's key, once"
    );

    let logs = logs();
    assert!(logs.contains("http_client"), "the log capture saw the provider call");
    assert!(!logs.contains(VISITOR), "a log line or span holds the visitor's key");
    assert!(
        !logs.contains("sk-ant-api03"),
        "a log line or span holds part of the visitor's key"
    );

    assert_no_file_contains(&laravel::config().app.storage_path(""), VISITOR);
    assert!(!format!("{:?}", VisitorKey::parse(VISITOR).unwrap()).contains(VISITOR));
}

#[laravel::test(app = app_with_operator_key)]
async fn the_operator_key_works_without_setup_and_a_visitors_own_key_takes_precedence(app: Application) {
    let http = client::fake()
        .with(MESSAGES, anthropic_reply())
        .prevent_stray_requests();

    app.get("/api/explore/status")
        .await
        .assert_json_path("operator_key", true)
        .assert_dont_see(OPERATOR);
    app.post("/api/explore/chat").json(chat_body()).await.assert_ok();
    app.post("/api/explore/chat")
        .header("X-Provider-Key", VISITOR)
        .json(chat_body())
        .await
        .assert_ok()
        .assert_dont_see(VISITOR)
        .assert_dont_see(OPERATOR);

    assert_eq!(sent_key(&http), [OPERATOR, VISITOR]);
}

#[laravel::test]
async fn without_any_key_live_chat_asks_for_one_in_plain_words(app: Application) {
    let http = client::fake().prevent_stray_requests();
    app.post("/api/explore/chat")
        .json(chat_body())
        .await
        .assert_status(401)
        .assert_json_path("code", "key_required")
        .assert_json_path("message", "Add your Anthropic API key to start a live conversation.");
    app.post("/api/explore/chat")
        .header("X-Provider-Key", "not-a-key")
        .json(chat_body())
        .await
        .assert_status(422)
        .assert_json_path("code", "malformed_key")
        .assert_dont_see("not-a-key");
    http.assert_sent_count(0);
}

// ───────────────────────────── Provider errors

/// Each provider failure, from chat and from the key check, maps to a message the visitor can act on, with a
/// status the browser can tell apart, and never repeats the key or the text Anthropic sent back. A busy
/// Anthropic leaves the key unchecked rather than rejected, and an unrelated 400 is neither a bad key nor a
/// billing problem.
#[laravel::test]
async fn provider_errors_become_friendly_messages_without_the_key(app: Application) {
    logs();
    const BUSY: &str = "couldn’t check your key yet. Nothing was saved";
    let low_credit = "Your credit balance is too low to access the Anthropic API.";
    #[rustfmt::skip]
    let cases: [(&str, client::FakeHandler, u16, &str, &str, &str); 8] = [
        ("401 invalid key", anthropic_error(401, "authentication_error", "invalid x-api-key").into(),
            401, "invalid_key", "didn’t accept this key", "didn’t accept this key"),
        ("400 low credit", anthropic_error(400, "invalid_request_error", low_credit).into(),
            402, "no_credits", "out of credits", "out of credits"),
        ("402 billing", anthropic_error(402, "billing_error", "This organization has no credit.").into(),
            402, "no_credits", "out of credits", "out of credits"),
        ("429 rate limited", anthropic_error(429, "rate_limit_error", "Number of requests has exceeded your rate limit").into(),
            429, "provider_rate_limited", "Wait a minute", BUSY),
        ("529 overloaded", anthropic_error(529, "overloaded_error", "Overloaded").into(),
            503, "provider_overloaded", "very busy", BUSY),
        ("503 overloaded", anthropic_error(503, "api_error", "Service unavailable").into(),
            503, "provider_overloaded", "very busy", BUSY),
        ("other 400", anthropic_error(400, "invalid_request_error", "messages: Input should be a valid list").into(),
            502, "provider_unavailable", "try again in a moment", "couldn’t check your key"),
        ("unreachable", client::failed_connection(),
            502, "provider_unavailable", "try again in a moment", "couldn’t check your key"),
    ];
    for (i, (name, fake, status, code, chat_words, verify_words)) in cases.into_iter().enumerate() {
        let _http = client::fake().with("api.anthropic.com/*", fake);
        for (path, body, words) in [
            ("/api/explore/chat", chat_body(), chat_words),
            ("/api/explore/verify-key", json!({}), verify_words),
        ] {
            let response = app
                .post(path)
                .with_ip([198, 51, 100, i as u8])
                .header("X-Provider-Key", VISITOR)
                .json(body)
                .await;
            let text = response.text();
            response
                .assert_status(status)
                .assert_json_path("code", code)
                .assert_dont_see(VISITOR)
                .assert_dont_see("sk-ant-api03")
                .assert_dont_see("x-api-key")
                .assert_dont_see("Anthropic API.")
                .assert_dont_see("Input should be")
                .assert_header_missing("set-cookie");
            assert!(text.contains(words), "{name} at {path}: {text}");
        }
    }
    assert!(
        !logs().contains(VISITOR),
        "a log line or span holds the key Anthropic echoed back"
    );
}

// ───────────────────────────── Verification

#[laravel::test]
async fn verification_checks_the_format_first_then_sends_one_tiny_messages_request(app: Application) {
    logs();
    let http = client::fake()
        .with(MESSAGES, anthropic_reply())
        .prevent_stray_requests();

    for (raw, code) in [
        ("", "key_required"),
        ("hello", "malformed_key"),
        ("sk-ant-", "malformed_key"),
        ("sk-proj-0123456789abcdef", "malformed_key"),
        ("sk-ant-api03-has spaces-0000", "malformed_key"),
    ] {
        let request = app.post("/api/explore/verify-key").with_ip([192, 0, 2, 1]);
        let request = if raw.is_empty() {
            request
        } else {
            request.header("X-Provider-Key", raw)
        };
        request
            .json(json!({}))
            .await
            .assert_status(422)
            .assert_json_path("code", code);
    }
    http.assert_sent_count(0);

    app.post("/api/explore/verify-key")
        .with_ip([192, 0, 2, 2])
        .header("X-Provider-Key", format!("  {VISITOR}  "))
        .json(json!({}))
        .await
        .assert_ok()
        .assert_json_path("ok", true)
        .assert_dont_see(VISITOR);
    http.assert_sent_count(1);
    let sent = &http.sent()[0];
    assert_eq!(sent.method().as_str(), "POST");
    assert_eq!(sent.url(), "https://api.anthropic.com/v1/messages");
    assert_eq!(sent.header("x-api-key"), Some(VISITOR));
    let body: Value = serde_json::from_slice(sent.body()).unwrap();
    assert_eq!(
        body,
        json!({ "model": "claude-haiku-5-5", "max_tokens": 1, "messages": [{ "role": "user", "content": "Hi" }] }),
        "the cheapest model, one output token, a trivial prompt"
    );
    assert!(!logs().contains(VISITOR), "a log line or span holds the visitor's key");
}

/// A failed check is sent once: a billable request is never retried, even when Anthropic is busy.
#[laravel::test]
async fn a_failed_check_is_never_retried(app: Application) {
    for (fake, status) in [
        (anthropic_error(529, "overloaded_error", "Overloaded"), 503),
        (anthropic_error(429, "rate_limit_error", "slow down"), 429),
        (
            anthropic_error(
                400,
                "invalid_request_error",
                "Your credit balance is too low to access the Anthropic API.",
            ),
            402,
        ),
    ] {
        let http = client::fake().with(MESSAGES, fake).prevent_stray_requests();
        app.post("/api/explore/verify-key")
            .with_ip([192, 0, 2, 9])
            .header("X-Provider-Key", VISITOR)
            .json(json!({}))
            .await
            .assert_status(status);
        http.assert_sent_count(1);
    }
}

#[laravel::test]
async fn verification_is_rate_limited_per_client(app: Application) {
    let _http = client::fake().with(MESSAGES, anthropic_reply());
    for _ in 0..10 {
        app.post("/api/explore/verify-key")
            .header("X-Provider-Key", VISITOR)
            .json(json!({}))
            .await
            .assert_ok();
    }
    app.post("/api/explore/verify-key")
        .header("X-Provider-Key", VISITOR)
        .json(json!({}))
        .await
        .assert_status(429)
        .assert_see("Please wait");
    app.post("/api/explore/verify-key")
        .with_ip([203, 0, 113, 9])
        .header("X-Provider-Key", VISITOR)
        .json(json!({}))
        .await
        .assert_ok();
}

// ───────────────────────────── Page security headers

#[laravel::test]
async fn pages_carry_a_content_security_policy_whose_nonce_is_on_the_script_tags(app: Application) {
    let page = app.get("/map").await;
    page.assert_ok();
    let policy = page.header("content-security-policy").expect("a CSP header").to_owned();
    let nonce = policy
        .split("'nonce-")
        .nth(1)
        .and_then(|rest| rest.split('\'').next())
        .expect("a script nonce");
    assert!(
        policy.contains("'strict-dynamic'") && policy.contains("object-src 'none'"),
        "{policy}"
    );
    assert!(!policy.contains("'unsafe-eval'"), "{policy}");
    page.assert_see(&format!("nonce=\"{nonce}\""))
        .assert_header("referrer-policy", "strict-origin-when-cross-origin")
        .assert_header("x-content-type-options", "nosniff");

    let next = app.get("/map").await;
    assert!(
        !next.header("content-security-policy").unwrap().contains(nonce),
        "each page gets a new nonce"
    );
}
