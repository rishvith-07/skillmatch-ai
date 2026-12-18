import { AxeBuilder } from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import type { Saved } from '../src/types'

const save = process.env.CAPTURE_DOCS === '1'
const outputs = resolve('..', '.local', 'screens')
const docs = resolve('..', 'docs', 'screenshots')
const layoutSizes = [
  [1440, 960],
  [1280, 850],
  [768, 1024],
  [390, 844],
  [320, 740],
] as const
const file = (name: string) => readFile(resolve('..', 'data', 'samples', name + '.txt'), 'utf8')
// Reuse one disposable account per theme to exercise normal login and stay within signup limits.
const visualUsers = new Map<string, { email: string; password: string }>()
async function seed(page: Page, theme: string) {
  const headers = { 'X-SkillMatch': '1' }
  const resume = await file('resume')
  const prior = visualUsers.get(theme)
  if (prior) {
    expect((await page.request.post('/api/auth/login', { headers, data: prior })).ok()).toBeTruthy()
    expect((await page.request.delete('/api/analyses?confirm=true', { headers })).ok()).toBeTruthy()
  } else {
    const credentials = { email: randomUUID() + '@example.com', password: randomUUID() }
    const response = await page.request.post('/api/auth/register', {
      headers,
      data: { name: 'Maya Chen', ...credentials },
    })
    expect(response.status()).toBe(201)
    visualUsers.set(theme, credentials)
  }
  let id = ''
  const jobs = [
    ['Data Engineer', 'Demo Analytics', 'data'],
    ['Full-stack Developer', 'Sample Works', 'fullstack'],
    ['UI Engineer', 'Example Studio', 'frontend'],
    ['Backend Developer', 'Sample Works', 'fullstack'],
    ['Frontend Engineer', 'Example Studio', 'frontend'],
  ]
  for (const [role, company, name] of jobs) {
    const description =
      role === 'Backend Developer'
        ? 'Build Node.js and TypeScript services. Required: SQL, REST APIs, Git, Redis and Docker. Preferred: React, PostgreSQL and AWS.'
        : role === 'UI Engineer'
          ? 'Build responsive user interfaces. Required: HTML, CSS, JavaScript, accessibility, Figma and React. Preferred: Cypress, Sass and Vue.js.'
          : await file(name)
    const result = await page.request.post('/api/analyses', {
      headers,
      data: { resume, job: { role, company, description } },
    })
    expect(result.status()).toBe(201)
    id = ((await result.json()) as Saved).id
  }
  const path = '/api/analyses/' + id
  expect(
    (await page.request.patch(path + '/favorite', { headers, data: { favorite: true } })).ok(),
  ).toBeTruthy()
  expect((await page.request.patch(path + '/roadmap', { headers, data: {} })).ok()).toBeTruthy()
  expect(
    (
      await page.request.patch(path + '/roadmap', {
        headers,
        data: { skill: 'GraphQL', completed: true },
      })
    ).ok(),
  ).toBeTruthy()
  return id
}
for (const [width, height] of layoutSizes)
  for (const theme of ['light', 'dark']) {
    test('responsive routes at ' + width + ' in ' + theme, async ({ page }) => {
      test.setTimeout(180000)
      await page.setViewportSize({ width, height })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.addInitScript((value) => localStorage.setItem('skillmatch-theme', value), theme)
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(e.message))
      page.on('console', (msg) => {
        if (['error', 'warning'].includes(msg.type())) errors.push(msg.text().slice(0, 180))
      })
      page.on('response', (r) => {
        if (r.status() >= 400) errors.push(r.status() + ' ' + r.url())
      })
      page.on('requestfailed', (r) => {
        if (r.failure()?.errorText !== 'net::ERR_ABORTED')
          errors.push(r.url() + ' ' + r.failure()?.errorText)
      })
      const audit = (width === 1440 && theme === 'light') || (width === 390 && theme === 'dark')
      if (save) {
        await mkdir(outputs, { recursive: true })
        await mkdir(docs, { recursive: true })
      }
      async function check(name: string, path: string, selector: string) {
        if (path) await page.goto(path)
        await page.locator(selector).first().waitFor({ state: 'visible' })
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
        await page.evaluate(() => document.fonts.ready)
        await page.evaluate(
          () =>
            new Promise<void>((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
            ),
        )
        const dimensions = await page.evaluate(() => ({
          actual: document.documentElement.scrollWidth,
          width: document.documentElement.clientWidth,
          outOfBounds: Array.from(
            document.querySelectorAll(
              'main button,main input:not([hidden]),main textarea,main h1,main h2,main .panel,main .meter',
            ),
          )
            .filter((el) => {
              const b = el.getBoundingClientRect()
              return (
                b.width > 0 &&
                (b.right > document.documentElement.clientWidth + 1 || b.left < -1) &&
                !el.closest('.table-scroll')
              )
            })
            .map((el) => el.outerHTML.slice(0, 100)),
        }))
        expect.soft(dimensions.actual, name).toBeLessThanOrEqual(dimensions.width + 1)
        expect.soft(dimensions.outOfBounds, name).toEqual([])
        if (save) {
          const basename = name + '-' + width + '-' + theme
          await page.screenshot({
            path: resolve(outputs, basename + '.png'),
            fullPage: true,
            animations: 'disabled',
          })
          if (
            width === 1440 &&
            ['home', 'results', 'dashboard', 'ranking', 'guest'].includes(name) &&
            theme === (name === 'dashboard' ? 'dark' : 'light')
          ) {
            await page.screenshot({
              path: resolve(docs, name + '.png'),
              animations: 'disabled',
              fullPage: name === 'results',
            })
          }
          if (width === 390 && theme === 'dark' && name === 'results')
            await page.screenshot({ path: resolve(docs, 'mobile.png'), animations: 'disabled' })
        }
        if (audit) {
          const report = await new AxeBuilder({ page })
            .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
            .analyze()
          const issues = report.violations.map((x) => ({
            id: x.id,
            count: x.nodes.length,
            first: x.nodes[0]?.target,
            why: x.nodes[0]?.failureSummary,
          }))
          if (save)
            await writeFile(
              resolve(outputs, name + '-' + width + '-axe.json'),
              JSON.stringify(issues, null, 2),
            )
          if (issues.length)
            errors.push(
              name +
                ': ' +
                issues.map((i) => i.id + ' ' + i.count + ' ' + i.first?.join(',')).join(' | '),
            )
        }
      }
      await check('home', '/', '.preview-card .preview-score')
      await check('login', '/login', '.auth-sample, .auth-content h1')
      await check('register', '/register', '.auth-content h1')
      await check('methodology', '/methodology', '.benchmark-grid')
      await check('missing', '/missing-page', '.not-found h1')
      await check('guest', '/guest/analyze', '.dropzone')
      await page.getByRole('button', { name: 'Use a sample' }).click()
      await page.getByRole('button', { name: 'Analyze match' }).click()
      await check('guest-report', '', '.skill-overview')
      const id = await seed(page, theme)
      await check('dashboard', '/dashboard', '.trend-chart svg')
      await check('analyze', '/analyze', '.dropzone')
      await check('results', '/results/' + id, '.skill-overview')
      await check('skills', '/skills', '.skill-groups')
      await check('models', '/models', '.personal-scores')
      await check('history', '/history', '.entry-main')
      await check('favorites', '/favorites', '.entry-main')
      await check('roadmap', '/roadmap', '.path-step')
      await check('settings', '/settings', '.privacy-control')
      await check('compare', '/compare', '.add-job')
      await page.getByRole('button', { name: 'Paste text' }).click()
      await page.getByLabel('Resume text', { exact: true }).fill(await file('resume'))
      for (const [index, fileName, role] of [
        [0, 'frontend', 'Frontend Engineer'],
        [1, 'data', 'Data Engineer'],
      ] as const) {
        await page.getByLabel('Role (optional)').nth(index).fill(role)
        await page.getByLabel('Job description ' + (index + 1)).fill(await file(fileName))
      }
      await page.getByRole('button', { name: 'Rank jobs' }).click()
      await check('ranking', '', '.ranking-table')
      expect(errors).toEqual([])
    })
  }
