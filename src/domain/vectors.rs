//! The stance-space math, ported exactly from `resources/js/lib/vectors.ts`.
//!
//! Every loop runs over the entity's own score count, so the number of axes comes from
//! `data/dimensions.json` alone.

use std::fmt;

use super::dataset::RawEntity;

/// Defining tenets ("*") count this many times a normal axis.
pub const CORE_WEIGHT: f64 = 3.0;

/// Weight given to an axis that only one side has a stance on (the other is treated as neutral 0).
const HALF_WEIGHT: f64 = 0.35;

/// Affinity's Gaussian width, chosen so a distance of about 0.6 is about 50%.
const AFFINITY_SIGMA: f64 = 0.5;

/// A scored entity: its raw record plus the parsed stance vector.
#[derive(Debug, Clone)]
pub struct Entity {
    pub raw: RawEntity,
    /// Scores scaled to [-1, 1]; `None` is "no stance".
    pub vals: Vec<Option<f64>>,
    /// Per-axis weight: 0 = no stance, 1, or [`CORE_WEIGHT`] for a defining tenet.
    pub w: Vec<f64>,
    /// Fraction of axes with a stance.
    pub coverage: f64,
}

#[derive(Debug, Clone, PartialEq)]
pub enum ParseError {
    Count { id: String, expected: usize, got: usize },
    Score { id: String, token: String },
}

impl fmt::Display for ParseError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Count { id, expected, got } => write!(f, "{id}: expected {expected} scores, got {got}"),
            Self::Score { id, token } => write!(f, "{id}: bad score \"{token}\""),
        }
    }
}

impl std::error::Error for ParseError {}

/// Parse an entity's score line: `dims` scores from -2 to 2, "." for no stance, a "*" suffix for a
/// defining tenet, and "|" as a visual separator.
pub fn parse_entity(raw: RawEntity, dims: usize) -> Result<Entity, ParseError> {
    let line = raw.v.replace('|', " ");
    let tokens: Vec<&str> = line.split_whitespace().collect();
    if tokens.len() != dims {
        return Err(ParseError::Count {
            id: raw.id.clone(),
            expected: dims,
            got: tokens.len(),
        });
    }
    let mut vals = Vec::with_capacity(dims);
    let mut w = Vec::with_capacity(dims);
    for token in tokens {
        if token == "." {
            vals.push(None);
            w.push(0.0);
            continue;
        }
        let (number, core) = match token.strip_suffix('*') {
            Some(number) => (number, true),
            None => (token, false),
        };
        let n = number
            .parse::<f64>()
            .ok()
            .filter(|n| (-2.0..=2.0).contains(n))
            .ok_or_else(|| ParseError::Score {
                id: raw.id.clone(),
                token: token.to_owned(),
            })?;
        vals.push(Some(n / 2.0));
        w.push(if core { CORE_WEIGHT } else { 1.0 });
    }
    let coverage = w.iter().filter(|&&x| x > 0.0).count() as f64 / dims as f64;
    Ok(Entity { raw, vals, w, coverage })
}

impl Entity {
    /// A person needs scores on at least half of the axes for their map position to be reliable.
    /// Other layers are never hidden by this rule: some terms are intentionally about a few axes.
    pub fn hidden_from_map(&self) -> bool {
        let scored = self.vals.iter().filter(|v| v.is_some()).count();
        self.raw.layer.is_person() && scored * 2 < self.vals.len()
    }
}

/// Masked, weighted RMS distance in [0, 2].
///
/// - both specified: weight = mean of the two weights (defining tenets count [`CORE_WEIGHT`]×)
/// - one specified: compared against neutral (0) at reduced weight
/// - neither: ignored
pub fn distance(a: &Entity, b: &Entity) -> f64 {
    let mut num = 0.0;
    let mut den = 0.0;
    for i in 0..a.vals.len() {
        match (a.vals[i], b.vals[i]) {
            (Some(va), Some(vb)) => {
                let w = (a.w[i] + b.w[i]) / 2.0;
                let diff = va - vb;
                num += w * (diff * diff);
                den += w;
            }
            (Some(v), None) | (None, Some(v)) => {
                let w = HALF_WEIGHT * if a.vals[i].is_some() { a.w[i] } else { b.w[i] };
                num += w * v * v;
                den += w;
            }
            (None, None) => {}
        }
    }
    if den == 0.0 { 1.0 } else { (num / den).sqrt() }
}

/// Gaussian affinity in [0, 1]: 1 = identical profile.
pub fn affinity(d: f64) -> f64 {
    let s = AFFINITY_SIGMA;
    (-(d * d) / (2.0 * s * s)).exp()
}

/// One shared axis in a [`dim_diffs`] breakdown.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct DimDiff {
    pub i: usize,
    pub a: f64,
    pub b: f64,
    pub diff: f64,
}

/// Per-axis agreement between two entities, on the axes both take a stance on.
pub fn dim_diffs(a: &Entity, b: &Entity) -> Vec<DimDiff> {
    (0..a.vals.len())
        .filter_map(|i| match (a.vals[i], b.vals[i]) {
            (Some(va), Some(vb)) => Some(DimDiff {
                i,
                a: va,
                b: vb,
                diff: (va - vb).abs(),
            }),
            _ => None,
        })
        .collect()
}

/// How many of an anchor's defining tenets an entity shares.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CoreMatch {
    pub total: usize,
    pub hit: usize,
    pub misses: Vec<usize>,
}

/// For an anchor with defining tenets ("*"), how many does `e` share (same sign and within 1 point)?
pub fn core_match(e: &Entity, anchor: &Entity) -> CoreMatch {
    let mut total = 0;
    let mut hit = 0;
    let mut misses = Vec::new();
    for i in 0..anchor.vals.len() {
        let Some(a) = anchor.vals[i].filter(|_| anchor.w[i] > 1.0) else {
            continue;
        };
        total += 1;
        let shared = e.vals[i].is_some_and(|v| (v - a).abs() <= 0.5 && (a == 0.0 || sign(v) == sign(a)));
        if shared {
            hit += 1;
        } else {
            misses.push(i);
        }
    }
    CoreMatch { total, hit, misses }
}

/// `Math.sign`: unlike `f64::signum`, zero has sign 0.
fn sign(x: f64) -> f64 {
    if x > 0.0 {
        1.0
    } else if x < 0.0 {
        -1.0
    } else {
        0.0
    }
}

/// A pool entity ranked by its distance `d` and affinity `s` to another entity.
#[derive(Debug, Clone, Copy)]
pub struct Ranked<'a> {
    pub entity: &'a Entity,
    pub d: f64,
    pub s: f64,
}

/// Rank a pool by distance to `e`, nearest first, leaving `e` itself out. Ties keep pool order.
pub fn rank_against<'a>(e: &Entity, pool: impl IntoIterator<Item = &'a Entity>) -> Vec<Ranked<'a>> {
    let mut ranked: Vec<Ranked<'a>> = pool
        .into_iter()
        .filter(|a| a.raw.id != e.raw.id)
        .map(|a| {
            let d = distance(e, a);
            Ranked {
                entity: a,
                d,
                s: affinity(d),
            }
        })
        .collect();
    // Like the TypeScript comparator `x.d - y.d`, equal distances (including ±0) compare equal.
    ranked.sort_by(|x, y| x.d.partial_cmp(&y.d).unwrap_or(std::cmp::Ordering::Equal));
    ranked
}
