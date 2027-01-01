//! The Polititype dataset: the stance axes and every scored entity, loaded from `data/*.json`.
//!
//! The JSON is compiled into the binary, so the app and its tests work from any directory.
//! Nothing here knows how many axes there are: adding an axis means adding it to
//! `data/dimensions.json` and one score to every entity.

use std::collections::{HashMap, HashSet};
use std::fmt;
use std::sync::LazyLock;

use serde::{Deserialize, Serialize};

use super::vectors::{Entity, parse_entity};

/// One stance axis. Scores run from the `neg` pole (-2) to the `pos` pole (+2).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Dimension {
    pub key: String,
    pub label: String,
    pub group: String,
    pub neg: String,
    pub pos: String,
    /// Two-to-three-word pole names `[neg, pos]`, used to label MDS axis ends.
    pub short: [String; 2],
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum Layer {
    Ideology,
    Descriptor,
    UsOfficeholder,
    UsCommentator,
    UsHistorical,
    International,
    Policy,
    Group,
}

impl Layer {
    /// Ideologies and descriptor terms are the anchors that define the map.
    pub fn is_anchor(self) -> bool {
        matches!(self, Self::Ideology | Self::Descriptor)
    }

    /// The four people layers, in display order. Everyone in `data/people.json` sits in one.
    pub const PEOPLE: [Self; 4] = [
        Self::UsOfficeholder,
        Self::UsCommentator,
        Self::UsHistorical,
        Self::International,
    ];

    pub fn is_person(self) -> bool {
        Self::PEOPLE.contains(&self)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum Family {
    FarLeft,
    Left,
    CenterLeft,
    Center,
    CenterRight,
    Right,
    FarRight,
    Libertarian,
    CrossCutting,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Confidence {
    High,
    Medium,
    Low,
}

/// An entity as authored in `data/*.json`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct RawEntity {
    pub id: String,
    pub label: String,
    pub layer: Layer,
    pub family: Family,
    /// One score per axis, in `data/dimensions.json` order: -2..2 (decimals OK), "." for no
    /// stance, a "*" suffix for a defining tenet. "|" is ignored.
    pub v: String,
    pub summary: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub usage: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub aka: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub figures: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pejorative: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub confidence: Option<Confidence>,
    /// People: their role. Policies: their status.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub role: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub years: Option<String>,
    /// Electorate groups: percent of US adults.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub share: Option<f64>,
    /// Electorate groups: party lean and other stats.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub extra: Option<String>,
}

/// The sources and charts on the Electorate page.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Electorate {
    /// Pew's typology report.
    pub source: String,
    pub gallup: Gallup,
    pub dsa: Dsa,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Gallup {
    pub source: String,
    pub ideology: Vec<GallupYear>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct GallupYear {
    pub year: u16,
    pub conservative: u8,
    pub moderate: u8,
    pub liberal: u8,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Dsa {
    pub source: String,
    pub members: Vec<DsaCount>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct DsaCount {
    pub label: String,
    pub date: f64,
    pub members: u32,
}

#[derive(Deserialize)]
struct ElectorateFile {
    #[serde(flatten)]
    electorate: Electorate,
    groups: Vec<RawEntity>,
}

/// The JSON sources of a dataset, one string per file in `data/`.
#[derive(Debug, Clone, Copy)]
pub struct Sources<'a> {
    pub dimensions: &'a str,
    pub ideologies: &'a str,
    pub people: &'a str,
    pub policies: &'a str,
    pub electorate: &'a str,
}

impl Sources<'static> {
    /// The files in `data/`, compiled into the binary.
    pub const BUNDLED: Self = Self {
        dimensions: include_str!("../../data/dimensions.json"),
        ideologies: include_str!("../../data/ideologies.json"),
        people: include_str!("../../data/people.json"),
        policies: include_str!("../../data/policies.json"),
        electorate: include_str!("../../data/electorate.json"),
    };
}

#[derive(Debug, Clone, PartialEq)]
pub struct DatasetError(String);

impl fmt::Display for DatasetError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.0)
    }
}

impl std::error::Error for DatasetError {}

/// The validated dataset: axes, every entity parsed in file order (ideologies, people, policies,
/// electorate groups), and the Electorate page's sources.
#[derive(Debug, Clone)]
pub struct Dataset {
    pub dimensions: Vec<Dimension>,
    pub entities: Vec<Entity>,
    pub electorate: Electorate,
    index: HashMap<String, usize>,
}

/// What the frontend receives: the raw dataset, which it parses with the same rules.
#[derive(Debug, Serialize)]
pub struct Payload<'a> {
    pub dimensions: &'a [Dimension],
    pub entities: Vec<&'a RawEntity>,
    /// People with too few scored axes to place reliably. They stay in the dataset for the Glossary.
    pub hidden_from_map: Vec<&'a str>,
    pub electorate: &'a Electorate,
}

/// The bundled dataset, parsed and validated on first use.
pub fn dataset() -> &'static Dataset {
    static DATASET: LazyLock<Dataset> =
        LazyLock::new(|| Dataset::from_sources(Sources::BUNDLED).unwrap_or_else(|error| panic!("data/: {error}")));
    &DATASET
}

impl Dataset {
    /// Parse and validate a dataset: every entity sits in the file for its layer, has a unique
    /// id, and scores exactly one value per axis.
    pub fn from_sources(sources: Sources<'_>) -> Result<Self, DatasetError> {
        let dimensions: Vec<Dimension> = parse_json("dimensions.json", sources.dimensions)?;
        if dimensions.is_empty() {
            return Err(DatasetError("dimensions.json: no axes".to_owned()));
        }
        let mut keys = HashSet::new();
        if let Some(d) = dimensions.iter().find(|d| !keys.insert(d.key.as_str())) {
            return Err(DatasetError(format!(
                "dimensions.json: duplicate axis key \"{}\"",
                d.key
            )));
        }

        let electorate: ElectorateFile = parse_json("electorate.json", sources.electorate)?;
        let files: [(&str, &[Layer], Vec<RawEntity>); 4] = [
            (
                "ideologies.json",
                &[Layer::Ideology, Layer::Descriptor],
                parse_json("ideologies.json", sources.ideologies)?,
            ),
            (
                "people.json",
                &Layer::PEOPLE,
                parse_json("people.json", sources.people)?,
            ),
            (
                "policies.json",
                &[Layer::Policy],
                parse_json("policies.json", sources.policies)?,
            ),
            ("electorate.json", &[Layer::Group], electorate.groups),
        ];

        let mut entities = Vec::new();
        let mut index = HashMap::new();
        for (file, layers, raws) in files {
            for raw in raws {
                if !layers.contains(&raw.layer) {
                    return Err(DatasetError(format!("{file}: {} has layer {:?}", raw.id, raw.layer)));
                }
                if index.insert(raw.id.clone(), entities.len()).is_some() {
                    return Err(DatasetError(format!("{file}: duplicate id \"{}\"", raw.id)));
                }
                let entity =
                    parse_entity(raw, dimensions.len()).map_err(|error| DatasetError(format!("{file}: {error}")))?;
                entities.push(entity);
            }
        }

        Ok(Self {
            dimensions,
            entities,
            electorate: electorate.electorate,
            index,
        })
    }

    pub fn entity(&self, id: &str) -> Option<&Entity> {
        self.index.get(id).map(|&i| &self.entities[i])
    }

    /// Ideologies and descriptor terms, the entities that define the map.
    pub fn anchors(&self) -> impl Iterator<Item = &Entity> {
        self.entities.iter().filter(|e| e.raw.layer.is_anchor())
    }

    pub fn payload(&self) -> Payload<'_> {
        Payload {
            dimensions: &self.dimensions,
            entities: self.entities.iter().map(|e| &e.raw).collect(),
            hidden_from_map: self
                .entities
                .iter()
                .filter(|e| e.hidden_from_map())
                .map(|e| e.raw.id.as_str())
                .collect(),
            electorate: &self.electorate,
        }
    }
}

fn parse_json<T: serde::de::DeserializeOwned>(file: &str, json: &str) -> Result<T, DatasetError> {
    serde_json::from_str(json).map_err(|error| DatasetError(format!("{file}: {error}")))
}
