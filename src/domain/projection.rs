//! A fixed 2D layout of the anchors, for pictures the server draws.
//!
//! The browser runs the map's own projections (UMAP, t-SNE or MDS, with the visitor's seed), so the server cannot
//! know where a point sits on the map someone is looking at. It computes its own layout instead: classical MDS on
//! the anchors' stance distances, ported from `resources/js/lib/embed.ts` and cached for the life of the process.
//! MDS needs no seed and keeps large distances, so every share image shows the same map, and only the result moves.
//!
//! MDS axes have no natural direction: an eigenvector and its negative are equally valid. [`orient`] settles it by
//! meaning, with the Left anchor left of the Right one and Populist above Establishment, the pairs each axis spreads
//! widest, so the picture cannot flip when the data changes slightly.

use std::sync::LazyLock;

use super::dataset::{Dataset, dataset};
use super::vectors::distance;

/// A position in map units, `y` pointing up. Most anchors fall within 1 of the center.
pub type Point = [f64; 2];

/// Power iteration steps, as in `embed.ts`.
const STEPS: usize = 500;
/// How many of the nearest anchors place a result, as in `placeOnMap`.
const NEAREST: usize = 4;

/// Every anchor's position, in the order of `Dataset::anchors` and `Placement::anchor_distances`.
pub fn anchor_points() -> &'static [Point] {
    static POINTS: LazyLock<Vec<Point>> = LazyLock::new(|| {
        let ds = dataset();
        let anchors: Vec<_> = ds.anchors().collect();
        let distances: Vec<Vec<f64>> = anchors
            .iter()
            .map(|a| anchors.iter().map(|b| distance(a, b)).collect())
            .collect();
        let mut points = classical_mds(&distances);
        normalize(&mut points);
        orient(ds, &mut points);
        points
    });
    &POINTS
}

/// Where a result sits, from its stance distance to every anchor: the mean of its nearest anchors, weighted by
/// inverse distance cubed. The same math as `placeOnMap` in `embed.ts`.
pub fn place_on_map(distances: &[f64], anchors: &[Point]) -> Point {
    let mut nearest: Vec<(f64, Point)> = distances.iter().copied().zip(anchors.iter().copied()).collect();
    nearest.sort_by(|a, b| a.0.total_cmp(&b.0));
    nearest.truncate(NEAREST);
    let mut sum = [0.0; 2];
    let mut total = 0.0;
    for (d, [x, y]) in nearest {
        let w = (d + 0.03).powi(-3);
        total += w;
        sum[0] += w * x;
        sum[1] += w * y;
    }
    sum.map(|s| s / total)
}

/// Classical (Torgerson) MDS: the top two eigenvectors of the double-centered squared distances, by power iteration.
pub fn classical_mds(distances: &[Vec<f64>]) -> Vec<Point> {
    let n = distances.len();
    let mean = |row: &[f64]| row.iter().sum::<f64>() / n as f64;
    let squared: Vec<Vec<f64>> = distances
        .iter()
        .map(|row| row.iter().map(|d| d * d).collect())
        .collect();
    let rows: Vec<f64> = squared.iter().map(|row| mean(row)).collect();
    let all = mean(&rows);
    let centered: Vec<Vec<f64>> = (0..n)
        .map(|i| {
            (0..n)
                .map(|j| -0.5 * (squared[i][j] - rows[i] - rows[j] + all))
                .collect()
        })
        .collect();

    let dot = |a: &[f64], b: &[f64]| a.iter().zip(b).map(|(x, y)| x * y).sum::<f64>();
    let mut points = vec![[0.0; 2]; n];
    let mut first: Option<Vec<f64>> = None;
    for axis in 0..2 {
        let mut v: Vec<f64> = (0..n)
            .map(|i| (i as f64 * 1.7 + axis as f64 * 3.1).sin() + 0.5)
            .collect();
        let mut eigenvalue = 0.0;
        for _ in 0..STEPS {
            let mut next: Vec<f64> = centered.iter().map(|row| dot(row, &v)).collect();
            if let Some(first) = &first {
                let along = dot(&next, first);
                next.iter_mut().zip(first).for_each(|(x, f)| *x -= along * f);
            }
            eigenvalue = dot(&next, &next).sqrt();
            if eigenvalue == 0.0 {
                break;
            }
            v = next.iter().map(|x| x / eigenvalue).collect();
        }
        for (point, x) in points.iter_mut().zip(&v) {
            point[axis] = x * eigenvalue.sqrt();
        }
        first.get_or_insert(v);
    }
    points
}

/// Center the points and scale the 95th-percentile radius to 1, so one outlier cannot squash the rest. This is the
/// map's unit, which `Placement::uncertainty_radius` is given in.
fn normalize(points: &mut [Point]) {
    let n = points.len() as f64;
    let center = [0, 1].map(|k| points.iter().map(|p| p[k]).sum::<f64>() / n);
    let mut radii: Vec<f64> = points
        .iter()
        .map(|p| (p[0] - center[0]).hypot(p[1] - center[1]))
        .collect();
    radii.sort_by(f64::total_cmp);
    let scale = radii[(n * 0.95) as usize];
    for p in points {
        *p = [0, 1].map(|k| (p[k] - center[k]) / scale);
    }
}

/// Mirror each axis, when needed, so its second anchor here has the larger coordinate.
fn orient(ds: &Dataset, points: &mut [Point]) {
    for (axis, (low, high)) in [("left", "right"), ("establishment", "populist")]
        .into_iter()
        .enumerate()
    {
        let at = |id: &str| {
            let i = ds.anchors().position(|a| a.raw.id == id);
            points[i.unwrap_or_else(|| panic!("the anchor \"{id}\" orients the share image"))][axis]
        };
        if at(low) > at(high) {
            points.iter_mut().for_each(|p| p[axis] = -p[axis]);
        }
    }
}
