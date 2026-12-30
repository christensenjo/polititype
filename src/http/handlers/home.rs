use laravel::inertia::{self, Page};
use serde::Serialize;

use crate::ai::keys::operator_key_configured;
use crate::domain::dataset::{Payload, dataset};

#[derive(Serialize)]
struct HomeProps {
    #[serde(flatten)]
    dataset: Payload<'static>,
    /// Whether the operator configured an AI key, so visitors can chat without their own. The key itself
    /// never leaves the server.
    operator_key: bool,
}

/// The whole app is one page; the browser receives the full dataset and runs the projections itself.
pub async fn show() -> Page {
    inertia::render(
        "home",
        HomeProps {
            dataset: dataset().payload(),
            operator_key: operator_key_configured(),
        },
    )
}
