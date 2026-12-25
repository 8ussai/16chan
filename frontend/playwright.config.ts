import { defineConfig, devices } from '@playwright/test'

const url = 'http://localhost:5174'

export default defineConfig({
  testDir: './e2e',
  use: { baseURL: url },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: 'npm run dev -- --port 5174 --strictPort',
    url,
  },
})
