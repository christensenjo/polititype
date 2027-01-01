// Lighthouse CI for the production build served by the Rust binary. `npm run lighthouse` starts the server and runs
// this config once per form factor (LHCI_FORM_FACTOR=mobile|desktop); every category must score 100 on every route.
const formFactor = process.env.LHCI_FORM_FACTOR === 'desktop' ? 'desktop' : 'mobile';
const base = (process.env.LHCI_BASE_URL || 'http://127.0.0.1:8123').replace(/\/$/, '');

const ROUTES = ['/', '/map', '/explore', '/compare', '/glossary', '/electorate', '/method', '/glossary/social-democrat'];

module.exports = {
  ci: {
    collect: {
      url: ROUTES.map((route) => base + route),
      numberOfRuns: 3,
      ...(process.env.CHROME_PATH ? { chromePath: process.env.CHROME_PATH } : {}),
      settings: {
        // Mobile is Lighthouse's default: a mid-range phone with simulated slow 4G and 4x CPU throttling.
        ...(formFactor === 'desktop' ? { preset: 'desktop' } : {}),
        chromeFlags: '--headless=new --no-sandbox --disable-dev-shm-usage',
      },
    },
    assert: {
      // Each category's median over the three runs.
      aggregationMethod: 'median',
      assertions: {
        'categories:performance': ['error', { minScore: 1 }],
        'categories:accessibility': ['error', { minScore: 1 }],
        'categories:best-practices': ['error', { minScore: 1 }],
        'categories:seo': ['error', { minScore: 1 }],
      },
    },
    upload: {
      target: 'filesystem',
      outputDir: `.lighthouseci/reports/${formFactor}`,
    },
  },
};
