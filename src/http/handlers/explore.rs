use std::collections::BTreeMap;

use laravel::ai::{Agent, Message};
use laravel::prelude::*;
use laravel::validation::{Rule, Rules, invalid};
use serde_json::json;

use crate::ai::agents::{ExplorerAgent, available};
use crate::domain::dataset::dataset;
use crate::domain::explore::{self, Stance, Stances};

const UNAVAILABLE: &str = "Live AI chat is unavailable until ANTHROPIC_API_KEY is set in .env.";

/// A stance as the browser sends it. Limits match `explore::MAX_NOTE_CHARS`, `MAX_MESSAGE_CHARS` and `MAX_MESSAGES`.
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
    #[validate(required, max_items(24))]
    pub messages: Vec<ChatMessage>,
    pub stances: BTreeMap<String, StanceInput>,
    #[validate(max_length(2000))]
    pub writeup: Option<String>,
}

impl ChatRequest {
    async fn rules(&self, _request: &Request, rules: Rules) -> laravel::Result<Rules> {
        Ok(rules.field("stances", [axis_keys()]))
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

/// Whether live chat is configured. Never includes the key.
pub async fn status() -> Json<serde_json::Value> {
    Json(match available() {
        true => json!({ "available": true }),
        false => json!({ "available": false, "reason": UNAVAILABLE }),
    })
}

/// Place a profile on the map. Deterministic, and needs no API key.
pub async fn place(Valid(input): Valid<PlaceRequest>) -> laravel::Result<Json<explore::Placement>> {
    let stances = into_stances(input.stances)?;
    Ok(Json(explore::place(dataset(), &stances)))
}

/// One conversation turn: the agent answers, its proposed scores are checked and merged, and the profile is
/// placed again. The conversation arrives with the request and is neither stored nor logged.
pub async fn chat(Valid(input): Valid<ChatRequest>) -> laravel::Result<Response> {
    let mut stances = into_stances(input.stances)?;
    let Some((latest, history)) = input.messages.split_last().filter(|(m, _)| m.role == "user") else {
        invalid!(messages => "The last message must be from you.");
    };
    if !available() {
        let body = json!({ "available": false, "reason": UNAVAILABLE });
        return Ok((StatusCode::SERVICE_UNAVAILABLE, Json(body)).into_response());
    }

    let ds = dataset();
    let before = explore::place(ds, &stances);
    let agent = ExplorerAgent::new(ds, &stances, &before, input.writeup.as_deref());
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
    let Ok(response) = agent.prompt(&latest.content).messages(history).await else {
        let body = json!({ "message": "The AI service did not answer. Please try again in a moment." });
        return Ok((StatusCode::BAD_GATEWAY, Json(body)).into_response());
    };
    let turn = response.output;

    let user_text: Vec<&str> = input
        .messages
        .iter()
        .filter(|m| m.role == "user")
        .map(|m| m.content.as_str())
        .collect();
    let rejected = explore::apply_updates(ds, &mut stances, turn.updates, &user_text.join("\n"));
    let suggested_prompts: Vec<String> = turn
        .suggested_prompts
        .iter()
        .map(|p| p.trim().chars().take(200).collect::<String>())
        .filter(|p| !p.is_empty())
        .take(3)
        .collect();

    Ok(Json(json!({
        "reply": turn.reply.trim(),
        "stances": stances,
        "writeup": turn.writeup.trim(),
        "suggested_prompts": suggested_prompts,
        "placement": explore::place(ds, &stances),
        "rejected_updates": rejected,
    }))
    .into_response())
}
