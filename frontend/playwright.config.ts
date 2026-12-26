import { defineConfig, devices } from '@playwright/test'

// The tests start their own servers on their own ports,
// so they never touch the ones you are working with.
const url = 'http://localhost:5174'
const apiUrl = 'http://127.0.0.1:8081'
const aiUrl = 'http://127.0.0.1:8001'
const python = process.platform === 'win32' ? '.venv\\Scripts\\python' : '.venv/bin/python'

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/setup.ts',
  // More browsers at once leave no processor time for RaqeebNet.
  workers: 4,
  use: { baseURL: url },
  projects: [
    // Each size is a different visitor, because one IP can post only one thread a minute.
    { name: 'desktop', use: { ...devices['Desktop Chrome'], extraHTTPHeaders: { 'X-Real-IP': '10.0.0.1' } } },
    {
      name: 'tablet',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 768, height: 1024 },
        hasTouch: true,
        extraHTTPHeaders: { 'X-Real-IP': '10.0.0.2' },
      },
    },
    { name: 'phone', use: { ...devices['Pixel 7'], extraHTTPHeaders: { 'X-Real-IP': '10.0.0.3' } } },
  ],
  webServer: [
    {
      // The real RaqeebNet. Needs the packages in ai-service/.venv
      command: `${python} -m uvicorn main:app --port 8001`,
      cwd: '../ai-service',
      url: `${aiUrl}/health`,
      timeout: 120_000,
    },
    {
      // The real Go server. Needs the database: docker compose up -d
      command: 'go run ./cmd/server',
      cwd: '../backend',
      env: { PORT: '8081', RAQEEB_URL: aiUrl, TRUSTED_PROXY: '127.0.0.1' },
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
