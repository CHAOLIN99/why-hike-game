import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  use: { baseURL: 'http://localhost:5173', viewport: { width: 1280, height: 720 } },
  // Vite 8 allows one dev server per project, so reuse `npm run dev` if it is already up.
  webServer: { command: 'npx vite --port 5173 --strictPort', port: 5173, reuseExistingServer: true },
});
