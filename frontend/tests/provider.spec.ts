import { test, expect } from '@playwright/test'
import { spawn } from 'node:child_process'
import { randomUUID, generateKeyPairSync, sign } from 'node:crypto'
import { existsSync } from 'node:fs'
import { once } from 'node:events'
import { resolve } from 'node:path'
import { createInterface } from 'node:readline'

// This test exercises the complete app against a controlled popup callback. It never contacts Google.
test.use({ trace: 'off' })
test('signed provider callback, guest consent, account isolation and explicit linking', async ({
  page,
}) => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
  const python = resolve(
    '..',
    '.venv',
    process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python',
  )
  const server = spawn(existsSync(python) ? python : 'python', ['../scripts/provider_browser.py'], {
    windowsHide: true,
    stdio: ['pipe', 'pipe', 'inherit'],
    env: {
      ...process.env,
      SKILLMATCH_TEST_PUBLIC_KEY: publicKey.export({ format: 'pem', type: 'spki' }).toString(),
    },
  })
  const stopped = once(server, 'exit')
  try {
    const lines = createInterface({ input: server.stdout })
    const [origin] = await Promise.race([
      once(lines, 'line'),
      stopped.then(() => {
        throw new Error('Isolated test server stopped')
      }),
    ])
    expect(origin).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/)
    await expect
      .poll(async () =>
        page.request
          .get(origin + '/api/health')
          .then((r) => r.ok())
          .catch(() => false),
      )
      .toBe(true)
    let identity = 'first'
    const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
    await page.exposeFunction('testCredential', (nonce: string, client: string) => {
      const now = Math.floor(Date.now() / 1000)
      const claims = {
        sub: identity,
        name: 'Maya Chen',
        email: identity + '@example.org',
        email_verified: true,
        iss: 'https://accounts.google.com',
        aud: client,
        nonce,
        iat: now - 10,
        exp: now + 120,
      }
      const body = encode({ alg: 'RS256', typ: 'JWT', kid: 'test' }) + '.' + encode(claims)
      return body + '.' + sign('RSA-SHA256', Buffer.from(body), privateKey).toString('base64url')
    })
    await page.route('https://accounts.google.com/gsi/client', (route) =>
      route.fulfill({
        contentType: 'application/javascript',
        body: `
        window.google={accounts:{id:{
          initialize(config){this.config=config},
          renderButton(parent,options){
            const button=document.createElement('button')
            button.textContent='Test provider'
            button.onclick=async()=>{
              const {client_id,nonce,callback,ux_mode}=this.config
              if(ux_mode!=='popup')throw new Error('Expected popup mode')
              options.click_listener()
              callback({credential:await window.testCredential(nonce,client_id)})
            }
            parent.appendChild(button)
          },
          disableAutoSelect(){}
        }}}
      `,
      }),
    )
    const provider = () => page.getByRole('button', { name: 'Test provider' }).click()
    const logout = async () => {
      await page.getByRole('button', { name: 'Profile menu' }).click()
      await page.getByRole('menuitem', { name: 'Log out' }).click()
      await expect(page).toHaveURL(origin + '/login')
      expect(await (await page.request.get(origin + '/api/auth/session')).json()).toBeNull()
    }
    const count = async () => (await (await page.request.get(origin + '/api/analyses')).json()).total
    await page.goto(origin + '/guest/analyze?sample=1')
    await page.getByRole('button', { name: 'Analyze match' }).click()
    await page.getByRole('link', { name: 'Save to account' }).click()
    await provider()
    await expect(
      page.getByRole('heading', { name: 'Save this analysis to your account?' }),
    ).toBeVisible()
    expect(await count()).toBe(0)
    await page.getByRole('button', { name: 'Save analysis', exact: true }).click()
    await expect(page).toHaveURL(/\/results\/\w+$/)
    const report = page.url()
    await page.reload()
    await expect(page.locator('.skill-overview')).toBeVisible()
    expect(await count()).toBe(1)
    await page.goto(origin + '/settings')
    await expect(page.getByText(/Google is your only sign-in method/)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Unlink Google' })).toHaveCount(0)
    await logout()
    await page.goto(report)
    await expect(page).toHaveURL(origin + '/login')
    await provider()
    await expect(page).toHaveURL(report)
    await expect(page.locator('.skill-overview')).toBeVisible()
    await logout()

    identity = 'second'
    const password = randomUUID()
    await page.goto(origin + '/register')
    await page.getByLabel('Full name').fill('Second User')
    await page.getByLabel('Email', { exact: true }).fill('second@example.org')
    await page.getByLabel('Password', { exact: true }).fill(password)
    await page.getByLabel('Confirm password', { exact: true }).fill(password)
    await page.getByRole('button', { name: 'Create account' }).click()
    await expect(page).toHaveURL(origin + '/dashboard')
    await logout()
    await provider()
    await expect(page.getByRole('alert')).toContainText('link Google in Settings')
    await page.getByLabel('Email', { exact: true }).fill('second@example.org')
    await page.getByLabel('Password', { exact: true }).fill(password)
    await page.getByRole('button', { name: 'Log in' }).click()
    await expect(page).toHaveURL(origin + '/dashboard')
    await page.goto(origin + '/settings')
    await page.getByRole('button', { name: 'Link Google', exact: true }).click()
    await page.getByLabel('Confirm account password', { exact: true }).fill(password)
    await provider()
    await expect(page.getByRole('button', { name: 'Unlink Google' })).toBeVisible()
    await logout()
    await provider()
    await expect(page).toHaveURL(origin + '/dashboard')
    expect(await count()).toBe(0)
    expect((await page.request.get(report.replace('/results/', '/api/analyses/'))).status()).toBe(404)
    await logout()
  } finally {
    server.stdin.end()
    await stopped
  }
})
