use laravel::prelude::*;

use crate::http::handlers::dataset;

pub fn routes(route: &mut Router) {
    route.get("/dataset", dataset::show);
}
