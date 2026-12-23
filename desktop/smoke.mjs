// Exercise the packaged executable in a disposable profile, without browser downloads.
import { _electron as electron } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve, join } from 'node:path'

const profile = await mkdtemp(join(tmpdir(), 'blackridge-test-'))
const [executablePath, ...args] = process.argv.slice(2)
const game = await electron.launch({
  executablePath: resolve(executablePath),
  args: ['--user-data-dir=' + profile, ...args],
})
try {
  const page = await game.firstWindow()
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.locator('#root > *').first().waitFor()
  assert.equal(page.url(), 'blackridge://game/')
  assert.equal(await page.evaluate(() => typeof window.require), 'undefined')
  await page.getByRole('button', { name: 'Playground', exact: true }).click()
  await page.locator('#terrain').selectOption({ label: 'Drava Pass' })
  await page.locator('#site').selectOption('3')
  await page.locator('#fieldSize').selectOption({ label: 'Major operation' })
  await page.locator('#mission').selectOption('Road interception')
  await page.reload()
  await page.getByRole('button', { name: 'Deploy squad' }).click()
  const briefing = await page.locator('.deploymentHead .fieldBrief').innerText()
  assert.match(briefing, /Pine Hollow/)
  assert.match(briefing, /160 × 128 m/)
  assert.equal(await page.locator('.surveyGoal').count(), 3)
  // Both buttons disable themselves. The next key must still reach the board.
  const markers = page.locator('.operatorFix')
  const squad = await page.locator('.deploymentRoster button').count()
  await page.getByRole('button', { name: 'Auto-fill' }).click()
  assert.equal(await markers.count(), squad)
  await page.keyboard.press('2')
  assert.equal(await page.locator('.operatorFix.chosen').innerText(), '2')
  await page.keyboard.press('Delete')
  assert.equal(await markers.count(), squad - 1)
  await page.getByRole('button', { name: 'Clear all' }).click()
  await page.keyboard.press('2')
  assert.equal(await page.locator('.deploymentRoster [aria-pressed=true] kbd').innerText(), '2')
  assert.equal(await markers.count(), 0)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: /Main menu/i }).click()
  await page.getByRole('button', { name: 'New game', exact: true }).waitFor()
  await page.reload()
  await page.getByRole('button', { name: 'New game', exact: true }).click()
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.includes('combined')))
  for (const [width, height] of [
    [1280, 720],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width, height })
    await page.keyboard.press('3')
    const offers = page.getByRole('button', { name: /Review contract ·/ })
    await offers.first().waitFor()
    assert.equal(await offers.count(), 4)
    assert.ok(await offers.last().evaluate((el) => el.getBoundingClientRect().bottom <= innerHeight))
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await offers.first().press('Enter')
    const notes = page.locator('.planning details')
    await notes.locator('summary').waitFor()
    assert.equal(await notes.evaluate((el) => el.open), false)
    assert.ok(await page.locator('.missionOrder').isVisible())
    await notes.locator('summary').press('Enter')
    assert.ok(await notes.locator('.rates').isVisible())
    await page.keyboard.press('Escape')
    await offers.first().waitFor()
    await page.keyboard.press('r')
    const replay = page.getByRole('button', { name: /space.*replay/i })
    await replay.waitFor()
    await page.keyboard.press('Escape')
    await replay.waitFor({ state: 'hidden' })
    console.log('Launched Blackridge and checked radio controls at', width, height)
  }
} finally {
  await game.close()
  await rm(profile, { recursive: true, force: true, maxRetries: 3 })
}
