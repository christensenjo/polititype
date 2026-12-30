use laravel::inertia::{self, Page};

use crate::domain::dataset::dataset;

/// The whole app is one page; the browser receives the full dataset and runs the projections itself.
pub async fn show() -> Page {
    inertia::render("home", dataset().payload())
}
