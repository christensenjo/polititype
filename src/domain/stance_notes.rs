//! Per-axis stance write-ups, loaded from `data/stance-notes/*.json`.
//!
//! Each file maps an entity id to its notes by axis key. The notes are split across several files so
//! separate branches can each write one without merge conflicts; an entity's notes live in exactly one file.

use std::collections::HashMap;
use std::fmt;

use serde::{Deserialize, Serialize};

use super::dataset::Dataset;

/// One entity's stance on one axis, in prose.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct StanceNote {
    pub text: String,
    /// An https page that backs the note.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub source: Option<String>,
    /// The note is inferred from the entity's broader record, not a direct statement on this axis.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub inferred: Option<bool>,
}

/// The JSON sources of the stance notes, one string per file in `data/stance-notes/`.
#[derive(Debug, Clone, Copy)]
pub struct StanceNotesSources<'a> {
    pub ideologies: &'a str,
    pub policies: &'a str,
    pub people_us_1: &'a str,
    pub people_us_2: &'a str,
    pub people_new: &'a str,
    pub people_intl: &'a str,
    pub electorate: &'a str,
}

impl StanceNotesSources<'static> {
    /// The files in `data/stance-notes/`, compiled into the binary.
    pub const BUNDLED: Self = Self {
        ideologies: include_str!("../../data/stance-notes/ideologies.json"),
        policies: include_str!("../../data/stance-notes/policies.json"),
        people_us_1: include_str!("../../data/stance-notes/people-us-1.json"),
        people_us_2: include_str!("../../data/stance-notes/people-us-2.json"),
        people_new: include_str!("../../data/stance-notes/people-new.json"),
        people_intl: include_str!("../../data/stance-notes/people-intl.json"),
        electorate: include_str!("../../data/stance-notes/electorate.json"),
    };
}

#[derive(Debug, Clone, PartialEq)]
pub struct StanceNotesError(String);

impl fmt::Display for StanceNotesError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.0)
    }
}

impl std::error::Error for StanceNotesError {}

type FileNotes = HashMap<String, HashMap<String, StanceNote>>;

/// The validated stance notes, by entity id and axis key.
#[derive(Debug, Clone, Default)]
pub struct StanceNotes {
    notes: FileNotes,
}

impl StanceNotes {
    /// Parse and validate the notes against `dataset`: each entity is known and appears in one file only, and
    /// each note is on a known axis the entity has a stance on, with non-empty text and an optional https source.
    pub fn from_sources(dataset: &Dataset, sources: StanceNotesSources<'_>) -> Result<Self, StanceNotesError> {
        let files = [
            ("ideologies.json", sources.ideologies),
            ("policies.json", sources.policies),
            ("people-us-1.json", sources.people_us_1),
            ("people-us-2.json", sources.people_us_2),
            ("people-new.json", sources.people_new),
            ("people-intl.json", sources.people_intl),
            ("electorate.json", sources.electorate),
        ];
        let axes: HashMap<&str, usize> = dataset
            .dimensions
            .iter()
            .enumerate()
            .map(|(i, d)| (d.key.as_str(), i))
            .collect();

        let mut notes = FileNotes::new();
        let mut owner = HashMap::<String, &str>::new();
        for (file, json) in files {
            let err = |message: String| StanceNotesError(format!("stance-notes/{file}: {message}"));
            let parsed: FileNotes = serde_json::from_str(json).map_err(|error| err(error.to_string()))?;
            for (id, by_axis) in parsed {
                let entity = dataset
                    .entity(&id)
                    .ok_or_else(|| err(format!("unknown entity \"{id}\"")))?;
                if let Some(other) = owner.insert(id.clone(), file) {
                    return Err(err(format!("\"{id}\" already has notes in {other}")));
                }
                for (key, note) in &by_axis {
                    let &i = axes
                        .get(key.as_str())
                        .ok_or_else(|| err(format!("{id}: unknown axis \"{key}\"")))?;
                    if entity.vals[i].is_none() {
                        return Err(err(format!("{id}: note on \"{key}\", where it has no stance")));
                    }
                    if note.text.trim().is_empty() {
                        return Err(err(format!("{id}: empty note on \"{key}\"")));
                    }
                    if let Some(url) = &note.source
                        && !is_https_url(url)
                    {
                        return Err(err(format!("{id}: bad source on \"{key}\": {url}")));
                    }
                }
                notes.insert(id, by_axis);
            }
        }
        Ok(Self { notes })
    }

    pub fn get(&self, entity_id: &str, axis_key: &str) -> Option<&StanceNote> {
        self.notes.get(entity_id)?.get(axis_key)
    }
}

/// A plain https URL to a page: a dotted host of ASCII letters, digits, dots and hyphens, a non-empty path, and
/// no character a URL must escape. The same rules `data/read-more.json` follows.
fn is_https_url(url: &str) -> bool {
    let Some(rest) = url.strip_prefix("https://") else {
        return false;
    };
    let (host, path) = rest.split_once('/').unwrap_or((rest, ""));
    host.contains('.')
        && host
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'.' || b == b'-')
        && !path.is_empty()
        && url
            .bytes()
            .all(|b| b.is_ascii_graphic() && !b"\"<>\\^`{|}#".contains(&b))
}
