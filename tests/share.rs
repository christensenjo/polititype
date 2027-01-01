//! Share codes: the same codes as the browser writes, read back exactly, and nothing else accepted.

use std::collections::BTreeMap;

use app::domain::dataset::dataset;
use app::domain::explore::{Stance, Stances};
use app::domain::share::{ShareError, V1_AXES, clean_name, decode, encode};
use serde::Deserialize;

#[derive(Deserialize)]
struct Case {
    name: String,
    scores: BTreeMap<String, f64>,
    code: String,
}

/// Codes computed outside both implementations. `resources/js/lib/share.test.ts` checks the same file.
fn cases() -> Vec<Case> {
    serde_json::from_str(include_str!("fixtures/share-codes.json")).unwrap()
}

fn stances(scores: &BTreeMap<String, f64>) -> Stances {
    let stance = |score| Stance {
        score,
        core: false,
        quote: None,
        rationale: None,
        edited: false,
    };
    scores.iter().map(|(k, &s)| (k.clone(), stance(s))).collect()
}

#[test]
fn the_v1_axes_are_the_datasets_axes_in_order() {
    let keys: Vec<&str> = dataset().dimensions.iter().map(|d| d.key.as_str()).collect();
    assert_eq!(
        keys, V1_AXES,
        "links already shared use this order: add a v2, do not edit v1"
    );
}

#[test]
fn codes_match_the_reference() {
    for case in cases() {
        assert_eq!(encode(&stances(&case.scores)), Some(case.code), "{}", case.name);
    }
}

#[test]
fn a_code_reads_back_as_the_rounded_scores() {
    let read = |name: &str| {
        let case = cases().into_iter().find(|c| c.name == name).unwrap();
        decode(&case.code).unwrap()
    };
    let expected = |scores: &[(&str, f64)]| stances(&scores.iter().map(|&(k, s)| (k.to_owned(), s)).collect());
    assert_eq!(
        read("halves round away from zero"),
        expected(&[
            ("redist", 1.0),
            ("reg", -1.0),
            ("owner", 2.0),
            ("welfare", -2.0),
            ("labor", 0.0),
            ("protect", 0.0)
        ])
    );
    assert_eq!(
        read("scores out of range are clamped"),
        expected(&[("immig", 2.0), ("lgbt", -2.0), ("hawk", 2.0)])
    );
    for case in cases() {
        assert_eq!(encode(&decode(&case.code).unwrap()), Some(case.code), "{}", case.name);
    }
}

#[test]
fn a_profile_with_no_scores_has_no_code() {
    assert_eq!(encode(&Stances::new()), None);
    assert_eq!(decode("v1-AAAAAAAAAAAA"), Err(ShareError::Invalid));
}

#[test]
fn malformed_codes_are_rejected() {
    for code in [
        "",
        "bad",
        "v1",
        "v1-",
        "v1-AAAAAAAAAAB",
        "v1-AAAAAAAAAAAAB",
        "v1-AAAAAAAAAAE=",
        "v1-AAAAAAAAA+/B",
        "V1-AAAAAAAAAAAB",
        "v-AAAAAAAAAAAB",
        "vx-AAAAAAAAAAAB",
        // One past every axis at its highest, v1-N3vIO_3X____.
        "v1-N3vIO_3YAAAA",
        "v1-____________",
        "v1-AAAAAAAAAAAB\n",
    ] {
        assert_eq!(decode(code), Err(ShareError::Invalid), "{code}");
    }
    assert_eq!(decode("v9-AAAAAAAAAAAA"), Err(ShareError::UnsupportedVersion));
}

#[test]
fn names_are_trimmed_stripped_and_cut() {
    assert_eq!(clean_name("  Sam\u{0}\n Lee\u{7f} ").as_deref(), Some("Sam Lee"));
    assert_eq!(clean_name(&"é".repeat(41)), Some("é".repeat(40)));
    assert_eq!(clean_name(&format!("{} b", "a".repeat(39))), Some("a".repeat(39)));
    assert_eq!(clean_name(" \t\u{1b} "), None);
}
