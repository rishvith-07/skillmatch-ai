import { test, expect, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const sample = (name: string) => resolve('..', 'data', 'samples', name + '.txt')
async function analyze(page: Page) {
  await page.goto('/guest/analyze')
  await page.locator('input[type=file]').setInputFiles(sample('resume'))
  await expect(page.getByLabel('Review extracted text')).toHaveValue(/Maya Chen/)
  await page.getByLabel('Role (optional)').fill('Fictional frontend role')
  await page
    .getByLabel('Job description', { exact: true })
    .fill(await readFile(sample('frontend'), 'utf8'))
  await page.getByRole('button', { name: 'Analyze match' }).click()
  await expect(page).toHaveURL(/guest\/results\//)
  await expect(page.getByRole('heading', { name: 'Strong alignment' })).toBeVisible()
}
async function signUp(page: Page) {
  await page.getByLabel('Full name').fill('Maya Chen')
  await page.getByLabel('Email', { exact: true }).fill(randomUUID() + '@example.com')
  const pw = randomUUID()
  await page.getByLabel('Password', { exact: true }).fill(pw)
  await page.getByLabel('Confirm password', { exact: true }).fill(pw)
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
}
test('guest upload, private results, PDF and tab isolation', async ({ page, context }) => {
  await analyze(page)
  const url = page.url()
  expect(url).not.toContain('Maya')
  expect(
    await page.evaluate(() => JSON.stringify([localStorage, sessionStorage, history.state])),
  ).not.toContain('Maya Chen')
  expect(await (await page.request.get('/api/auth/session')).json()).toBeNull()
  const pending = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export PDF' }).click()
  const file = await pending
  expect((await readFile(await file.path())).subarray(0, 5).toString()).toBe('%PDF-')
  const other = await context.newPage()
  await other.goto(url)
  await expect(other.getByText('Guest result unavailable')).toBeVisible()
  await other.close()
  await page.reload()
  await expect(page.getByText('Guest result unavailable')).toBeVisible()
})
for (const save of [true, false]) {
  test('guest registration requires consent · ' + (save ? 'save' : 'skip'), async ({ page }) => {
    await analyze(page)
    await page.getByRole('link', { name: 'Save to account', exact: true }).click()
    await page.getByRole('link', { name: 'Create an account', exact: true }).click()
    await signUp(page)
    await expect(
      page.getByRole('heading', { name: 'Save this analysis to your account?' }),
    ).toBeVisible()
    expect((await (await page.request.get('/api/analyses')).json()).total).toBe(0)
    await page
      .getByRole('button', { name: save ? 'Save analysis' : 'Continue without saving', exact: true })
      .click()
    await expect(page).toHaveURL(save ? /\/results\/\w+$/ : /\/dashboard$/)
    expect((await (await page.request.get('/api/analyses')).json()).total).toBe(save ? 1 : 0)
  })
}
test('guest comparison caps at three and opens the selected report', async ({ page }) => {
  await analyze(page)
  await page.locator('main').getByRole('link', { name: 'Compare jobs', exact: true }).click()
  await expect(page.getByLabel('Resume text', { exact: true })).toHaveValue(/Maya Chen/)
  await page.getByRole('button', { name: 'Add job' }).click()
  await expect(page.getByRole('button', { name: 'Add job' })).toHaveCount(0)
  for (const [index, name] of ['data', 'fullstack'].entries()) {
    await page.getByLabel('Job description ' + (index + 2)).fill(await readFile(sample(name), 'utf8'))
    await page
      .getByLabel('Role (optional)')
      .nth(index + 1)
      .fill('Sample ' + name)
  }
  await page.getByRole('button', { name: 'Rank jobs' }).click()
  await expect(page.locator('.ranking-table tbody tr')).toHaveCount(3)
  await page.getByRole('link', { name: 'View full analysis' }).click()
  await expect(page).toHaveURL(/guest\/results\//)
  await page.getByRole('link', { name: 'Back to ranking' }).click()
  await page.getByRole('button', { name: 'Edit inputs' }).click()
  await expect(page.getByLabel('Job description 2')).toHaveValue(
    await readFile(sample('data'), 'utf8').then((t) => t.replaceAll('\r\n', '\n')),
  )
  await expect(page.getByLabel('Role (optional)').last()).toHaveValue('Sample fullstack')
  await page.getByRole('button', { name: 'Rank jobs' }).click()
  await page.getByRole('link', { name: 'View full analysis' }).click()
  await page.getByRole('button', { name: 'Clear session' }).click()
  await expect(page.getByText('Guest result unavailable')).toBeVisible()
})

test('guest evidence, model comparison and checklist never create account records', async ({ page }) => {
  await analyze(page)
  await page.getByRole('button', { name: 'Inspect GraphQL gap' }).click()
  await expect(page.locator('.skill-overview .evidence')).toContainText('GraphQL')
  await page.getByRole('checkbox', { name: 'Practice GraphQL' }).click()
  await expect(page.getByRole('checkbox', { name: 'Practice GraphQL' })).toHaveAttribute(
    'aria-checked',
    'true',
  )
  await page.getByRole('link', { name: 'Compare models' }).click()
  await expect(page.locator('.personal-scores')).toContainText('MiniLM')
  await page.getByRole('button', { name: /MiniLM/ }).click()
  await expect(page.locator('.interpretation')).toContainText('384 numbers')
  await page.getByRole('link', { name: 'Full report' }).click()
  await expect(page.getByRole('checkbox', { name: 'Practice GraphQL' })).toHaveAttribute(
    'aria-checked',
    'false',
  )
  expect((await page.request.get('/api/roadmap')).status()).toBe(401)
  expect((await page.request.get('/api/analyses')).status()).toBe(401)
})

test('guest validation, busy state, retry and expiration on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.clock.install()
  await page.goto('/guest/analyze')
  const submit = page.getByRole('button', { name: 'Analyze match' })
  await submit.click()
  await expect(page.getByRole('alert')).toHaveCount(2)
  await page.getByRole('button', { name: 'Use a sample' }).click()
  await expect(page.getByRole('alert')).toHaveCount(0)
  let release!: () => void
  const pending = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(
    '**/api/guest/analyses',
    async (route) => {
      await pending
      await route.fulfill({ status: 429, json: { detail: 'Please try again shortly.' } })
    },
    { times: 1 },
  )
  await submit.focus()
  await page.keyboard.press('Enter')
  try {
    await expect(page.locator('.analysis-composer')).toHaveAttribute('aria-busy', 'true')
    await expect(page.getByRole('button', { name: 'Analyzing match…' })).toBeDisabled()
    await expect(page.locator('.processing-note')).toContainText('Calculating coverage')
  } finally {
    release()
  }
  await expect(page.getByRole('alert')).toHaveText('Please try again shortly.')
  await expect(page.getByLabel('Resume text', { exact: true })).toHaveValue(/Maya Chen/)
  await submit.click()
  await expect(page.locator('.skill-overview')).toBeVisible()
  await page.clock.fastForward(3601000)
  await expect(page.getByText('Guest result unavailable')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Export PDF' })).toHaveCount(0)
})
