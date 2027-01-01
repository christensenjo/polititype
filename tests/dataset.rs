use app::domain::dataset::{Dataset, Sources, dataset};
use app::domain::glossary::{Glossary, glossary};
use app::domain::stance_notes::{StanceNotes, StanceNotesSources};
use app::domain::vectors::distance;
use serde_json::{Value, json};

#[test]
fn every_entity_scores_every_axis() {
    let ds = dataset();
    let dims = ds.dimensions.len();
    assert!(ds.entities.iter().all(|e| e.vals.len() == dims && e.w.len() == dims));
}

/// Owned copies of the bundled JSON, edited by each test.
struct Files {
    dimensions: Value,
    ideologies: Value,
    people: Value,
    policies: Value,
    electorate: Value,
}

impl Files {
    fn bundled() -> Self {
        let parse = |s: &str| serde_json::from_str::<Value>(s).unwrap();
        let b = Sources::BUNDLED;
        Self {
            dimensions: parse(b.dimensions),
            ideologies: parse(b.ideologies),
            people: parse(b.people),
            policies: parse(b.policies),
            electorate: parse(b.electorate),
        }
    }

    fn entity_lists(&mut self) -> [&mut Vec<Value>; 4] {
        [
            self.ideologies.as_array_mut().unwrap(),
            self.people.as_array_mut().unwrap(),
            self.policies.as_array_mut().unwrap(),
            self.electorate["groups"].as_array_mut().unwrap(),
        ]
    }

    fn load(&self) -> Result<Dataset, String> {
        let [d, i, p, o, e] = [
            &self.dimensions,
            &self.ideologies,
            &self.people,
            &self.policies,
            &self.electorate,
        ]
        .map(Value::to_string);
        Dataset::from_sources(Sources {
            dimensions: &d,
            ideologies: &i,
            people: &p,
            policies: &o,
            electorate: &e,
        })
        .map_err(|error| error.to_string())
    }
}

fn add_axis(files: &mut Files) {
    files.dimensions.as_array_mut().unwrap().push(json!({
        "key": "experimental", "label": "Experimental axis", "group": "Power & identity",
        "neg": "Less", "pos": "More", "short": ["less", "more"],
    }));
}

#[test]
fn a_new_axis_needs_only_data_changes() {
    let mut files = Files::bundled();
    add_axis(&mut files);
    for list in files.entity_lists() {
        for e in list.iter_mut() {
            let v = format!("{} | .", e["v"].as_str().unwrap());
            e["v"] = Value::String(v);
        }
    }
    let extended = files.load().unwrap();
    let ds = dataset();
    assert_eq!(extended.dimensions.len(), ds.dimensions.len() + 1);

    // An axis nobody takes a stance on changes no distance.
    let (a, b) = (
        extended.entity("socdem").unwrap(),
        extended.entity("libertarian").unwrap(),
    );
    assert_eq!(
        distance(a, b),
        distance(ds.entity("socdem").unwrap(), ds.entity("libertarian").unwrap())
    );
}

#[test]
fn an_entity_missing_a_score_is_rejected() {
    let mut files = Files::bundled();
    add_axis(&mut files);
    let error = files.load().unwrap_err();
    let dims = dataset().dimensions.len();
    assert!(
        error.contains(&format!("expected {} scores, got {dims}", dims + 1)),
        "{error}"
    );
}

#[test]
fn out_of_range_scores_and_duplicate_ids_are_rejected() {
    let mut files = Files::bundled();
    let first = &mut files.policies.as_array_mut().unwrap()[0];
    let v = first["v"].as_str().unwrap().replacen('1', "3", 1);
    first["v"] = Value::String(v);
    assert!(files.load().unwrap_err().contains("bad score \"3\""));

    let mut files = Files::bundled();
    let mut copy = files.ideologies[0].clone();
    copy["layer"] = json!("us-officeholder");
    files.people.as_array_mut().unwrap().push(copy);
    assert!(files.load().unwrap_err().contains("people.json: duplicate id \"left\""));
}

/// Every linked form in data/vocabulary.json points at a real entry, and no form points at two.
#[test]
fn vocabulary_links_name_real_entries() {
    let vocab: Value = serde_json::from_str(include_str!("../data/vocabulary.json")).unwrap();
    let ds = dataset();
    let mut targets = std::collections::HashMap::<String, String>::new();
    let mut claim = |form: &str, to: &str| {
        assert!(!form.trim().is_empty(), "empty form for {to}");
        if let Some(other) = targets.insert(form.to_owned(), to.to_owned()) {
            panic!("“{form}” links to both {other} and {to}");
        }
    };
    for (id, forms) in vocab["links"].as_object().unwrap() {
        assert!(ds.entity(id).is_some(), "vocabulary links to unknown entry {id}");
        for f in forms.as_array().unwrap() {
            claim(f.as_str().unwrap(), id);
        }
    }
    for term in vocab["terms"].as_array().unwrap() {
        let id = term["id"].as_str().unwrap();
        assert!(
            id.starts_with("term-") && ds.entity(id).is_none(),
            "glossary term id {id} must start with term- and not reuse an entry id"
        );
        assert!(
            !term["label"].as_str().unwrap().is_empty() && !term["summary"].as_str().unwrap().is_empty(),
            "{id} needs a label and summary"
        );
        for f in term["forms"].as_array().unwrap() {
            claim(f.as_str().unwrap(), id);
        }
    }
    for f in vocab["plain"].as_array().unwrap() {
        claim(f.as_str().unwrap(), "(plain)");
    }
}

/// Every map entry and glossary-only term has one glossary page, at a slug made only of lowercase ASCII words.
#[test]
fn glossary_slugs_are_unique_and_well_formed() {
    let vocab: Value = serde_json::from_str(include_str!("../data/vocabulary.json")).unwrap();
    let terms = vocab["terms"].as_array().unwrap().len();
    let g = glossary();
    assert_eq!(g.entries().len(), dataset().entities.len() + terms);
    let mut seen = std::collections::HashSet::new();
    for e in g.entries() {
        let words: Vec<&str> = e.slug.split('-').collect();
        assert!(
            words
                .iter()
                .all(|w| !w.is_empty() && w.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit())),
            "{}: malformed slug {:?}",
            e.id,
            e.slug
        );
        assert!(seen.insert(e.slug.as_str()), "{}: slug {:?} is taken", e.id, e.slug);
        assert_eq!(g.by_slug(&e.slug).map(|x| x.id.as_str()), Some(e.id.as_str()));
    }
    for (id, slug) in [
        ("rubio", "marco-rubio"),
        ("m4a", "medicare-for-all"),
        ("term-gang-of-eight", "gang-of-eight"),
        ("raulcastro", "raul-castro"),
        ("minwage", "15-federal-minimum-wage"),
        ("ml", "marxist-leninist-tankie"),
    ] {
        assert_eq!(g.slug_of(id), Some(slug));
    }
}

/// A later entry whose label is taken gets its kind, then a number; a label with no letters or digits uses its id.
#[test]
fn slug_collisions_resolve_in_a_fixed_order() {
    let terms = [("t-one", "Marco Rubio"), ("t-two", "Marco Rubio!"), ("t-three", "“?”")];
    let g = Glossary::new(
        dataset(),
        terms.map(|(id, label)| (id.to_owned(), label.to_owned(), String::new())),
    );
    assert_eq!(g.slug_of("rubio"), Some("marco-rubio"));
    assert_eq!(g.slug_of("t-one"), Some("marco-rubio-term"));
    assert_eq!(g.slug_of("t-two"), Some("marco-rubio-term-2"));
    assert_eq!(g.slug_of("t-three"), Some("t-three"));
}

/// Read more links name real entries and are plain https URLs.
#[test]
fn read_more_links_are_well_formed() {
    let file: Value = serde_json::from_str(include_str!("../data/read-more.json")).unwrap();
    let links = file["links"].as_object().unwrap();
    assert!(!links.is_empty());
    for (id, link) in links {
        assert!(glossary().slug_of(id).is_some(), "read more for unknown entry {id}");
        let url = link["url"].as_str().unwrap();
        let rest = url
            .strip_prefix("https://")
            .unwrap_or_else(|| panic!("{id}: {url} is not https"));
        let (host, path) = rest.split_once('/').unwrap_or((rest, ""));
        assert!(
            host.contains('.')
                && host
                    .bytes()
                    .all(|b| b.is_ascii_alphanumeric() || b == b'.' || b == b'-'),
            "{id}: bad host in {url}"
        );
        assert!(!path.is_empty(), "{id}: {url} has no page");
        assert!(
            url.bytes()
                .all(|b| b.is_ascii_graphic() && !b"\"<>\\^`{|}".contains(&b)),
            "{id}: {url} has characters a URL must escape"
        );
        assert!(
            !path.starts_with('#') && rest.matches('#').count() <= 1 && !rest.ends_with('#'),
            "{id}: {url} has an invalid section anchor"
        );
        assert!(
            !link["label"].as_str().unwrap().trim().is_empty(),
            "{id}: read more needs a label"
        );
    }
}

/// Every "Associated" item names an entry, the way the browser links it: the explicit `figures` map in
/// data/vocabulary.json, else an exact linked form, glossary term label, or entry label or aka.
#[test]
fn every_associated_figure_names_an_entry() {
    let vocab: Value = serde_json::from_str(include_str!("../data/vocabulary.json")).unwrap();
    let ds = dataset();
    let figures = vocab["figures"].as_object().unwrap();
    let mut names = std::collections::HashMap::<String, String>::new();
    for (to, forms) in vocab["links"].as_object().unwrap() {
        for f in forms.as_array().unwrap() {
            names
                .entry(f.as_str().unwrap().to_owned())
                .or_insert_with(|| to.clone());
        }
    }
    for t in vocab["terms"].as_array().unwrap() {
        let id = t["id"].as_str().unwrap();
        for n in t["forms"].as_array().unwrap().iter().chain([&t["label"]]) {
            names
                .entry(n.as_str().unwrap().to_owned())
                .or_insert_with(|| id.to_owned());
        }
    }
    for e in &ds.entities {
        for n in std::iter::once(&e.raw.label).chain(e.raw.aka.iter().flatten()) {
            names.entry(n.clone()).or_insert_with(|| e.raw.id.clone());
        }
    }
    let mut used = std::collections::HashSet::new();
    for e in &ds.entities {
        for f in e.raw.figures.iter().flatten() {
            let to = figures
                .get(f)
                .map(|v| v.as_str().unwrap().to_owned())
                .or_else(|| names.get(f).cloned());
            let to = to.unwrap_or_else(|| panic!("{}: associated “{f}” names no entry", e.raw.id));
            assert!(
                glossary().slug_of(&to).is_some(),
                "{}: “{f}” points at unknown entry {to}",
                e.raw.id
            );
            used.insert(f.as_str());
        }
    }
    for f in figures.keys() {
        assert!(
            used.contains(f.as_str()),
            "figures map lists “{f}”, which no entry names"
        );
    }
}

#[test]
fn bundled_stance_notes_are_valid() {
    StanceNotes::from_sources(dataset(), StanceNotesSources::BUNDLED).unwrap();
}

/// Load stance notes with `first` as people-us-1.json and `second` as people-intl.json, the other files empty.
fn load_notes(first: Value, second: Value) -> Result<StanceNotes, String> {
    let (a, b) = (first.to_string(), second.to_string());
    StanceNotes::from_sources(
        dataset(),
        StanceNotesSources {
            ideologies: "{}",
            policies: "{}",
            people_us_1: &a,
            people_us_2: "{}",
            people_new: "{}",
            people_intl: &b,
            electorate: "{}",
        },
    )
    .map_err(|error| error.to_string())
}

/// An entity with a stance on one axis and none on another: (id, scored axis key, unscored axis key).
fn scored_and_unscored() -> (String, String, String) {
    let ds = dataset();
    let e = ds
        .entities
        .iter()
        .find(|e| e.vals.iter().any(Option::is_none) && e.vals.iter().any(Option::is_some))
        .expect("some entity has no stance on an axis");
    let key = |want: bool| {
        ds.dimensions[e.vals.iter().position(|v| v.is_some() == want).unwrap()]
            .key
            .clone()
    };
    (e.raw.id.clone(), key(true), key(false))
}

#[test]
fn a_valid_stance_note_loads() {
    let (id, scored, _) = scored_and_unscored();
    let note = json!({ "text": "Backs it.", "source": "https://example.org/page", "inferred": true });
    let notes = load_notes(json!({ &id: { &scored: note } }), json!({})).unwrap();
    let got = notes.get(&id, &scored).unwrap();
    assert_eq!(got.source.as_deref(), Some("https://example.org/page"));
    assert_eq!(got.inferred, Some(true));
}

#[test]
fn bad_stance_notes_are_rejected() {
    let (id, scored, unscored) = scored_and_unscored();
    let ok = json!({ "text": "Backs it." });
    let bad = |by_axis: Value, expect: &str| {
        let error = load_notes(json!({ &id: by_axis }), json!({})).map(|_| ()).unwrap_err();
        assert!(error.contains(expect), "expected “{expect}” in: {error}");
    };

    let error = load_notes(json!({ "no-such-entity": { &scored: ok } }), json!({}))
        .map(|_| ())
        .unwrap_err();
    assert!(error.contains("unknown entity \"no-such-entity\""), "{error}");

    bad(json!({ "no-such-axis": ok }), "unknown axis \"no-such-axis\"");
    bad(json!({ &unscored: ok }), "where it has no stance");
    bad(json!({ &scored: { "text": "  \n" } }), "empty note");
    bad(json!({ &scored: { "text": "x", "extra": 1 } }), "unknown field");

    let error = load_notes(json!({ &id: { &scored: ok } }), json!({ &id: { &scored: ok } }))
        .map(|_| ())
        .unwrap_err();
    assert!(error.contains("already has notes in people-us-1.json"), "{error}");

    for url in [
        "http://example.org/page",
        "https://example.org",
        "https://example.org/",
        "https://localhost/page",
        "https://exa_mple.org/page",
        "https://example.org/a b",
        "https://example.org/page#top",
        "example.org/page",
    ] {
        bad(json!({ &scored: { "text": "x", "source": url } }), "bad source");
    }
}

#[test]
fn people_need_scores_on_half_the_axes_to_appear_on_the_map() {
    let dims = dataset().dimensions.len();
    let half = dims.div_ceil(2);
    let line = |n: usize| {
        (0..dims)
            .map(|i| match i {
                _ if i >= n => ".",
                0 => "0",
                1 => "1.5*",
                _ => "-1",
            })
            .collect::<Vec<_>>()
            .join(" ")
    };

    for layer in ["us-officeholder", "us-commentator", "us-historical", "international"] {
        for scored in [0, 1, half - 1, half, dims] {
            let mut files = Files::bundled();
            files.people[0]["layer"] = json!(layer);
            files.people[0]["v"] = json!(line(scored));
            let id = files.people[0]["id"].as_str().unwrap().to_owned();
            // Other kinds of entries are never hidden by this rule.
            files.policies[0]["v"] = json!(line(0));
            let policy = files.policies[0]["id"].as_str().unwrap().to_owned();
            let ds = files.load().unwrap();
            let payload = ds.payload();
            assert_eq!(
                payload.hidden_from_map.contains(&id.as_str()),
                scored < half,
                "{layer} with {scored} of {dims} axes"
            );
            assert!(!payload.hidden_from_map.contains(&policy.as_str()));
            // Hidden people are still sent, for the Glossary and Compare.
            assert!(payload.entities.iter().any(|e| e.id == id));
        }
    }
}
