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
  const markers = page.locator('.operatorFix')
  // Inspect the east roadblock, then place a soldier in the west by keyboard.
  const frame = page.locator('.surveyWindow')
  const box = await frame.boundingBox()
  async function zoomAt(x, y) {
    await page.mouse.move(box.x + box.width * x, box.y + box.height * y)
    await page.mouse.wheel(0, -1200)
    await page.waitForFunction(() => {
      const map = document.querySelector('.surveyMap')
      return map.clientWidth > map.parentElement.clientWidth * 3
    })
  }
  async function insideFrame(marker) {
    const { x, y, width, height } = await marker.boundingBox()
    assert.ok(x >= box.x && x + width <= box.x + box.width)
    assert.ok(y >= box.y && y + height <= box.y + box.height)
  }
  await zoomAt(0.92, 0.75)
  await page.keyboard.press('2')
  await page.keyboard.press('ArrowDown')
  await insideFrame(page.locator('.surveyCursor'))
  await page.keyboard.press('Enter')
  await insideFrame(markers)
  assert.equal(await markers.innerText(), '2')
  assert.ok((await page.locator('.surveyMap').boundingBox()).width > box.width * 3)
  await page.keyboard.press('0')
  await page.getByRole('button', { name: 'Clear all' }).click()
  // Both buttons disable themselves. The next key must still reach the board.
  const squad = await page.locator('.deploymentRoster button').count()
  await page.getByRole('button', { name: 'Auto-fill' }).click()
  assert.equal(await markers.count(), squad)
  // Tab must reveal a marker without scrolling the viewport under the map.
  await zoomAt(0.07, 0.05)
  await page.keyboard.press('Tab')
  await insideFrame(page.locator('.operatorFix:focus'))
  assert.equal(await frame.evaluate((el) => el.scrollTop), 0)
  await page.keyboard.press('2')
  assert.equal(await page.locator('.operatorFix.chosen').innerText(), '2')
  await insideFrame(page.locator('.operatorFix.chosen'))
  await page.keyboard.press('0')
  await page.keyboard.press('Delete')
  assert.equal(await markers.count(), squad - 1)
  await page.getByRole('button', { name: 'Clear all' }).click()
  await page.keyboard.press('2')
  assert.equal(await page.locator('.deploymentRoster [aria-pressed=true] kbd').innerText(), '2')
  assert.equal(await markers.count(), 0)
  await page.keyboard.press('Escape')
  // On this Drava Junction hillside, the marker used to jump over five
  // metres from the clicked row as the height estimate oscillated.
  await page.locator('#site').selectOption('0')
  await page.locator('#seed').fill('2')
  await page.getByRole('button', { name: 'Deploy squad' }).click()
  const hill = await frame.boundingBox()
  const x = hill.x + hill.width * (29 / 160)
  const y = hill.y + hill.height * (16 / 128)
  await page.mouse.click(x, y)
  const marker = await markers.boundingBox()
  assert.ok(Math.abs(marker.x + marker.width / 2 - x) < 3)
  assert.ok(Math.abs(marker.y + marker.height / 2 - y) < 3)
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
