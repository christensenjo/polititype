//! Long Explore conversations: the model sees only the recent window, quotes still have to be the visitor's
//! own words, and a generous safety cap ends a conversation in plain words.

use app::ai::agents::{ExplorerAgent, ExplorerTurn};
use app::domain::dataset::dataset;
use app::domain::explore::{
    AxisScoreUpdate, MAX_MESSAGE_CHARS, MAX_VISITOR_MESSAGES, NEXT_PREFIX, RECENT_MESSAGES, Stance, Stances,
    WRAP_UP_MATCHES, all_axes_scored, apply_updates, place, recent_window,
};
use laravel::ai::{Agent, Role};
use laravel::testing::prelude::*;
use serde_json::Value;

fn app_with_key() -> Application {
    app::testing::configure()
        .with_env("ANTHROPIC_API_KEY", "sk-ant-operator-key-0000000000")
        .create()
}

/// A conversation of `visitor` visitor messages with a guide reply between each, ending with the visitor.
fn conversation(visitor: usize) -> Vec<Value> {
    let mut messages = Vec::new();
    for i in 0..visitor {
        if i > 0 {
            messages.push(json!({ "role": "assistant", "content": format!("guide reply {i}") }));
        }
        messages.push(json!({ "role": "user", "content": format!("visitor message {i}") }));
    }
    messages
}

fn update(axis: &str, quote: &str) -> AxisScoreUpdate {
    AxisScoreUpdate {
        axis_id: axis.into(),
        score: 1.0,
        core: false,
        quote: quote.into(),
        rationale: "Stated directly.".into(),
    }
}

fn turn(updates: Vec<AxisScoreUpdate>) -> ExplorerTurn {
    ExplorerTurn {
        reply: "Supporters say one thing, critics another.".into(),
        next_question: "Where do you land?".into(),
        updates,
        writeup: "Approximate, based only on what you said.".into(),
        reset: vec![],
    }
}

fn stance(score: f64, quote: &str, edited: bool) -> Stance {
    Stance {
        score,
        core: false,
        quote: Some(quote.into()),
        rationale: Some("Stated directly.".into()),
        edited,
    }
}

// ───────────────────────────── The recent window

#[test]
fn the_window_keeps_the_latest_messages_and_starts_with_the_visitor() {
    let roles: Vec<bool> = (0..41).map(|i| i % 2 == 0).collect(); // visitor, guide, …, visitor
    let window = recent_window(&roles, |&is_user| is_user);
    assert!(window.len() <= RECENT_MESSAGES);
    assert_eq!(
        window.len(),
        RECENT_MESSAGES - 1,
        "a guide reply at the window's start is dropped"
    );
    assert!(window[0] && *window.last().unwrap());

    let short = [true, false, true];
    assert_eq!(
        recent_window(&short, |&u| u).len(),
        3,
        "a short conversation is sent whole"
    );

    // Several visitor messages in a row still end with the latest one.
    let run = vec![true; 30];
    assert_eq!(recent_window(&run, |&u| u).len(), RECENT_MESSAGES);
}

#[laravel::test(app = app_with_key)]
async fn only_the_recent_window_reaches_the_model_even_if_the_browser_sends_more(app: Application) {
    let fake = ExplorerAgent::fake().reply(turn(vec![])).prevent_stray_prompts();
    let messages = conversation(30);
    app.post("/api/explore/chat")
        .json(json!({ "messages": messages, "stances": {}, "visitor_messages": 30 }))
        .await
        .assert_ok();

    let prompt = &fake.recorded()[0];
    assert_eq!(prompt.text(), "visitor message 29");
    let history: Vec<(Role, String)> = prompt.messages.iter().map(|m| (m.role, m.text())).collect();
    let texts: Vec<&str> = history.iter().map(|(_, t)| t.as_str()).collect();
    assert!(texts.len() < RECENT_MESSAGES, "{texts:?}");
    assert_eq!(
        history.first().map(|(r, _)| r),
        Some(&Role::User),
        "history starts with the visitor"
    );
    for old in [
        "visitor message 0",
        "guide reply 1",
        "visitor message 21",
        "guide reply 21",
    ] {
        assert!(
            !texts.iter().any(|t| t.contains(old)),
            "{old} reached the model: {texts:?}"
        );
    }
    for recent in ["visitor message 22", "guide reply 29"] {
        assert!(
            texts.iter().any(|t| t.contains(recent)),
            "{recent} is missing: {texts:?}"
        );
    }
}

// ───────────────────────────── Quotes across trimmed history

#[test]
fn quotes_must_come_from_one_visitor_message_or_a_stored_quote() {
    let mut stances: Stances = [
        (
            "redist".to_owned(),
            stance(1.5, "taxes on the very rich should go up", false),
        ),
        (
            "guns".to_owned(),
            stance(-1.0, "I want stricter background checks", true),
        ),
    ]
    .into();
    let recent = [
        "I think we should build a lot more housing.",
        "Unions matter to me a great deal.",
    ];

    let rejected = apply_updates(
        dataset(),
        &mut stances,
        vec![
            // An earlier turn's words, kept on the profile: accepted, for this axis or another.
            update("redist", "taxes on the very rich should go up"),
            update("welfare", "taxes on the very rich should go up"),
            update("labor", "Unions matter to me"),
            // Invented, or stitched across two messages: rejected.
            update("immig", "we need to close the border now"),
            update("reg", "more housing unions matter to me"),
            // A user-edited axis stays the visitor's, even with a valid quote.
            update("guns", "I want stricter background checks"),
        ],
        &recent,
    );

    let reasons: Vec<(&str, &str)> = rejected.iter().map(|r| (r.axis_id.as_str(), r.reason)).collect();
    assert_eq!(
        reasons,
        [
            ("immig", "quote not found in the user's messages"),
            ("reg", "quote not found in the user's messages"),
            ("guns", "the user set this axis themselves"),
        ]
    );
    assert_eq!(stances["redist"].score, 1.0);
    assert!(stances.contains_key("welfare") && stances.contains_key("labor"));
    assert_eq!(stances["guns"].score, -1.0);
}

#[laravel::test(app = app_with_key)]
async fn the_guides_words_and_words_outside_the_window_never_count_as_quotes(app: Application) {
    let mut messages = conversation(20);
    messages[0] = json!({ "role": "user", "content": "Taxes on the very rich should go up." });
    let len = messages.len();
    messages[len - 2] = json!({ "role": "assistant", "content": "Some say we should close the border entirely." });
    let _fake = ExplorerAgent::fake()
        .reply(turn(vec![
            update("immig", "we should close the border entirely"),
            update("redist", "Taxes on the very rich should go up"),
            update("labor", "visitor message 19"),
        ]))
        .prevent_stray_prompts();

    app.post("/api/explore/chat")
        .json(json!({ "messages": messages, "stances": {}, "visitor_messages": 20 }))
        .await
        .assert_ok()
        .assert_json_missing_path("stances.immig")
        .assert_json_missing_path("stances.redist")
        .assert_json_path("stances.labor.quote", "visitor message 19")
        .assert_json_path("rejected_updates.0.axis_id", "immig")
        .assert_json_path("rejected_updates.1.axis_id", "redist");
}

#[laravel::test(app = app_with_key)]
async fn an_earlier_turns_stored_quote_still_backs_a_rescore(app: Application) {
    let _fake = ExplorerAgent::fake()
        .reply(turn(vec![update("redist", "taxes on the very rich should go up")]))
        .prevent_stray_prompts();
    app.post("/api/explore/chat")
        .json(json!({
            "messages": conversation(20),
            "stances": { "redist": { "score": 2, "quote": "taxes on the very rich should go up" } },
            "visitor_messages": 20,
        }))
        .await
        .assert_ok()
        .assert_json_path("stances.redist.score", 1.0)
        .assert_json_count_at("rejected_updates", 0);
}

// ───────────────────────────── Safety cap and bounded replies

#[laravel::test(app = app_with_key)]
async fn the_safety_cap_ends_a_conversation_in_plain_words(app: Application) {
    let fake = ExplorerAgent::fake().reply(turn(vec![])).prevent_stray_prompts();
    app.post("/api/explore/chat")
        .json(json!({ "messages": conversation(8), "stances": {}, "visitor_messages": MAX_VISITOR_MESSAGES }))
        .await
        .assert_ok();

    let over = app
        .post("/api/explore/chat")
        .json(json!({ "messages": conversation(8), "stances": {}, "visitor_messages": MAX_VISITOR_MESSAGES + 1 }))
        .await;
    over.assert_status(422)
        .assert_json_path("code", "conversation_limit")
        .assert_see("not a problem with your Anthropic credits")
        .assert_see("Not yet covered")
        .assert_see(&format!("{MAX_VISITOR_MESSAGES} messages"));

    // A browser that sends every message instead of a count reaches the same cap.
    let every: Vec<Value> = (0..=MAX_VISITOR_MESSAGES)
        .map(|i| json!({ "role": "user", "content": format!("m{i}") }))
        .collect();
    app.post("/api/explore/chat")
        .json(json!({ "messages": every, "stances": {} }))
        .await
        .assert_status(422)
        .assert_json_path("code", "conversation_limit");
    fake.assert_prompted_times(1);
}

#[laravel::test(app = app_with_key)]
async fn empty_or_overlong_replies_cannot_block_the_next_turn(app: Application) {
    let mut long = turn(vec![]);
    long.reply = "word ".repeat(1000);
    long.writeup = "x".repeat(MAX_MESSAGE_CHARS * 2);
    long.next_question = "why ".repeat(500);
    let mut empty = turn(vec![]);
    empty.reply = "   ".into();
    empty.next_question = String::new();
    let _fake = ExplorerAgent::fake().reply(long).reply(empty).reply(turn(vec![]));

    let mut messages = conversation(1);
    for _ in 0..2 {
        let response = app
            .post("/api/explore/chat")
            .json(json!({ "messages": messages, "stances": {} }))
            .await;
        response.assert_ok();
        let body: Value = serde_json::from_str(&response.text()).unwrap();
        // The browser sends the reply and its next question back as one guide message.
        let mut reply = body["reply"].as_str().unwrap().to_owned();
        if let Some(next) = body["next_question"].as_str() {
            reply = format!("{reply}{NEXT_PREFIX}{next}");
        }
        assert!(
            !reply.trim().is_empty() && reply.chars().count() <= MAX_MESSAGE_CHARS,
            "{reply:?}"
        );
        assert!(body["writeup"].as_str().unwrap().chars().count() <= MAX_MESSAGE_CHARS);
        messages.push(json!({ "role": "assistant", "content": reply }));
        messages.push(json!({ "role": "user", "content": "And what do critics say?" }));
    }
    app.post("/api/explore/chat")
        .json(json!({ "messages": messages, "stances": {} }))
        .await
        .assert_ok();
}

// ───────────────────────────── Guidance

#[test]
fn the_guide_sees_quotes_edits_and_the_uncovered_axes_and_steers_later_on() {
    let ds = dataset();
    let total = ds.dimensions.len();
    let mut stances: Stances = [
        (
            "redist".to_owned(),
            stance(1.5, "taxes on the very rich should go up", false),
        ),
        (
            "guns".to_owned(),
            stance(-1.0, "I want stricter background checks", true),
        ),
    ]
    .into();
    let placement = place(ds, &stances);

    let early = ExplorerAgent::new(ds, &stances, &placement, None, 2, false).instructions();
    assert!(early.contains("The user said: \"taxes on the very rich should go up\""));
    assert!(early.contains("set by the user (do not re-score)"));
    assert!(early.contains(&format!("Scored 2 of {total} axes")));
    let uncovered = ds.dimensions.iter().find(|d| !stances.contains_key(&d.key)).unwrap();
    assert!(early.contains(&format!("- {} ({})", uncovered.key, uncovered.label)));
    assert!(!early.contains("steer toward the"), "no steering this early");

    let later = ExplorerAgent::new(ds, &stances, &placement, None, 12, false).instructions();
    assert!(later.contains(&format!("steer toward the {} uncovered axes", total - 2)));
    assert!(later.contains("Earlier messages are no longer shown to you"));

    for d in &ds.dimensions {
        stances
            .entry(d.key.clone())
            .or_insert_with(|| stance(0.5, "fine", false));
    }
    let done = ExplorerAgent::new(ds, &stances, &place(ds, &stances), None, 30, false).instructions();
    assert!(done.contains(&format!("Every axis is scored ({total} of {total})")));
    assert!(!done.contains("Not yet covered:"));
}

// ───────────────────────────── Completion and refining

/// Every axis scored, each backed by a quote the visitor said, except `missing`.
fn full_profile(missing: Option<&str>) -> Value {
    let stances: serde_json::Map<String, Value> = dataset()
        .dimensions
        .iter()
        .filter(|d| Some(d.key.as_str()) != missing)
        .map(|d| {
            (
                d.key.clone(),
                json!({ "score": 1, "quote": format!("I lean toward {}", d.label) }),
            )
        })
        .collect();
    Value::Object(stances)
}

fn chat(stances: Value, extra: Value) -> Value {
    let mut body = json!({ "messages": conversation(9), "stances": stances, "visitor_messages": 9 });
    body.as_object_mut().unwrap().extend(extra.as_object().unwrap().clone());
    body
}

#[laravel::test(app = app_with_key)]
async fn scoring_the_last_axis_ends_the_conversation_with_a_wrap_up(app: Application) {
    let last = &dataset().dimensions.last().unwrap().key;
    let _fake = ExplorerAgent::fake()
        .reply(turn(vec![]))
        .reply(turn(vec![update(last, "visitor message 8")]));

    // One axis short: the conversation stays open.
    app.post("/api/explore/chat")
        .json(chat(full_profile(Some(last)), json!({})))
        .await
        .assert_ok()
        .assert_json_path("complete", false)
        .assert_json_path("finished", false)
        .assert_json_path("wrap_up", Value::Null);

    let response = app
        .post("/api/explore/chat")
        .json(chat(full_profile(Some(last)), json!({})))
        .await;
    response
        .assert_ok()
        .assert_json_path("complete", true)
        .assert_json_path("finished", true)
        .assert_json_count_at("wrapped.matches", WRAP_UP_MATCHES)
        .assert_json_path("next_question", Value::Null);
    let body: Value = serde_json::from_str(&response.text()).unwrap();
    let wrap_up = body["wrap_up"].as_str().unwrap();
    let closest = body["placement"]["closest_ideologies"][0]["label"].as_str().unwrap();
    assert!(
        wrap_up.contains("covers every axis") && wrap_up.contains(closest),
        "{wrap_up}"
    );
    assert!(wrap_up.contains("profile") && wrap_up.contains("map"), "{wrap_up}");
}

#[laravel::test(app = app_with_key)]
async fn after_continuing_a_wrap_up_returns_only_after_a_meaningful_change(app: Application) {
    let first = &dataset().dimensions[0].key;
    let _fake = ExplorerAgent::fake().reply(turn(vec![])).reply(turn(vec![]));

    // The finished conversation's wrap-up, as the browser keeps it.
    let finished = app
        .post("/api/explore/chat")
        .json(chat(full_profile(None), json!({})))
        .await;
    finished.assert_ok().assert_json_path("finished", true);
    let wrapped = serde_json::from_str::<Value>(&finished.text()).unwrap()["wrapped"].clone();

    // Continuing with nothing changed: open, no new wrap-up.
    app.post("/api/explore/chat")
        .json(chat(
            full_profile(None),
            json!({ "refining": true, "wrapped": wrapped }),
        ))
        .await
        .assert_ok()
        .assert_json_path("complete", true)
        .assert_json_path("finished", false)
        .assert_json_path("wrap_up", Value::Null)
        .assert_json_path("wrapped", Value::Null);

    // A score that moves a full point (from +1 to -2 here): a new wrap-up, worded as an update, input stays open.
    let mut moved = turn(vec![]);
    moved.updates = vec![AxisScoreUpdate {
        score: -2.0,
        ..update(first, "visitor message 8")
    }];
    let _fake = ExplorerAgent::fake().reply(moved);
    let response = app
        .post("/api/explore/chat")
        .json(chat(
            full_profile(None),
            json!({ "refining": true, "wrapped": wrapped }),
        ))
        .await;
    response
        .assert_ok()
        .assert_json_path("finished", false)
        .assert_json_path(&format!("wrapped.scores.{first}"), -2.0);
    let body: Value = serde_json::from_str(&response.text()).unwrap();
    assert!(
        body["wrap_up"]
            .as_str()
            .unwrap()
            .starts_with("Your results have shifted")
    );
}

#[test]
fn the_guide_refines_instead_of_covering_and_never_writes_its_own_wrap_up() {
    let ds = dataset();
    let stances: Stances = ds
        .dimensions
        .iter()
        .map(|d| (d.key.clone(), stance(1.0, "I lean that way", false)))
        .collect();
    assert!(all_axes_scored(ds, &stances));
    let placement = place(ds, &stances);

    let wrapping = ExplorerAgent::new(ds, &stances, &placement, None, 20, false).instructions();
    assert!(wrapping.contains("Wrapping up. Every axis is scored"));
    assert!(wrapping.contains("Never write a wrap-up yourself"));

    let refining = ExplorerAgent::new(ds, &stances, &placement, None, 20, true).instructions();
    assert!(refining.contains("Refining. The user saw the wrap-up"));
    assert!(refining.contains("Do not ask coverage questions"));
    assert!(!refining.contains("steer toward the"));
}
