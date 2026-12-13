import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
const { chromium } = createRequire(new URL('../.dev/package.json', import.meta.url))('playwright-core')
assert(process.env.TEST_API)
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 375, height: 812 } })
  page.setDefaultTimeout(5000)
  await page.route('**/api/**', async route => {
    const url = new URL(route.request().url())
    const response = await route.fetch({ url: process.env.TEST_API + url.pathname + url.search })
    await route.fulfill({ response })
  })
  await page.goto('http://localhost:5173/')
  await page.click('header a[href="/account"]')
  await page.click('a[href="/register"]')
  async function submit() {
    await page.fill('[name=email]', 'buyer@example.test')
    await page.fill('[name=password]', 'local-test-only')
    await page.click('.account button')
  }
  await submit()
  await page.waitForSelector('text=buyer@example.test')
  await page.reload()
  await page.waitForSelector('text=buyer@example.test')
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await page.click('text=Sign out')
  await page.click('header a[href="/account"]')
  await submit()
  await page.waitForSelector('text=buyer@example.test')
} finally {
  await browser.close()
}
