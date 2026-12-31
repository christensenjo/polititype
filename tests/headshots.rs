//! data/headshots.json: every photo has a license, a license URL, a Commons source and a file in public/, and
//! belongs to a person in data/people.json. Skipped people have a reason and no photo.
use serde_json::Value;
use std::collections::HashSet;
use std::path::Path;

fn read(path: &str) -> Value {
    let full = Path::new(env!("CARGO_MANIFEST_DIR")).join(path);
    serde_json::from_str(&std::fs::read_to_string(&full).unwrap()).unwrap()
}

fn people() -> HashSet<String> {
    read("data/people.json")
        .as_array()
        .unwrap()
        .iter()
        .map(|p| p["id"].as_str().unwrap().to_owned())
        .collect()
}

#[test]
fn every_headshot_has_a_license_a_source_and_a_file() {
    let people = people();
    let photos = read("data/headshots.json");
    let photos = photos["photos"].as_object().unwrap();
    assert!(!photos.is_empty());
    let text = |p: &Value, k: &str| p[k].as_str().unwrap_or_default().trim().to_owned();
    for (id, p) in photos {
        assert!(people.contains(id), "{id}: not in data/people.json");
        for k in ["license", "author"] {
            assert!(!text(p, k).is_empty(), "{id}: no {k}");
        }
        assert!(
            text(p, "licenseUrl").starts_with("https://"),
            "{id}: licenseUrl must be an https URL"
        );
        assert!(
            text(p, "source").starts_with("https://commons.wikimedia.org/wiki/File:"),
            "{id}: source must be a Wikimedia Commons file page"
        );
        let file = text(p, "file");
        assert_eq!(file, format!("/headshots/{id}.webp"), "{id}: unexpected file path");
        let on_disk = Path::new(env!("CARGO_MANIFEST_DIR")).join("public").join(&file[1..]);
        assert!(on_disk.is_file(), "{id}: {} is missing", on_disk.display());
    }
}

#[test]
fn skipped_people_have_a_reason_and_no_photo() {
    let people = people();
    let photos = read("data/headshots.json");
    let skipped = read("data/headshots-skipped.json");
    for (id, s) in skipped["skipped"].as_object().unwrap() {
        assert!(people.contains(id), "{id}: not in data/people.json");
        assert!(!s["reason"].as_str().unwrap_or_default().is_empty(), "{id}: no reason");
        assert!(
            photos["photos"].get(id).is_none(),
            "{id}: both skipped and given a photo"
        );
    }
}

#[test]
fn every_headshot_file_has_an_entry() {
    let photos = read("data/headshots.json");
    let dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("public/headshots");
    for f in std::fs::read_dir(dir).unwrap() {
        let name = f.unwrap().file_name().into_string().unwrap();
        let id = name.strip_suffix(".webp").unwrap_or(&name);
        assert!(
            photos["photos"].get(id).is_some(),
            "public/headshots/{name} has no entry in data/headshots.json"
        );
    }
}
