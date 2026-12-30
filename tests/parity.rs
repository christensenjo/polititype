//! The Rust vector math must reproduce the TypeScript reference numbers in
//! `tests/fixtures/parity.json` (written by `scripts/parity-snapshot.ts`).

use std::collections::BTreeMap;

use app::domain::dataset::{Layer, dataset};
use app::domain::vectors::{affinity, core_match, distance, rank_against};
use serde_json::Value;

fn fixture() -> Value {
    serde_json::from_str(include_str!("fixtures/parity.json")).unwrap()
}

fn f64_at(v: &Value) -> f64 {
    v.as_f64().unwrap_or_else(|| panic!("not a number: {v}"))
}

fn usizes(v: &Value) -> Vec<usize> {
    v.as_array()
        .unwrap()
        .iter()
        .map(|x| x.as_u64().unwrap() as usize)
        .collect()
}

/// `Math.exp` and Rust's `exp` may round the last bit differently; everything else must match exactly.
fn assert_affinity(actual: f64, expected: f64, what: &str) {
    assert!(
        (actual - expected).abs() <= 1e-15,
        "{what}: affinity {actual} != {expected}"
    );
}

#[test]
fn counts_match_the_typescript_dataset() {
    let fx = fixture();
    let ds = dataset();
    assert_eq!(ds.dimensions.len() as u64, fx["dimensions"].as_u64().unwrap());
    assert_eq!(ds.entities.len() as u64, fx["entities"].as_u64().unwrap());
    assert_eq!(ds.anchors().count() as u64, fx["anchors"].as_u64().unwrap());

    let mut counts = BTreeMap::<String, u64>::new();
    for e in &ds.entities {
        let key = match e.raw.layer {
            Layer::Person if e.raw.international == Some(true) => "person_international",
            Layer::Person => "person_us",
            Layer::Ideology => "ideology",
            Layer::Descriptor => "descriptor",
            Layer::Policy => "policy",
            Layer::Group => "group",
        };
        *counts.entry(key.to_owned()).or_default() += 1;
    }
    let expected: BTreeMap<String, u64> = serde_json::from_value(fx["counts"].clone()).unwrap();
    assert_eq!(counts, expected);
}

#[test]
fn parsed_vectors_match() {
    let fx = fixture();
    for p in fx["parsed"].as_array().unwrap() {
        let id = p["id"].as_str().unwrap();
        let e = dataset().entity(id).unwrap();
        let vals: Vec<Option<f64>> = p["vals"].as_array().unwrap().iter().map(Value::as_f64).collect();
        let w: Vec<f64> = p["w"].as_array().unwrap().iter().map(f64_at).collect();
        assert_eq!(e.vals, vals, "{id} vals");
        assert_eq!(e.w, w, "{id} weights");
        assert_eq!(e.coverage, f64_at(&p["coverage"]), "{id} coverage");
    }
}

#[test]
fn pairwise_distance_affinity_and_core_match_match() {
    let fx = fixture();
    let pairs = fx["pairs"].as_array().unwrap();
    assert!(!pairs.is_empty());
    for p in pairs {
        let (a, b) = (p["a"].as_str().unwrap(), p["b"].as_str().unwrap());
        let (ea, eb) = (dataset().entity(a).unwrap(), dataset().entity(b).unwrap());
        let d = distance(ea, eb);
        assert_eq!(d, f64_at(&p["distance"]), "distance {a}→{b}");
        assert_affinity(affinity(d), f64_at(&p["affinity"]), &format!("{a}→{b}"));

        let cm = core_match(ea, eb);
        let expected = &p["core_match"];
        assert_eq!(
            cm.total as u64,
            expected["total"].as_u64().unwrap(),
            "core total {a}→{b}"
        );
        assert_eq!(cm.hit as u64, expected["hit"].as_u64().unwrap(), "core hit {a}→{b}");
        assert_eq!(cm.misses, usizes(&expected["misses"]), "core misses {a}→{b}");
    }
}

#[test]
fn nearest_neighbors_match() {
    let fx = fixture();
    let ds = dataset();
    let ideologies: Vec<_> = ds.anchors().filter(|a| a.raw.layer == Layer::Ideology).collect();
    for n in fx["neighbors"].as_array().unwrap() {
        let id = n["id"].as_str().unwrap();
        let e = ds.entity(id).unwrap();
        for (pool_name, ranked) in [
            ("anchors", rank_against(e, ds.anchors())),
            ("ideologies", rank_against(e, ideologies.iter().copied())),
        ] {
            let expected = n[pool_name].as_array().unwrap();
            assert_eq!(expected.len(), 5);
            for (r, x) in ranked.iter().zip(expected) {
                assert_eq!(r.entity.raw.id, x["id"].as_str().unwrap(), "{id} {pool_name} order");
                assert_eq!(
                    r.d,
                    f64_at(&x["distance"]),
                    "{id} {pool_name} {} distance",
                    r.entity.raw.id
                );
                assert_affinity(
                    r.s,
                    f64_at(&x["affinity"]),
                    &format!("{id} {pool_name} {}", r.entity.raw.id),
                );
            }
        }
    }
}

#[test]
fn every_entity_matches_every_anchor_the_same_way() {
    let fx = fixture();
    let ds = dataset();

    let mut hits = BTreeMap::<String, u64>::new();
    let mut nearest = BTreeMap::<String, String>::new();
    for a in ds.anchors() {
        if core_match(a, a).total > 0 {
            hits.insert(
                a.raw.id.clone(),
                ds.entities.iter().map(|e| core_match(e, a).hit as u64).sum(),
            );
        }
    }
    for e in &ds.entities {
        nearest.insert(e.raw.id.clone(), rank_against(e, ds.anchors())[0].entity.raw.id.clone());
    }

    let expected_hits: BTreeMap<String, u64> = serde_json::from_value(fx["core_match_hits_by_anchor"].clone()).unwrap();
    let expected_nearest: BTreeMap<String, String> = serde_json::from_value(fx["nearest_anchor"].clone()).unwrap();
    assert_eq!(hits, expected_hits);
    assert_eq!(nearest, expected_nearest);
}

#[test]
fn every_pairwise_distance_sums_to_the_same_total() {
    let es = &dataset().entities;
    let mut sum = 0.0;
    for i in 0..es.len() {
        for j in i + 1..es.len() {
            sum += distance(&es[i], &es[j]);
        }
    }
    assert_eq!(sum, f64_at(&fixture()["all_pairs_distance_sum"]));
}
