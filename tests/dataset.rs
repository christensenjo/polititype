use app::domain::dataset::{Dataset, Sources, dataset};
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
    copy["layer"] = json!("person");
    files.people.as_array_mut().unwrap().push(copy);
    assert!(files.load().unwrap_err().contains("people.json: duplicate id \"left\""));
}
