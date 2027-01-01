//! Glossary pages: one page per entry at `/glossary/{slug}`, for every entity in the dataset and every
//! glossary-only term in `data/vocabulary.json`.
//!
//! Slugs are computed here, once, and sent to the browser with the page, so the server's routing and the
//! links the browser draws always agree. A slug is the entry's label in lowercase ASCII: accented letters
//! lose their accents, every other run of non-alphanumeric characters becomes one hyphen, and leading and
//! trailing hyphens are dropped ("Raúl Castro" is `raul-castro`, "$15+ federal minimum wage" is
//! `15-federal-minimum-wage`). Entries are taken in a fixed order: ideologies and descriptor terms, people,
//! policies and electorate groups in file order, then glossary-only terms in file order. When a slug is
//! already taken, the later entry gets its kind appended (`-person`, `-policy`, `-term`, …), then `-2`,
//! `-3`, … until it is free. A label with no letters or digits falls back to the entry's id.

use std::collections::{BTreeMap, HashMap};
use std::sync::LazyLock;

use serde::Deserialize;

use super::dataset::{Dataset, Layer, dataset};

/// One glossary page.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Entry {
    pub id: String,
    pub label: String,
    pub slug: String,
    /// The entry's definition, as its glossary page shows it.
    pub summary: String,
}

#[derive(Debug)]
pub struct Glossary {
    entries: Vec<Entry>,
    by_slug: HashMap<String, usize>,
}

#[derive(Deserialize)]
struct Vocabulary {
    terms: Vec<Term>,
}

#[derive(Deserialize)]
struct Term {
    id: String,
    label: String,
    summary: String,
}

/// The glossary of the bundled dataset and `data/vocabulary.json`.
pub fn glossary() -> &'static Glossary {
    static GLOSSARY: LazyLock<Glossary> = LazyLock::new(|| {
        let vocab: Vocabulary = serde_json::from_str(include_str!("../../data/vocabulary.json"))
            .unwrap_or_else(|error| panic!("data/vocabulary.json: {error}"));
        let terms = vocab.terms.into_iter().map(|t| (t.id, t.label, t.summary));
        Glossary::new(dataset(), terms)
    });
    &GLOSSARY
}

impl Glossary {
    /// Every entity of `ds`, then the glossary-only `terms` as `(id, label, summary)`, each with a unique slug.
    pub fn new(ds: &Dataset, terms: impl IntoIterator<Item = (String, String, String)>) -> Self {
        let kind = |layer: Layer| match layer {
            Layer::Ideology => "ideology",
            Layer::Descriptor => "descriptor",
            Layer::UsOfficeholder | Layer::UsCommentator | Layer::UsHistorical | Layer::International => "person",
            Layer::Policy => "policy",
            Layer::Group => "group",
        };
        let all = ds
            .entities
            .iter()
            .map(|e| {
                (
                    e.raw.id.clone(),
                    e.raw.label.clone(),
                    e.raw.summary.clone(),
                    kind(e.raw.layer),
                )
            })
            .chain(
                terms
                    .into_iter()
                    .map(|(id, label, summary)| (id, label, summary, "term")),
            );

        let mut entries = Vec::new();
        let mut by_slug = HashMap::new();
        for (id, label, summary, kind) in all {
            let base = Some(slugify(&label))
                .filter(|s| !s.is_empty())
                .unwrap_or_else(|| slugify(&id));
            let mut slug = base.clone();
            if by_slug.contains_key(&slug) {
                slug = format!("{base}-{kind}");
            }
            let mut n = 2;
            while by_slug.contains_key(&slug) {
                slug = format!("{base}-{kind}-{n}");
                n += 1;
            }
            by_slug.insert(slug.clone(), entries.len());
            entries.push(Entry {
                id,
                label,
                slug,
                summary,
            });
        }
        Self { entries, by_slug }
    }

    pub fn entries(&self) -> &[Entry] {
        &self.entries
    }

    /// The entry a `/glossary/{slug}` page shows.
    pub fn by_slug(&self, slug: &str) -> Option<&Entry> {
        self.by_slug.get(slug).map(|&i| &self.entries[i])
    }

    /// The slug of the entry with this id.
    pub fn slug_of(&self, id: &str) -> Option<&str> {
        self.entries.iter().find(|e| e.id == id).map(|e| e.slug.as_str())
    }

    /// Entry id to slug, as the browser receives it.
    pub fn slugs(&self) -> BTreeMap<&str, &str> {
        self.entries.iter().map(|e| (e.id.as_str(), e.slug.as_str())).collect()
    }
}

/// A label as a URL slug: lowercase ASCII letters and digits in runs joined by single hyphens.
pub fn slugify(label: &str) -> String {
    let mut out = String::new();
    let mut gap = false;
    for c in label.chars().flat_map(char::to_lowercase) {
        match fold(c) {
            Some(c) => {
                if gap && !out.is_empty() {
                    out.push('-');
                }
                gap = false;
                out.push(c);
            }
            None => gap = true,
        }
    }
    out
}

/// A lowercase letter or digit as ASCII, without its accent, or `None` for anything else.
fn fold(c: char) -> Option<char> {
    if c.is_ascii_lowercase() || c.is_ascii_digit() {
        return Some(c);
    }
    let plain = match c {
        'à'..='å' | 'ā' | 'ă' | 'ą' => 'a',
        'ç' | 'ć' | 'č' => 'c',
        'ď' | 'đ' => 'd',
        'è'..='ë' | 'ē' | 'ė' | 'ę' | 'ě' => 'e',
        'ğ' => 'g',
        'ì'..='ï' | 'ī' | 'į' | 'ı' => 'i',
        'ł' | 'ľ' => 'l',
        'ñ' | 'ń' | 'ň' => 'n',
        'ò'..='ö' | 'ø' | 'ō' | 'ő' => 'o',
        'ř' => 'r',
        'ś' | 'ş' | 'š' => 's',
        'ţ' | 'ť' => 't',
        'ù'..='ü' | 'ū' | 'ů' | 'ű' => 'u',
        'ý' | 'ÿ' => 'y',
        'ź' | 'ż' | 'ž' => 'z',
        _ => return None,
    };
    Some(plain)
}
