//! The glossary's pages. Every entry on the map and every glossary-only term in `data/vocabulary.json` has its
//! own page at `/glossary/{slug}`. Slugs are authored in the data, so a page keeps its address when a label
//! changes; an entry's id still finds its page.

use std::collections::HashMap;
use std::sync::LazyLock;

use serde::Deserialize;

use crate::domain::dataset::{Dataset, dataset};

/// One page of the glossary.
#[derive(Debug, Clone)]
pub struct Entry {
    pub id: String,
    pub label: String,
    pub slug: String,
}

/// Where a glossary address leads.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Lookup<'a> {
    /// The address is the entry's page.
    Page(&'a str),
    /// The address names the entry another way, by its id: its page is at this slug.
    Moved(&'a str),
}

#[derive(Debug)]
pub struct Glossary {
    entries: Vec<Entry>,
    by_slug: HashMap<String, usize>,
    by_id: HashMap<String, usize>,
}

#[derive(Deserialize)]
struct Vocabulary {
    terms: Vec<Term>,
}

#[derive(Deserialize)]
struct Term {
    id: String,
    label: String,
    slug: String,
}

/// The bundled glossary: the dataset's entries, then the glossary-only terms.
pub fn glossary() -> &'static Glossary {
    static GLOSSARY: LazyLock<Glossary> = LazyLock::new(|| {
        Glossary::new(dataset(), include_str!("../../data/vocabulary.json")).unwrap_or_else(|error| panic!("{error}"))
    });
    &GLOSSARY
}

/// A slug is lowercase ASCII letters and digits in words joined by single hyphens, such as `marco-rubio`.
pub fn is_slug(s: &str) -> bool {
    !s.is_empty()
        && s.split('-')
            .all(|w| !w.is_empty() && w.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit()))
}

impl Glossary {
    /// Every slug must be well formed and name one entry.
    pub fn new(ds: &Dataset, vocabulary: &str) -> Result<Self, String> {
        let vocabulary: Vocabulary =
            serde_json::from_str(vocabulary).map_err(|error| format!("vocabulary.json: {error}"))?;
        let entries: Vec<Entry> = ds
            .entities
            .iter()
            .map(|e| Entry {
                id: e.raw.id.clone(),
                label: e.raw.label.clone(),
                slug: e.raw.slug.clone(),
            })
            .chain(vocabulary.terms.into_iter().map(|t| Entry {
                id: t.id,
                label: t.label,
                slug: t.slug,
            }))
            .collect();
        let mut by_slug = HashMap::new();
        let mut by_id = HashMap::new();
        for (i, e) in entries.iter().enumerate() {
            if !is_slug(&e.slug) {
                return Err(format!("{}: \"{}\" is not a slug", e.id, e.slug));
            }
            if let Some(other) = by_slug.insert(e.slug.clone(), i) {
                return Err(format!(
                    "{} and {} share the slug \"{}\"",
                    entries[other].id, e.id, e.slug
                ));
            }
            if by_id.insert(e.id.clone(), i).is_some() {
                return Err(format!("duplicate glossary id \"{}\"", e.id));
            }
        }
        Ok(Self {
            entries,
            by_slug,
            by_id,
        })
    }

    pub fn entries(&self) -> &[Entry] {
        &self.entries
    }

    /// The entry a slug or an id names. `None` when it names nothing.
    pub fn lookup(&self, key: &str) -> Option<Lookup<'_>> {
        if let Some(&i) = self.by_slug.get(key) {
            return Some(Lookup::Page(&self.entries[i].slug));
        }
        self.by_id
            .get(key)
            .map(|&i| Lookup::Moved(self.entries[i].slug.as_str()))
    }
}
