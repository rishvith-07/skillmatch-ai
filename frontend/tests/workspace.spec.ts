import { test, expect, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'

async function open(page: Page) {
  const result = await page.request.post('/api/auth/register', {
    headers: { 'X-SkillMatch': '1' },
    data: { name: 'Maya Chen', email: randomUUID() + '@example.com', password: randomUUID() },
  })
  expect(result.status()).toBe(201)
  await page.goto('/dashboard')
  await expect(page.getByRole('heading', { name: 'Welcome, Maya' })).toBeVisible()
}
test('onboarding, palette keyboard focus and cross-page appearance', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Dismiss onboarding' }).click()
  await expect(page.getByText('Show onboarding checklist')).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'Show onboarding checklist' }).click()
  await expect(page.getByText('Getting started')).toBeVisible()
  await page.keyboard.press('Control+k')
  const search = page.getByRole('combobox', { name: 'Search commands' })
  await expect(search).toBeFocused()
  await search.fill('favorites')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/favorites$/)
  await expect(page.getByText('Your shortlist is empty')).toBeVisible()
  await page.getByRole('button', { name: 'Open command palette' }).click()
  await page.keyboard.press('Escape')
  await expect(search).toHaveCount(0)
  await page.getByRole('combobox', { name: 'Appearance' }).selectOption('dark')
  await expect
    .poll(async () => (await (await page.request.get('/api/preferences')).json()).appearance)
    .toBe('dark')
  await page.evaluate(() => localStorage.removeItem('skillmatch-theme'))
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.getByRole('button', { name: 'Collapse sidebar' }).click()
  await page.getByRole('button', { name: 'Expand sidebar' }).click()
  await page.keyboard.press('Meta+k')
  await search.fill('new analysis')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/analyze$/)
})
test('ten job editor slots and sample skill extraction', async ({ page }) => {
  await open(page)
  await page.getByRole('link', { name: 'Use sample resume' }).click()
  await expect(page.getByLabel('Resume text', { exact: true })).toHaveValue(/Maya Chen/)
  await expect(page.locator('.detected-skills')).toContainText('React')
  await page.getByRole('link', { name: 'Compare jobs', exact: true }).click()
  for (let i = 2; i < 10; i++) await page.getByRole('button', { name: 'Add job' }).click()
  await expect(page.getByLabel('Job description 10', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add job' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Remove job 10' }).click()
  await expect(page.getByRole('button', { name: 'Add job' })).toBeEnabled()
})
