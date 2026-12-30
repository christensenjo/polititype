use laravel::Application;
use laravel::foundation::ApplicationBuilder;

/// Create a fresh application for tests, reading `.env.testing` or `.env` with the overrides below.
pub fn create() -> Application {
    configure().create()
}

pub fn configure() -> ApplicationBuilder {
    crate::configure().for_testing(env!("CARGO_MANIFEST_DIR")).with_envs([
        ("APP_ENV", "testing"),
        ("APP_DEBUG", "true"),
        // Live AI stays off unless a test opts in, whatever .env holds.
        ("AI_PROVIDER", "anthropic"),
        ("ANTHROPIC_API_KEY", ""),
        ("CACHE_STORE", "memory"),
        ("INERTIA_SSR", "false"),
        ("QUEUE_CONNECTION", "sync"),
        ("SESSION_DRIVER", "memory"),
    ])
}
