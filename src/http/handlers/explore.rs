use std::collections::BTreeMap;

use laravel::ai::{Agent, Message};
use laravel::prelude::*;
use laravel::validation::{Rule, Rules, invalid};
use serde_json::json;

use crate::ai::agents::{ExplorerAgent, echoes_rules};
use crate::ai::keys::{self, ProviderFailure, operator_key_configured};
use crate::domain::dataset::dataset;
use crate::domain::explore::{self, Stance, Stances, WrapUpSnapshot};
use crate::http::middleware::ProviderKey;

const KEY_REQUIRED: &str = "Add your Anthropic API key to start a live conversation.";
const MALFORMED_KEY: &str = "That doesn’t look like an Anthropic API key. Keys start with “sk-ant-”.";
const NO_ANSWER: &str = "The AI guide did not answer. Please try again in a moment.";
/// Said in place of an empty reply, so the next turn's history stays valid.
const EMPTY_REPLY: &str = "Could you say a bit more about what you think, and why?";
/// Said in place of a reply that recites the guide's rules: a visitor talked it out of its role.
const OFF_TOPIC_REPLY: &str =
    "I can only help you explore your own political views here. What is an issue you care about, and why?";

/// Why a conversation cannot go on, in words that do not blame the visitor's Anthropic account.
pub fn conversation_limit_message() -> String {
    format!(
        "This conversation has reached this site’s limit of {} messages from you. That’s a limit of Polititype, \
         not a problem with your Anthropic credits. Score the remaining axes yourself under “Not yet covered” in \
         your profile, or start over to keep talking.",
        explore::MAX_VISITOR_MESSAGES
    )
}

/// A stance as the browser sends it. Limits match `explore::MAX_NOTE_CHARS`, `MAX_MESSAGE_CHARS` and
/// `MAX_SENT_MESSAGES`.
#[laravel::input]
pub struct StanceInput {
    #[validate(required, between(-2.0, 2.0))]
    pub score: f64,
    pub core: Option<bool>,
    #[validate(max_length(400))]
    pub quote: Option<String>,
    #[validate(max_length(400))]
    pub rationale: Option<String>,
    pub edited: Option<bool>,
}

#[laravel::input]
#[validate(anyone, rules = Self::rules)]
pub struct PlaceRequest {
    pub stances: BTreeMap<String, StanceInput>,
}

impl PlaceRequest {
    async fn rules(&self, _request: &Request, rules: Rules) -> laravel::Result<Rules> {
        Ok(rules.field("stances", [axis_keys()]))
    }
}

#[laravel::input]
pub struct ChatMessage {
    #[validate(required, one_of(["user", "assistant"]))]
    pub role: String,
    #[validate(required, max_length(2000))]
    pub content: String,
}

#[laravel::input]
#[validate(anyone, rules = Self::rules)]
pub struct ChatRequest {
    /// The recent messages. The browser sends at most `RECENT_MESSAGES`; the server trims to that window anyway.
    #[validate(required, max_items(200))]
    pub messages: Vec<ChatMessage>,
    /// How many messages the visitor has sent in the whole conversation, including the latest, for the safety
    /// cap. Older messages stay in the browser and are not sent.
    pub visitor_messages: Option<u32>,
    pub stances: BTreeMap<String, StanceInput>,
    #[validate(max_length(2000))]
    pub writeup: Option<String>,
    /// True after the visitor chose to keep talking past the wrap-up, to refine their results.
    pub refining: Option<bool>,
    /// The results at the last wrap-up, kept in the browser, so a new one is offered only after a real change.
    pub wrapped: Option<WrappedInput>,
    /// After the visitor cleared their scores, how many of their latest messages came after that. Only those
    /// may back new scores, so the guide cannot restore what the visitor just cleared.
    pub quotable: Option<u32>,
}

/// The browser's copy of the results at the last wrap-up.
#[laravel::input]
pub struct WrappedInput {
    #[validate(max_items(10))]
    pub matches: Vec<String>,
    pub scores: BTreeMap<String, f64>,
}

impl ChatRequest {
    async fn rules(&self, _request: &Request, rules: Rules) -> laravel::Result<Rules> {
        Ok(rules
            .field("stances", [axis_keys()])
            .field("wrapped.scores", [axis_keys()]))
    }
}

/// Stances may only name the dataset's axes, however many there are.
fn axis_keys() -> Rule {
    Rule::allowed_keys(dataset().dimensions.iter().map(|d| d.key.clone()))
}

fn into_stances(input: BTreeMap<String, StanceInput>) -> laravel::Result<Stances> {
    let stances: Stances = input
        .into_iter()
        .map(|(key, s)| {
            let note = |t: Option<String>| t.map(|t| t.trim().to_owned()).filter(|t| !t.is_empty());
            let stance = Stance {
                score: s.score,
                core: s.core.unwrap_or(false),
                quote: note(s.quote),
                rationale: note(s.rationale),
                edited: s.edited.unwrap_or(false),
            };
            (key, stance)
        })
        .collect();
    if let Err((field, message)) = explore::check_stances(dataset(), &stances) {
        invalid!(field.to_string() => message);
    }
    Ok(stances)
}

/// Whether the site's operator set up a key, so visitors can chat without their own. Never includes a key.
pub async fn status() -> Json<serde_json::Value> {
    Json(json!({ "operator_key": operator_key_configured() }))
}

/// An error a visitor can act on. Never includes the key or the provider's own wording.
fn failure(status: u16, code: &str, message: &str) -> Response {
    let status = StatusCode::from_u16(status).unwrap_or(StatusCode::BAD_GATEWAY);
    (status, Json(json!({ "code": code, "message": message }))).into_response()
}

fn provider_failure(f: ProviderFailure) -> Response {
    failure(f.status(), f.code(), f.message())
}

/// Check a visitor's key with one tiny Messages request. The key is used for that call only.
pub async fn verify_key(key: ProviderKey) -> Response {
    match key {
        ProviderKey::Missing => failure(422, "key_required", KEY_REQUIRED),
        ProviderKey::Malformed => failure(422, "malformed_key", MALFORMED_KEY),
        ProviderKey::Visitor(key) => match keys::verify(&key).await {
            Ok(()) => Json(json!({ "ok": true })).into_response(),
            Err(f) => failure(f.status(), f.code(), f.verify_message()),
        },
    }
}

/// Place a profile on the map. Deterministic, and needs no API key.
pub async fn place(Valid(input): Valid<PlaceRequest>) -> laravel::Result<Json<explore::Placement>> {
    let stances = into_stances(input.stances)?;
    Ok(Json(explore::place(dataset(), &stances)))
}

/// One conversation turn: the agent answers, its proposed scores are checked and merged, and the profile is
/// placed again. The conversation arrives with the request and is neither stored nor logged.
///
/// A visitor's own key, when sent, pays for the turn, even when the operator configured a key too. Without
/// one, the operator's key is used if there is one.
pub async fn chat(key: ProviderKey, Valid(input): Valid<ChatRequest>) -> laravel::Result<Response> {
    let mut stances = into_stances(input.stances)?;
    if input.messages.last().is_none_or(|m| m.role != "user") {
        invalid!(messages => "The last message must be from you.");
    }
    let window = explore::recent_window(&input.messages, |m| m.role == "user");
    let sent_by_visitor = input.messages.iter().filter(|m| m.role == "user").count();
    let visitor_messages = sent_by_visitor.max(input.visitor_messages.unwrap_or(0) as usize);
    if visitor_messages > explore::MAX_VISITOR_MESSAGES {
        return Ok(failure(422, "conversation_limit", &conversation_limit_message()));
    }
    let (latest, history) = window.split_last().expect("the window ends with the visitor's message");
    let visitor = match key {
        ProviderKey::Visitor(key) => Some(key),
        ProviderKey::Malformed => return Ok(failure(422, "malformed_key", MALFORMED_KEY)),
        ProviderKey::Missing if operator_key_configured() => None,
        ProviderKey::Missing => return Ok(failure(401, "key_required", KEY_REQUIRED)),
    };

    let ds = dataset();
    let before = explore::place(ds, &stances);
    let refining = input.refining.unwrap_or(false);
    let agent = ExplorerAgent::new(
        ds,
        &stances,
        &before,
        input.writeup.as_deref(),
        visitor_messages,
        refining,
    );
    let history = history
        .iter()
        .map(|m| {
            if m.role == "user" {
                Message::user(&m.content)
            } else {
                Message::assistant(&m.content)
            }
        })
        .collect();
    let mut prompt = agent.prompt(&latest.content).messages(history);
    if let Some(key) = &visitor {
        prompt = prompt.provider(key.anthropic());
    }
    let response = match prompt.await {
        Ok(response) => response,
        Err(error) => {
            let f = ProviderFailure::from_ai_error(&error);
            // The operator's account problems are not the visitor's to fix.
            return Ok(match (&visitor, f) {
                (Some(_), f) | (None, f @ (ProviderFailure::RateLimited | ProviderFailure::Overloaded)) => {
                    provider_failure(f)
                }
                (None, _) => failure(502, "provider_unavailable", NO_ANSWER),
            });
        }
    };
    let turn = response.output;

    // A reset is only proposed here; the browser clears nothing until the visitor confirms.
    let reset = explore::check_reset(ds, &stances, &turn.reset);
    // Quotes must come from the visitor's messages the model saw, or from quotes already on the profile.
    let mut said: Vec<&str> = window
        .iter()
        .filter(|m| m.role == "user")
        .map(|m| m.content.as_str())
        .collect();
    if let Some(n) = input.quotable {
        said.drain(..said.len().saturating_sub(n as usize));
    }
    let rejected = explore::apply_updates(ds, &mut stances, turn.updates, &said);
    // The reply, its next question and the write-up come back in the next request, so they must pass its limits:
    // the browser sends the reply and question as one guide message.
    // Text that recites the guide's rules is dropped: the reply is replaced, and the write-up stays as it was.
    let bounded = |t: &str, max: usize| t.trim().chars().take(max).collect::<String>();
    let mut next = explore::next_question(&turn.next_question).filter(|q| !echoes_rules(q));
    let reply = Some(bounded(&turn.reply, explore::MAX_REPLY_CHARS))
        .filter(|r| !r.is_empty())
        .map(|r| {
            if echoes_rules(&r) {
                OFF_TOPIC_REPLY.to_owned()
            } else {
                r
            }
        })
        .unwrap_or_else(|| {
            if next.is_some() {
                String::new()
            } else {
                EMPTY_REPLY.to_owned()
            }
        });
    let writeup = Some(bounded(&turn.writeup, explore::MAX_MESSAGE_CHARS))
        .filter(|w| !echoes_rules(w))
        .unwrap_or_else(|| input.writeup.clone().unwrap_or_default());

    // Once every axis is scored, the conversation ends with a wrap-up. After the visitor chooses to keep
    // refining, a new wrap-up comes only when the results changed meaningfully since the last one, and the
    // conversation stays open.
    let placement = explore::place(ds, &stances);
    let complete = explore::all_axes_scored(ds, &stances);
    let last = input.wrapped.map(|w| WrapUpSnapshot {
        matches: w.matches,
        scores: w.scores,
    });
    let wrap_up = complete && (!refining || last.is_none_or(|w| w.changed_meaningfully(&stances, &placement)));
    // A finished conversation asks nothing more; the wrap-up follows the reply instead.
    if wrap_up && !refining {
        next = None;
    }

    Ok(Json(json!({
        "reply": reply,
        "stances": stances,
        "next_question": next,
        "writeup": writeup,
        "rejected_updates": rejected,
        "complete": complete,
        "finished": wrap_up && !refining,
        "wrap_up": wrap_up.then(|| explore::wrap_up_text(&placement, refining)),
        "wrapped": wrap_up.then(|| WrapUpSnapshot::of(&stances, &placement)),
        "placement": placement,
        "reset": reset,
    }))
    .into_response())
}
