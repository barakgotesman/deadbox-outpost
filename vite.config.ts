import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { deadboxHost } from './server/vitePlugin';

export default defineConfig({
  plugins: [react(), tailwindcss(), deadboxHost()],
  // Listen on the network in development too, so a phone can open the dev server's address.
  server: { host: true },
  test: { include: ['tests/**/*.test.ts'] },
});
