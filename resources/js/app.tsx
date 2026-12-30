import '../css/app.css';
// Before Inertia starts: it registers its own back and forward handler, which this module's must precede.
import './lib/pages';
import { createInertiaApp, router } from '@inertiajs/react';

void createInertiaApp({
  serverHead: true,
  strictMode: true,
  progress: false,
});

if (import.meta.env.DEV && typeof document !== 'undefined') {
  document.addEventListener('laravel:restarted', (event) => {
    event.preventDefault();
    router.reload();
  });
}
