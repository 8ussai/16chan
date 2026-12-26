import { defineConfig, devices } from '@playwright/test'

// The tests start their own servers on their own ports,
// so they never touch the ones you are working with.
const url = 'http://localhost:5174'
const apiUrl = 'http://localhost:8081'

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/setup.ts',
  use: { baseURL: url },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
  webServer: [
    {
      // The real Go server. Needs the database: docker compose up -d
      command: 'go run ./cmd/server',
      cwd: '../backend',
      env: { PORT: '8081' },
      url: `${apiUrl}/api/health`,
      timeout: 120_000,
    },
    {
      // The production build, so it also works while `npm run dev` is running.
      command: 'npm run build && npm run preview -- --port 5174 --strictPort',
      env: { API_URL: apiUrl },
      url,
    },
  ],
})
