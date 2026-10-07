import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Kept apart from vite.config.ts so tests don't load the PWA and Tailwind plugins.
export default defineConfig({
  plugins: [react()],
  // No .env files live here, so a developer's .env.local can't change test behaviour.
  envDir: './src/test',
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    css: false,
    env: {
      VITE_OFFLINE_MODE: 'false',
      VITE_SUPABASE_URL: 'http://localhost:54321',
      VITE_SUPABASE_ANON_KEY: 'test-anon-key',
    },
  },
});
