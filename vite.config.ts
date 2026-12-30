import inertia from '@inertiajs/vite';
import react from '@vitejs/plugin-react';
import laravel from 'laravel-vite-plugin';
import { defineConfig, lazyPlugins } from 'vite-plus';

export default defineConfig(({ isSsrBuild }) => ({
  plugins: lazyPlugins(() => [
    laravel({
      input: 'resources/js/app.tsx',
      refresh: ['resources/views/**'],
      detectTls: false,
    }),
    inertia(),
    react(),
  ]),
  ssr: isSsrBuild ? { noExternal: true } : undefined,
  server: {
    host: 'localhost',
    watch: { ignored: ['**/storage/**', '**/target/**'] },
  },
}));
