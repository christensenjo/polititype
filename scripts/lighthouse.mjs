// `npm run lighthouse`: builds the production app (Vite assets and the release binary), serves it, and runs Lighthouse CI
// on mobile and desktop with lighthouserc.cjs. Fails unless every category scores 100 on every route.
//
//   npm run lighthouse                      build, then audit mobile and desktop
//   npm run lighthouse -- --skip-build      audit the existing build
//   npm run lighthouse -- --only=desktop    one form factor
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const skipBuild = args.includes('--skip-build');
const only = args.find((a) => a.startsWith('--only='))?.slice('--only='.length);
const formFactors = only ? [only] : ['mobile', 'desktop'];
const port = process.env.LHCI_PORT || '8123';
const base = `http://127.0.0.1:${port}`;
const binary = join('target', 'release', process.platform === 'win32' ? 'polititype.exe' : 'polititype');
const lhci = join('node_modules', '.bin', process.platform === 'win32' ? 'lhci.cmd' : 'lhci');

const run = (command, commandArgs, env = {}) => {
  const result = spawnSync(command, commandArgs, { stdio: 'inherit', env: { ...process.env, ...env } });
  return result.status ?? 1;
};
const must = (command, commandArgs) => {
  if (run(command, commandArgs) !== 0) process.exit(1);
};

if (!skipBuild) {
  must('npm', ['run', 'build']);
  must('cargo', ['build', '--release', '--locked']);
}
if (!existsSync(binary)) {
  console.error(`${binary} is missing: run without --skip-build.`);
  process.exit(1);
}

// Each page's HTML loads its chunks by the source paths src/http/handlers/home.rs names. A path with no entry in the
// manifest loads nothing, silently; that happens when another chunk imports the module statically, so catch it here.
const manifest = JSON.parse(readFileSync(join('public', 'build', 'manifest.json'), 'utf8'));
const pageChunks = [...readFileSync(join('src', 'http', 'handlers', 'home.rs'), 'utf8').matchAll(/"(resources\/js\/components\/\w+\.tsx)"/g)].map((m) => m[1]);
const unbuilt = pageChunks.filter((src) => !manifest[src]);
if (unbuilt.length) {
  console.error(`These page chunks have no entry in the Vite manifest, so no page loads them early: ${unbuilt.join(', ')}. Import them only through resources/js/lib/pageChunks.ts.`);
  process.exit(1);
}

// The app needs an encryption key. Use the configured one when there is one; an audit run never reads old cookies.
const envKey = existsSync('.env') ? /^APP_KEY=(.+)$/m.exec(readFileSync('.env', 'utf8'))?.[1] : undefined;
const appKey = process.env.APP_KEY || envKey || `base64:${randomBytes(32).toString('base64')}`;

const server = spawn(binary, ['serve', '--host', '127.0.0.1', '--port', port], {
  stdio: ['ignore', 'inherit', 'inherit'],
  env: {
    ...process.env,
    APP_ENV: 'production',
    APP_DEBUG: 'false',
    APP_URL: base,
    APP_KEY: appKey,
    LOG_LEVEL: 'warn',
    // The audit measures the pages, never live chat: no operator key.
    ANTHROPIC_API_KEY: '',
  },
});
const stop = () => server.exitCode === null && server.kill('SIGTERM');
process.on('exit', stop);
process.on('SIGINT', () => process.exit(130));

const ready = async () => {
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) return false;
    try {
      if ((await fetch(`${base}/up`)).ok) return true;
    } catch {
      // Not listening yet.
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  return false;
};
if (!(await ready())) {
  console.error(`The server did not start on ${base}.`);
  process.exit(1);
}

const CATEGORIES = ['performance', 'accessibility', 'best-practices', 'seo'];
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

/** Median score per route and category from the runs LHCI just collected. */
const summarize = (formFactor) => {
  const byUrl = new Map();
  for (const file of readdirSync('.lighthouseci').filter((f) => f.startsWith('lhr-') && f.endsWith('.json'))) {
    const lhr = JSON.parse(readFileSync(join('.lighthouseci', file), 'utf8'));
    const route = new URL(lhr.requestedUrl).pathname;
    if (!byUrl.has(route)) byUrl.set(route, []);
    byUrl.get(route).push(lhr);
  }
  const rows = [...byUrl].map(([route, lhrs]) => ({
    route,
    ...Object.fromEntries(CATEGORIES.map((c) => [c, Math.round(median(lhrs.map((l) => l.categories[c].score ?? 0)) * 100)])),
  }));
  console.log(`\nMedian scores, ${formFactor} (${rows[0] ? byUrl.get(rows[0].route).length : 0} runs each):`);
  console.table(Object.fromEntries(rows.map(({ route, ...scores }) => [route, scores])));
};

let failed = false;
for (const formFactor of formFactors) {
  console.log(`\n==> Lighthouse, ${formFactor}`);
  const env = { LHCI_FORM_FACTOR: formFactor, LHCI_BASE_URL: base };
  if (run(lhci, ['collect', '--config=lighthouserc.cjs'], env) !== 0) {
    failed = true;
    continue;
  }
  summarize(formFactor);
  // Keep only this run's reports.
  rmSync(join('.lighthouseci', 'reports', formFactor), { recursive: true, force: true });
  run(lhci, ['upload', '--config=lighthouserc.cjs'], env);
  if (run(lhci, ['assert', '--config=lighthouserc.cjs'], env) !== 0) failed = true;
}

stop();
if (failed) {
  console.error('\nLighthouse: a category scored below 100. Reports are in .lighthouseci/reports/.');
  process.exit(1);
}
console.log('\nLighthouse: 100 in every category on every route, mobile and desktop.');
