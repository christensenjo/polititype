use laravel::inertia::{self, Page};
use serde::Serialize;

use crate::ai::agents::available;
use crate::domain::dataset::{Payload, dataset};

#[derive(Serialize)]
struct HomeProps {
    #[serde(flatten)]
    dataset: Payload<'static>,
    /// Whether live AI chat is configured. The key itself never leaves the server.
    ai_available: bool,
}

/// The whole app is one page; the browser receives the full dataset and runs the projections itself.
pub async fn show() -> Page {
    inertia::render(
        "home",
        HomeProps {
            dataset: dataset().payload(),
            ai_available: available(),
        },
    )
}
