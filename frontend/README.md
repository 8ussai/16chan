# 16chan frontend

React, Vite and TypeScript. Run these from `frontend/`:

```
npm install
npm run dev        # http://localhost:5173, sends /api to the Go server on port 8080
npm test           # unit tests
npm run test:e2e   # browser tests, need Go and the database (once before: npx playwright install chromium)
npm run lint
npm run build
```
