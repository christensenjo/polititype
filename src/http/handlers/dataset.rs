use laravel::prelude::*;

use crate::domain::dataset::{Payload, dataset};

pub async fn show() -> Json<Payload<'static>> {
    Json(dataset().payload())
}
