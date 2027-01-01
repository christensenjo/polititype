//! The share image's fixed map: true distances, a settled orientation, and the browser's placement math.

use app::domain::dataset::dataset;
use app::domain::projection::{anchor_points, classical_mds, place_on_map};

#[test]
fn mds_recovers_a_flat_layout() {
    // Corners of a 3 by 1 rectangle and a point off its center: flat, so two axes hold every distance exactly.
    let flat: [[f64; 2]; 5] = [[0.0, 0.0], [3.0, 0.0], [3.0, 1.0], [0.0, 1.0], [1.0, 0.25]];
    let between = |a: [f64; 2], b: [f64; 2]| (a[0] - b[0]).hypot(a[1] - b[1]);
    let distances: Vec<Vec<f64>> = flat
        .iter()
        .map(|&a| flat.iter().map(|&b| between(a, b)).collect())
        .collect();
    let points = classical_mds(&distances);
    for (i, row) in distances.iter().enumerate() {
        for (j, d) in row.iter().enumerate() {
            assert!((between(points[i], points[j]) - d).abs() < 1e-9, "{i} to {j}");
        }
    }
}

#[test]
fn the_anchor_map_keeps_left_on_the_left_and_populist_on_top() {
    let at = |id: &str| {
        let i = dataset().anchors().position(|a| a.raw.id == id).unwrap();
        anchor_points()[i]
    };
    assert!(at("progressive")[0] < at("conservative")[0]);
    assert!(at("neoliberal")[1] < at("maga")[1]);
}

#[test]
fn a_result_sits_at_the_weighted_mean_of_its_four_nearest_anchors() {
    // Weights (d + 0.03)^-3: 1000 at 0.07, and 125 at each 0.17. The fifth anchor does not count.
    let anchors = [[9.0, 9.0], [1.0, 0.0], [0.0, 0.0], [0.0, 1.0], [0.0, -2.0]];
    let [x, y] = place_on_map(&[0.9, 0.17, 0.07, 0.17, 0.17], &anchors);
    assert!((x - 125.0 / 1375.0).abs() < 1e-9, "{x}");
    assert!((y - -125.0 / 1375.0).abs() < 1e-9, "{y}");
}
