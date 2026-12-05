import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// The site is served from the root of its own domain (see CNAME). Change `base` only if it
// moves below a subpath; every route and data URL is built from import.meta.env.BASE_URL.
export default defineConfig({
  base: '/',
  plugins: [react(), tailwindcss()],
  build: { target: 'es2022', sourcemap: false },
  // Lesson folders hold example projects with their own dependencies; the app never imports them.
  server: { watch: { ignored: ['**/topics/**/examples/**', '**/dist/**'] } },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
} as never);
