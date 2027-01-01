//! Share links: a result as a short code in the URL, `/r/{code}`.
//!
//! A code is `v1-` and 12 base64url characters. It holds one rounded score per axis and nothing else: no quotes,
//! write-up, conversation or key. `resources/js/lib/share.ts` writes the same codes in the browser, and
//! `tests/fixtures/share-codes.json` holds the codes both must produce.

use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use serde::Serialize;

use super::explore::{Stance, Stances};

/// The axes of a v1 code, in order. Frozen: links already shared depend on it, so a change to the dataset's axes
/// needs a new version, not an edit here.
pub const V1_AXES: [&str; 27] = [
    "redist", "reg", "owner", "welfare", "labor", "protect", "immig", "lgbt", "abort", "race", "relig", "guns",
    "police", "hawk", "multi", "nation", "civlib", "central", "popul", "climate", "trad", "radical", "demo", "corp",
    "speech", "expert", "ethno",
];

/// Each axis is one base-6 digit: 0 for no stance, then 1 to 5 for -2 to +2.
const STATES: u128 = 6;
/// 72 bits, the fewest whole bytes that hold 6^27 values.
const CODE_BYTES: usize = 9;
/// Longest display name on a shared result, in characters.
pub const MAX_NAME_CHARS: usize = 40;

/// Why a code could not be read. The page explains it in `SharedNotice`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum ShareError {
    Invalid,
    UnsupportedVersion,
}

/// The v1 code for a profile: the digits as one big-endian number, the first axis most significant. Scores are
/// clamped to -2..2 and rounded, halves away from zero. `None` when no axis is scored.
pub fn encode(stances: &Stances) -> Option<String> {
    let value = V1_AXES.iter().fold(0, |value, axis| {
        let digit = stances
            .get(*axis)
            .map_or(0, |s| (s.score.clamp(-2.0, 2.0).round() + 3.0) as u128);
        value * STATES + digit
    });
    let bytes = value.to_be_bytes();
    (value > 0).then(|| format!("v1-{}", URL_SAFE_NO_PAD.encode(&bytes[bytes.len() - CODE_BYTES..])))
}

/// The stances a code holds. Every valid code names at least one score, and each profile has exactly one code.
pub fn decode(code: &str) -> Result<Stances, ShareError> {
    let (version, payload) = code.split_once('-').ok_or(ShareError::Invalid)?;
    if version != "v1" {
        let number = version.strip_prefix('v').unwrap_or_default();
        let versioned = !number.is_empty() && number.bytes().all(|b| b.is_ascii_digit());
        return Err(if versioned {
            ShareError::UnsupportedVersion
        } else {
            ShareError::Invalid
        });
    }
    let payload: [u8; CODE_BYTES] = URL_SAFE_NO_PAD
        .decode(payload)
        .ok()
        .and_then(|bytes| bytes.try_into().ok())
        .ok_or(ShareError::Invalid)?;
    let mut value = payload.iter().fold(0, |value, &byte| value << 8 | u128::from(byte));
    let mut stances = Stances::new();
    for axis in V1_AXES.iter().rev() {
        let digit = (value % STATES) as u8;
        value /= STATES;
        if digit > 0 {
            let stance = Stance {
                score: f64::from(digit) - 3.0,
                core: false,
                quote: None,
                rationale: None,
                edited: false,
            };
            stances.insert((*axis).to_owned(), stance);
        }
    }
    // What is left over is past the largest profile.
    if value > 0 || stances.is_empty() {
        return Err(ShareError::Invalid);
    }
    Ok(stances)
}

/// The display name from a link, safe to show: no control characters, trimmed, at most [`MAX_NAME_CHARS`].
pub fn clean_name(raw: &str) -> Option<String> {
    let name: String = raw.chars().filter(|c| !c.is_control()).collect();
    let name: String = name.trim().chars().take(MAX_NAME_CHARS).collect();
    Some(name.trim_end().to_owned()).filter(|n| !n.is_empty())
}

/// Whose result it is, as `sharedTitle` in `resources/js/lib/share.ts` words it.
pub fn shared_title(name: Option<&str>) -> String {
    name.map_or_else(|| "Shared result".to_owned(), |n| format!("{n}’s result"))
}
