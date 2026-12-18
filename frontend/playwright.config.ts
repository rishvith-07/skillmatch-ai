import { defineConfig } from '@playwright/test'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

const baseURL = 'http://127.0.0.1:4173'
const api = 'http://127.0.0.1:8010'
const venv = resolve('..', '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python')
const python = existsSync(venv) ? '"' + venv + '"' : 'python'
export default defineConfig({
  testDir: './tests',
  workers: 1,
  timeout: 90000,
  expect: { timeout: 10000 },
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    browserName: 'chromium',
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
    baseURL,
    viewport: { width: 1440, height: 960 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    actionTimeout: 12000,
  },
  webServer: [
    { command: python + ' ../scripts/test_server.py', url: api + '/api/health', timeout: 90000 },
    {
      command: 'npm run preview -- --host 127.0.0.1 --port 4173',
      url: baseURL,
      env: { API_TARGET: api },
      timeout: 60000,
    },
  ],
})
