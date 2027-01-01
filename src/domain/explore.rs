//! The personal-ideology explorer: a visitor's stances, where they sit among the dataset's
//! entities, and how AI-proposed scores are checked before they join the profile.
//!
//! Everything here is deterministic and stateless. A profile lives only in the visitor's browser
//! and arrives with each request.

use std::collections::{BTreeMap, HashSet};

use laravel::ai::Schema;
use serde::{Deserialize, Serialize};

use super::dataset::{Dataset, Family, Layer, RawEntity};
use super::vectors::{Entity, affinity, core_match, dim_diffs, distance, parse_entity, rank_against};

/// Longest message a visitor may send, in characters.
pub const MAX_MESSAGE_CHARS: usize = 2000;
/// Most messages (both sides) the model sees per turn: the latest visitor message and the turns just before
/// it. Older turns stay in the browser; the profile carries what they established.
pub const RECENT_MESSAGES: usize = 16;
/// Most messages a visitor may send in one conversation. A safety cap, far beyond what scoring every axis takes.
pub const MAX_VISITOR_MESSAGES: usize = 100;
/// Most messages one request may carry. The browser sends only the recent window; anything past it is trimmed.
pub const MAX_SENT_MESSAGES: usize = 2 * MAX_VISITOR_MESSAGES;
/// Longest next question the guide may ask, in characters.
pub const MAX_NEXT_CHARS: usize = 400;
/// How the browser joins a guide reply and its next question when it sends the conversation back, so the guide
/// sees what it asked. A reply is bounded to leave room for both inside [`MAX_MESSAGE_CHARS`].
pub const NEXT_PREFIX: &str = "\n\nNext: ";
/// Longest guide reply, in characters: what is left of a message after the next question and its prefix.
pub const MAX_REPLY_CHARS: usize = MAX_MESSAGE_CHARS - MAX_NEXT_CHARS - NEXT_PREFIX.len();
/// Longest quote or rationale kept on a stance, in characters.
pub const MAX_NOTE_CHARS: usize = 400;
/// Largest request body the explorer routes accept.
pub const MAX_BODY_BYTES: usize = 128 * 1024;

/// Uncertainty radius, in map units, with no axes scored and with every axis scored.
const RADIUS_WIDEST: f64 = 0.40;
const RADIUS_TIGHTEST: f64 = 0.07;

/// A visitor's stance on one axis, on the dataset's -2..2 scale.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Stance {
    pub score: f64,
    #[serde(default)]
    pub core: bool,
    /// The visitor's own words behind an AI-extracted score.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub quote: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rationale: Option<String>,
    /// The visitor set or changed this score themselves, so AI updates leave it alone.
    #[serde(default)]
    pub edited: bool,
}

/// Stances keyed by axis key (`Dimension::key`).
pub type Stances = BTreeMap<String, Stance>;

/// A score the AI proposes from what the visitor said. Never trusted as is: see [`apply_updates`].
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Schema)]
pub struct AxisScoreUpdate {
    /// The axis key exactly as listed in the instructions, like "redist".
    pub axis_id: String,
    /// -2 (the axis's negative pole) to 2 (its positive pole). Decimals are fine.
    pub score: f64,
    /// True only when the user said this issue is one of their top priorities.
    pub core: bool,
    /// The user's own words that support the score, copied verbatim from their messages.
    pub quote: String,
    /// One neutral sentence on why the quote supports this score.
    pub rationale: String,
}

/// Why a proposed score was not applied.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct RejectedUpdate {
    pub axis_id: String,
    pub reason: &'static str,
}

/// The messages the model sees: at most [`RECENT_MESSAGES`] from the end, starting with a visitor message, as
/// the Messages API expects. The caller has checked that the last message is the visitor's.
pub fn recent_window<M>(messages: &[M], is_user: impl Fn(&M) -> bool) -> &[M] {
    let mut start = messages.len().saturating_sub(RECENT_MESSAGES);
    while start + 1 < messages.len() && !is_user(&messages[start]) {
        start += 1;
    }
    &messages[start..]
}

/// Check stances a visitor sent: every key is an axis and every score is a finite number in range.
pub fn check_stances(ds: &Dataset, stances: &Stances) -> Result<(), (String, String)> {
    for (key, stance) in stances {
        if !ds.dimensions.iter().any(|d| &d.key == key) {
            return Err((format!("stances.{key}"), format!("\"{key}\" is not an axis.")));
        }
        if !stance.score.is_finite() || !(-2.0..=2.0).contains(&stance.score) {
            return Err((format!("stances.{key}.score"), "Scores run from -2 to 2.".to_owned()));
        }
    }
    Ok(())
}

/// Merge AI-proposed scores into the visitor's stances, keeping only those that hold up:
///
/// - the axis exists in the dataset and the score is a finite number (clamped to -2..2)
/// - the quote is non-empty and appears, near verbatim, within one of the visitor's own messages, or within
///   one quote already on the profile (stored quotes are the visitor's words from turns that have left the
///   recent window). The guide's words never count, and a quote cannot span two messages.
/// - the visitor has not edited that axis themselves
pub fn apply_updates(
    ds: &Dataset,
    stances: &mut Stances,
    updates: Vec<AxisScoreUpdate>,
    user_messages: &[&str],
) -> Vec<RejectedUpdate> {
    let sources: Vec<String> = user_messages
        .iter()
        .map(|m| normalize(m))
        .chain(stances.values().filter_map(|s| s.quote.as_deref()).map(normalize))
        .filter(|s| !s.is_empty())
        .collect();
    let sources: Vec<(&str, HashSet<&str>)> = sources.iter().map(|s| (s.as_str(), s.split(' ').collect())).collect();
    let mut rejected = Vec::new();
    for update in updates {
        let reject = |reason| RejectedUpdate {
            axis_id: update.axis_id.clone(),
            reason,
        };
        if !ds.dimensions.iter().any(|d| d.key == update.axis_id) {
            rejected.push(reject("unknown axis"));
            continue;
        }
        if !update.score.is_finite() {
            rejected.push(reject("score is not a number"));
            continue;
        }
        let quote = update.quote.trim();
        if quote.is_empty() {
            rejected.push(reject("missing quote"));
            continue;
        }
        if !sources.iter().any(|(said, words)| quoted_from(quote, said, words)) {
            rejected.push(reject("quote not found in the user's messages"));
            continue;
        }
        if stances.get(&update.axis_id).is_some_and(|s| s.edited) {
            rejected.push(reject("the user set this axis themselves"));
            continue;
        }
        stances.insert(
            update.axis_id.clone(),
            Stance {
                score: update.score.clamp(-2.0, 2.0),
                core: update.core,
                quote: Some(truncate(quote, MAX_NOTE_CHARS)),
                rationale: Some(truncate(update.rationale.trim(), MAX_NOTE_CHARS)).filter(|r| !r.is_empty()),
                edited: false,
            },
        );
    }
    rejected
}

/// Lowercase words separated by single spaces, so quotes match through punctuation and spacing.
fn normalize(text: &str) -> String {
    let mapped: String = text
        .chars()
        .map(|c| if c.is_alphanumeric() { c } else { ' ' })
        .collect();
    mapped.to_lowercase().split_whitespace().collect::<Vec<_>>().join(" ")
}

/// A quote counts when it appears in the user's words, or when at least 80% of its words do
/// (models drop filler words and fix typos when they quote).
fn quoted_from(quote: &str, said: &str, said_words: &HashSet<&str>) -> bool {
    let quote = normalize(quote);
    if quote.is_empty() {
        return false;
    }
    if format!(" {said} ").contains(&format!(" {quote} ")) {
        return true;
    }
    let words: Vec<&str> = quote.split(' ').collect();
    let found = words.iter().filter(|w| said_words.contains(*w)).count();
    words.len() >= 3 && found * 5 >= words.len() * 4
}

fn truncate(text: &str, max: usize) -> String {
    text.chars().take(max).collect()
}

/// One axis where the visitor and a match agree or differ, on the -2..2 scale.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct AxisNote {
    pub axis: String,
    pub label: String,
    pub you: f64,
    pub them: f64,
}

/// How many of an ideology's defining tenets the visitor shares, with the axes they miss.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct CoreSummary {
    pub total: usize,
    pub hit: usize,
    pub misses: Vec<String>,
}

/// A nearby entity, with where the visitor agrees with it and where they differ.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Match {
    pub id: String,
    pub label: String,
    pub layer: Layer,
    pub family: Family,
    pub distance: f64,
    pub affinity: f64,
    pub agreements: Vec<AxisNote>,
    pub differences: Vec<AxisNote>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub core_match: Option<CoreSummary>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct UncoveredAxis {
    pub key: String,
    pub label: String,
    pub group: String,
}

/// Where a profile sits. The map itself never moves: the browser places the visitor from
/// `anchor_distances`, as it places politicians and policies.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Placement {
    pub scored_axes: usize,
    pub total_axes: usize,
    pub coverage: f64,
    /// Radius of the "rough area" around the visitor's point, in map units.
    pub uncertainty_radius: f64,
    /// Stance distance to every anchor (ideologies and descriptor terms), in dataset order.
    pub anchor_distances: Vec<f64>,
    pub closest_ideologies: Vec<Match>,
    pub closest_figures: Vec<Match>,
    pub closest_groups: Vec<Match>,
    pub uncovered_axes: Vec<UncoveredAxis>,
}

/// The visitor as an entity, scored with the same parser as the dataset.
pub fn profile_entity(ds: &Dataset, stances: &Stances) -> Entity {
    let v: Vec<String> = ds
        .dimensions
        .iter()
        .map(|d| match stances.get(&d.key) {
            Some(s) => format!("{}{}", s.score, if s.core { "*" } else { "" }),
            None => ".".to_owned(),
        })
        .collect();
    let raw = RawEntity {
        id: "you".to_owned(),
        label: "You (approximate)".to_owned(),
        layer: Layer::UsCommentator,
        family: Family::CrossCutting,
        v: v.join(" "),
        summary: String::new(),
        usage: None,
        aka: None,
        figures: None,
        pejorative: None,
        confidence: None,
        role: None,
        years: None,
        share: None,
        extra: None,
    };
    parse_entity(raw, ds.dimensions.len()).expect("stances are checked before placement")
}

/// The rough area's radius: wide when few axes are scored, tightening smoothly to
/// [`RADIUS_TIGHTEST`] as coverage reaches every axis.
pub fn uncertainty_radius(coverage: f64) -> f64 {
    let open = (1.0 - coverage.clamp(0.0, 1.0)).powi(2);
    RADIUS_TIGHTEST + (RADIUS_WIDEST - RADIUS_TIGHTEST) * open
}

/// Place a profile among the dataset's entities.
pub fn place(ds: &Dataset, stances: &Stances) -> Placement {
    let you = profile_entity(ds, stances);
    let total_axes = ds.dimensions.len();
    let scored_axes = you.w.iter().filter(|&&w| w > 0.0).count();
    let coverage = scored_axes as f64 / total_axes as f64;

    let matches = |layers: &[Layer], n: usize| -> Vec<Match> {
        let pool = ds.entities.iter().filter(|e| layers.contains(&e.raw.layer));
        rank_against(&you, pool)
            .into_iter()
            .take(n)
            .map(|r| describe_match(ds, &you, r.entity, r.d))
            .collect()
    };

    Placement {
        scored_axes,
        total_axes,
        coverage,
        uncertainty_radius: uncertainty_radius(coverage),
        anchor_distances: ds.anchors().map(|a| distance(&you, a)).collect(),
        closest_ideologies: matches(&[Layer::Ideology], 5),
        closest_figures: matches(&Layer::PEOPLE, 5),
        closest_groups: matches(&[Layer::Group], 3),
        uncovered_axes: ds
            .dimensions
            .iter()
            .filter(|d| !stances.contains_key(&d.key))
            .map(|d| UncoveredAxis {
                key: d.key.clone(),
                label: d.label.clone(),
                group: d.group.clone(),
            })
            .collect(),
    }
}

fn describe_match(ds: &Dataset, you: &Entity, them: &Entity, d: f64) -> Match {
    let note = |i: usize, a: f64, b: f64| AxisNote {
        axis: ds.dimensions[i].key.clone(),
        label: ds.dimensions[i].label.clone(),
        you: a * 2.0,
        them: b * 2.0,
    };
    // The same thresholds as the Compare view: within a quarter of the scale agrees, three quarters apart differs.
    let mut diffs = dim_diffs(you, them);
    diffs.sort_by(|x, y| x.diff.total_cmp(&y.diff));
    let agreements = diffs
        .iter()
        .filter(|d| d.diff <= 0.25)
        .take(3)
        .map(|d| note(d.i, d.a, d.b))
        .collect();
    let differences = diffs
        .iter()
        .rev()
        .filter(|d| d.diff >= 0.75)
        .take(3)
        .map(|d| note(d.i, d.a, d.b))
        .collect();
    let core = (them.raw.layer == Layer::Ideology)
        .then(|| core_match(you, them))
        .filter(|cm| cm.total > 0)
        .map(|cm| CoreSummary {
            total: cm.total,
            hit: cm.hit,
            misses: cm.misses.iter().map(|&i| ds.dimensions[i].key.clone()).collect(),
        });
    Match {
        id: them.raw.id.clone(),
        label: them.raw.label.clone(),
        layer: them.raw.layer,
        family: them.raw.family,
        distance: d,
        affinity: affinity(d),
        agreements,
        differences,
        core_match: core,
    }
}

/// A score has to move this far since the last wrap-up before a new one is offered while refining.
pub const WRAP_UP_SCORE_SHIFT: f64 = 1.0;
/// How many closest ideologies a wrap-up names, and the ones a later change is measured against.
pub const WRAP_UP_MATCHES: usize = 3;

/// Whether every axis in the dataset has a score.
pub fn all_axes_scored(ds: &Dataset, stances: &Stances) -> bool {
    ds.dimensions.iter().all(|d| stances.contains_key(&d.key))
}

/// The closest ideologies a wrap-up names, by id.
pub fn wrap_up_matches(placement: &Placement) -> Vec<String> {
    placement
        .closest_ideologies
        .iter()
        .take(WRAP_UP_MATCHES)
        .map(|m| m.id.clone())
        .collect()
}

/// What the visitor's results were at the last wrap-up, which the browser keeps and sends back while refining.
#[derive(Debug, Clone, Default, PartialEq, Deserialize, Serialize)]
pub struct WrapUpSnapshot {
    pub matches: Vec<String>,
    pub scores: BTreeMap<String, f64>,
}

impl WrapUpSnapshot {
    pub fn of(stances: &Stances, placement: &Placement) -> Self {
        Self {
            matches: wrap_up_matches(placement),
            scores: stances.iter().map(|(k, s)| (k.clone(), s.score)).collect(),
        }
    }

    /// Whether the results changed enough since this snapshot to offer a new wrap-up: the closest ideologies
    /// changed, or a score moved by at least [`WRAP_UP_SCORE_SHIFT`].
    pub fn changed_meaningfully(&self, stances: &Stances, placement: &Placement) -> bool {
        let mut then = self.matches.clone();
        let mut now = wrap_up_matches(placement);
        then.sort();
        now.sort();
        then != now
            || stances.iter().any(|(k, s)| {
                self.scores
                    .get(k)
                    .is_none_or(|was| (s.score - was).abs() >= WRAP_UP_SCORE_SHIFT - 1e-9)
            })
    }
}

/// The closest ideologies with their affinities, such as "Liberal (US) (84%), Progressive (80%) and Left (78%)".
pub fn closest_text(placement: &Placement) -> String {
    let names: Vec<String> = placement
        .closest_ideologies
        .iter()
        .take(WRAP_UP_MATCHES)
        .map(|m| format!("{} ({:.0}%)", m.label, m.affinity * 100.0))
        .collect();
    match names.as_slice() {
        [] => "none yet".to_owned(),
        [one] => one.clone(),
        [rest @ .., last] => format!("{} and {last}", rest.join(", ")),
    }
}

/// A short, neutral wrap-up from the placement alone: the closest ideologies, where the visitor differs from
/// the closest one, and where to look next. `refining` words it as an update rather than an ending.
pub fn wrap_up_text(placement: &Placement, refining: bool) -> String {
    let names = closest_text(placement);
    let opening = if refining {
        format!("Your results have shifted. Your closest ideologies are now {names}.")
    } else {
        format!("That covers every axis on the map, so here is a rough wrap-up. Your closest ideologies are {names}.")
    };
    let differ = placement
        .closest_ideologies
        .first()
        .filter(|m| !m.differences.is_empty())
        .map(|m| {
            let axes: Vec<&str> = m.differences.iter().take(2).map(|d| d.label.as_str()).collect();
            format!(" You differ most from {} on {}.", m.label, axes.join(" and "))
        })
        .unwrap_or_default();
    format!(
        "{opening}{differ} This is approximate and based only on what you said. Review your scores in the profile, \
         change any that feel off, or see your rough area on the map."
    )
}

/// A reset the guide proposed because the visitor asked for one. The browser asks the visitor to confirm before
/// anything is cleared, and it never touches the visitor's API key.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(tag = "scope", rename_all = "lowercase")]
pub enum ResetProposal {
    /// Clear the scores, write-up and conversation.
    All,
    /// Clear the scores and write-up; the conversation goes on.
    Scores,
    /// Forget these axes only.
    Axes { axes: Vec<String> },
}

/// Check the guide's proposed reset: "all", "scores", or axis keys the visitor has a score on. "all" wins over
/// "scores", which wins over axes; unknown words and axes are dropped. `None` when nothing is left to clear.
pub fn check_reset(ds: &Dataset, stances: &Stances, requested: &[String]) -> Option<ResetProposal> {
    let words: Vec<String> = requested.iter().map(|w| w.trim().to_lowercase()).collect();
    if words.iter().any(|w| w == "all") {
        return Some(ResetProposal::All);
    }
    if stances.is_empty() {
        return None;
    }
    if words.iter().any(|w| w == "scores") {
        return Some(ResetProposal::Scores);
    }
    let axes: Vec<String> = ds
        .dimensions
        .iter()
        .filter(|d| stances.contains_key(&d.key) && words.contains(&d.key.to_lowercase()))
        .map(|d| d.key.clone())
        .collect();
    (!axes.is_empty()).then_some(ResetProposal::Axes { axes })
}

/// The guide's next question, checked: trimmed, without a "Next:" label the model may have added (the site adds
/// its own), within [`MAX_NEXT_CHARS`]. `None` when it is empty, or when it lists lettered or numbered options
/// such as "(A) … (B) …": the guide asks open questions the visitor answers in their own words, and a menu of
/// answers leads them. The reply still shows without it.
pub fn next_question(raw: &str) -> Option<String> {
    let mut q = raw.trim();
    while let Some(rest) = q
        .get(..5)
        .filter(|p| p.eq_ignore_ascii_case("next:"))
        .map(|_| q[5..].trim_start())
    {
        q = rest;
    }
    Some(truncate(q.trim(), MAX_NEXT_CHARS)).filter(|q| !q.is_empty() && option_markers(q) < 2)
}

/// How many answer options `q` labels the way a multiple-choice question does: "(A)", "(b)" or "(1)" anywhere,
/// or "A)" and "1." at the start of a word.
fn option_markers(q: &str) -> usize {
    let b = q.as_bytes();
    let label = |c: u8| matches!(c, b'A'..=b'F' | b'a'..=b'f' | b'1'..=b'6');
    let word_start = |i: usize| i == 0 || b[i - 1].is_ascii_whitespace() || b[i - 1] == b':';
    (0..b.len())
        .filter(|&i| {
            let next = |k: usize| b.get(i + k).copied();
            let spaced = |k: usize| next(k).is_none_or(|c| c.is_ascii_whitespace());
            (b[i] == b'(' && next(1).is_some_and(label) && next(2) == Some(b')'))
                || (word_start(i)
                    && label(b[i])
                    && (next(1) == Some(b')') || (b[i].is_ascii_digit() && next(1) == Some(b'.')))
                    && spaced(2))
        })
        .count()
}
