import '../css/app.css';
// Before Inertia starts: it registers its own back and forward handler, which this module's must precede.
import './lib/pages';
import { createInertiaApp, router } from '@inertiajs/react';
import { startTransition, StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';

void createInertiaApp({
  serverHead: true,
  progress: false,
  setup({ el, App, props }) {
    const app = <StrictMode><App {...props} /></StrictMode>;
    if (el!.hasAttribute('data-server-rendered')) {
      hydrateRoot(el!, app);
      return;
    }
    // The first render builds a whole page of the map, glossary or Explore. In a transition React renders it in short
    // slices and lets the browser handle input between them, instead of holding the main thread until it is done.
    const root = createRoot(el!);
    startTransition(() => root.render(app));
  },
});

if (import.meta.env.DEV && typeof document !== 'undefined') {
  document.addEventListener('laravel:restarted', (event) => {
    event.preventDefault();
    router.reload();
  });
}
